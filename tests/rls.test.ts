import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'

const AMAL = '00000000-0000-0000-0000-00000000000a'
const BASEL = '00000000-0000-0000-0000-00000000000b'
let db: PGlite

/** The parts of Supabase that the migration relies on. */
const SUPABASE = `
  create role anon; create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  insert into auth.users values ('${AMAL}'), ('${BASEL}');
`

async function as<T>(role: 'anon' | 'authenticated', user: string, sql: string): Promise<T[]> {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${role}; set local request.uid = '${user}';`)
    return (await tx.query<T>(sql)).rows
  })
}

const workspace: Record<string, string> = {}
const project: Record<string, string> = {}

beforeAll(async () => {
  db = new PGlite()
  await db.exec(SUPABASE)
  await db.exec(readFileSync('supabase/migrations/20261224090000_workspaces.sql', 'utf8'))
  for (const user of [AMAL, BASEL]) {
    const [w] = await as<{ id: string }>('authenticated', user, `insert into workspaces (name) values ('Home') returning id`)
    workspace[user] = w!.id
    const [p] = await as<{ id: string }>('authenticated', user, `insert into projects (workspace_id, name) values ('${w!.id}', 'Site') returning id`)
    project[user] = p!.id
    await as('authenticated', user, `insert into datasets (workspace_id, project_id, name, source_kind, row_count, columns, storage_path) values ('${w!.id}', '${p!.id}', 'd', 'csv', 1, '[]', 'x')`)
    await as('authenticated', user, `insert into data_sources (workspace_id, project_id, provider) values ('${w!.id}', '${p!.id}', 'rest')`)
  }
})

describe('row level security', () => {
  it.each(['workspaces', 'projects', 'datasets', 'data_sources'])('shows only your own %s', async (table) => {
    expect(await as('authenticated', AMAL, `select * from ${table}`)).toHaveLength(1)
    await expect(as('anon', '', `select * from ${table}`)).rejects.toThrow('permission denied')
  })
  it('refuses writes into a workspace of someone else', async () => {
    await expect(as('authenticated', AMAL, `insert into projects (workspace_id, name) values ('${workspace[BASEL]}', 'x')`)).rejects.toThrow('row-level security')
    await expect(as('authenticated', AMAL, `insert into workspaces (name, owner_id) values ('x', '${BASEL}')`)).rejects.toThrow('row-level security')
    expect(await as('authenticated', AMAL, `update projects set name = 'x' where id = '${project[BASEL]}' returning id`)).toEqual([])
    expect(await as('authenticated', AMAL, `delete from datasets where workspace_id = '${workspace[BASEL]}' returning id`)).toEqual([])
  })
  it('refuses to attach your dataset to a project of someone else', async () => {
    await expect(
      as('authenticated', AMAL, `insert into datasets (workspace_id, project_id, name, source_kind, row_count, columns, storage_path) values ('${workspace[AMAL]}', '${project[BASEL]}', 'd', 'csv', 1, '[]', 'x')`),
    ).rejects.toThrow('foreign key')
  })
  it('never shows credentials to a signed-in user', async () => {
    await expect(as('authenticated', AMAL, 'select * from private.data_source_credentials')).rejects.toThrow('permission denied')
  })
})
