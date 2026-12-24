import { Trash2 } from 'lucide-react'
import { useDeferredValue, useMemo, useState } from 'react'
import { Link, useLocation } from 'wouter'
import { formatCompact, formatNumber } from '../../data/format'
import { selectRows, type Filter } from '../../data/query'
import type { Dataset } from '../../data/types'
import { useStore } from '../../state/useStore'
import { DemoTag } from '../../ui/DemoTag'
import { DropZone } from '../../ui/DropZone'
import { Segmented } from '../../ui/Segmented'
import { ChartBuilder } from './ChartBuilder'
import { DataTable, type Sort } from './DataTable'
import { FilterBar } from './FilterBar'
import { ImportReport } from './ImportReport'
import { MappingPanel } from './MappingPanel'

function DatasetView({ dataset }: { dataset: Dataset }) {
  const removeDataset = useStore((s) => s.removeDataset)
  const [, navigate] = useLocation()
  const [view, setView] = useState<'table' | 'chart'>('table')
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState<Filter[]>([])
  const [excludeDuplicates, setExcludeDuplicates] = useState(false)
  const [sort, setSort] = useState<Sort>()
  const [confirming, setConfirming] = useState(false)
  const deferred = useDeferredValue(search)
  const rows = useMemo(
    () => selectRows(dataset, { search: deferred, filters, excludeDuplicates, ...(sort ? { sort } : {}) }),
    [dataset, deferred, filters, excludeDuplicates, sort],
  )
  return (
    <div className="grid min-h-0 gap-4 xl:grid-cols-[minmax(0,1fr)_17rem]">
      <div className="flex min-w-0 flex-col gap-4 xl:min-h-0">
        <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h1 className="display text-[clamp(1.6rem,2.6vw,2.1rem)] break-words">{dataset.name}</h1>
          <DemoTag origin={dataset.origin} />
          <p className="text-sm text-mute" role="status">
            {rows.length === dataset.rowCount ? `${formatNumber(rows.length)} rows` : `${formatNumber(rows.length)} of ${formatNumber(dataset.rowCount)} rows`}, {dataset.columns.length} columns, {dataset.source.label}
          </p>
          <div className="ml-auto flex items-center gap-2">
            {dataset.origin === 'import' && (confirming ? (
              <>
                <span className="text-sm">Delete from this browser?</span>
                <button type="button" className="btn text-alert" onClick={() => { removeDataset(dataset.id); navigate('/explorer') }}>Delete</button>
                <button type="button" className="btn" onClick={() => setConfirming(false)}>Keep</button>
              </>
            ) : (
              <button type="button" className="btn px-3" aria-label="Delete the dataset" onClick={() => setConfirming(true)}><Trash2 className="size-4" /></button>
            ))}
            <Segmented label="View" value={view} onChange={setView} options={[{ value: 'table', label: 'Table' }, { value: 'chart', label: 'Chart' }]} />
          </div>
        </header>
        <FilterBar
          dataset={dataset} search={search} onSearch={setSearch} filters={filters} onFilters={setFilters}
          excludeDuplicates={excludeDuplicates} onExcludeDuplicates={setExcludeDuplicates}
        />
        <div className="h-[32rem] min-h-0 xl:h-auto xl:flex-1">
          {view === 'table' ? <DataTable dataset={dataset} rows={rows} sort={sort} onSort={setSort} /> : <ChartBuilder dataset={dataset} rows={rows} />}
        </div>
      </div>
      <aside className="space-y-4 xl:overflow-y-auto">
        <MappingPanel dataset={dataset} />
        <ImportReport report={dataset.report} />
      </aside>
    </div>
  )
}

export function Explorer({ datasetId }: { datasetId: string | undefined }) {
  const datasets = useStore((s) => s.datasets)
  const storageWarning = useStore((s) => s.storageWarning)
  const [, navigate] = useLocation()
  const imported = datasets.filter((d) => d.origin === 'import')
  const current = datasets.find((d) => d.id === datasetId) ?? (datasetId ? undefined : (imported.at(-1) ?? datasets[0]))
  const ordered = [...imported.toReversed(), ...datasets.filter((d) => d.origin === 'demo')]
  return (
    <div className="pointer-events-auto h-full overflow-y-auto bg-space px-4 pt-20 pb-6 sm:px-6 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-6 xl:overflow-hidden">
      <aside className="mb-6 lg:mb-0 xl:overflow-y-auto">
        <DropZone compact onDone={(id) => navigate(`/explorer/${id}`)} />
        {storageWarning && <p role="alert" className="mt-2 text-sm text-amber">{storageWarning}</p>}
        <nav aria-label="Datasets" className="mt-4">
          <ul className="flex gap-1 overflow-x-auto lg:block">
            {ordered.map((d) => (
              <li key={d.id} className="shrink-0">
                <Link
                  href={`/explorer/${d.id}`}
                  aria-current={current?.id === d.id ? 'true' : undefined}
                  className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-3 text-sm hover:bg-raised aria-[current=true]:bg-raised"
                >
                  <span className="max-w-40 truncate font-medium">{d.name}</span>
                  <span className="text-mute">{d.origin === 'demo' ? <span className="text-xs text-amber">Demo</span> : formatCompact(d.rowCount)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
      {current ? <DatasetView key={current.id} dataset={current} /> : <p className="text-lg">This dataset is not in this browser. Import the file again, or choose another.</p>}
    </div>
  )
}
