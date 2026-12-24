import { ImportError, MAX_BYTES, buildDataset } from '../parse/build'
import { parseCsv } from '../parse/csv'
import { parseJson } from '../parse/json'
import type { Dataset } from '../types'
import type { SourceInfo } from './adapter'

export interface FileInput {
  name: string
  text: string
  bytes: number
  id: string
  importedAt: string
}

export const ACCEPTED = '.csv,.tsv,.txt,.json,.ndjson,.jsonl'

/** Runs in the worker, and on the main thread when workers are not available. */
export function importFile({ name, text, bytes, id, importedAt }: FileInput): Dataset {
  if (!text.trim()) throw new ImportError('The file is empty.')
  const isJson = /\.(json|ndjson|jsonl)$/i.test(name) || (!/\.(csv|tsv)$/i.test(name) && /^\s*[[{]/.test(text))
  const table = isJson ? parseJson(text) : parseCsv(text)
  return buildDataset(table, {
    id,
    name: name.replace(/\.[^.]+$/, ''),
    origin: 'import',
    source: { kind: isJson ? 'json' : 'csv', label: name, importedAt, bytes },
  })
}

type WorkerReply = { ok: true; dataset: Dataset } | { ok: false; message: string }

function runInWorker(input: FileInput): Promise<Dataset> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./file.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
      worker.terminate()
      if (data.ok) resolve(data.dataset)
      else reject(new ImportError(data.message))
    }
    worker.onerror = () => {
      worker.terminate()
      reject(new Error('worker unavailable'))
    }
    worker.postMessage(input)
  })
}

interface FileSource {
  info: SourceInfo
  load(file: File, onProgress?: (stage: string) => void): Promise<Dataset>
}

/** Files need no network, so this is the one source that is not a connector. */
export const fileSource: FileSource = {
  info: {
    id: 'file',
    name: 'CSV and JSON files',
    status: 'ready',
    summary: 'Read, checked and stored in this browser. Nothing is uploaded.',
  },
  async load(file, onProgress) {
    if (file.size > MAX_BYTES) {
      throw new ImportError(`This file is ${(file.size / 1048576).toFixed(0)} MB. The limit is ${MAX_BYTES / 1048576} MB.`)
    }
    if (/\.(xlsx?|numbers|pdf|zip|parquet)$/i.test(file.name)) {
      throw new ImportError('This format is not supported yet. Export the sheet as CSV and import that.')
    }
    onProgress?.('Reading the file')
    const input: FileInput = {
      name: file.name,
      text: await file.text(),
      bytes: file.size,
      id: crypto.randomUUID(),
      importedAt: new Date().toISOString(),
    }
    onProgress?.('Checking every row')
    try {
      return await runInWorker(input)
    } catch (error) {
      if (error instanceof ImportError) throw error
      return importFile(input)
    }
  },
}
