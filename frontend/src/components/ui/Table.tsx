import React, { useState, useMemo } from 'react'
import { ChevronRight, ChevronLeft, Search, ChevronUp, ChevronDown } from 'lucide-react'
import { cn } from '../../lib/utils'

import { tx } from '../../i18n'
interface Column<T> {
  key: string
  label: string
  render?: (row: T) => React.ReactNode
  sortable?: boolean
  className?: string
}

interface TableProps<T> {
  columns: Column<T>[]
  data: T[]
  keyExtractor: (row: T) => string
  loading?: boolean
  emptyMessage?: string
  emptyIcon?: React.ReactNode
  searchable?: boolean
  searchPlaceholder?: string
  pageSize?: number
  actions?: (row: T) => React.ReactNode
  mobileCard?: (row: T) => React.ReactNode
}

export function Table<T>({
  columns,
  data,
  keyExtractor,
  loading = false,
  emptyMessage = tx("لا توجد بيانات"),
  emptyIcon,
  searchable = true,
  searchPlaceholder = tx("بحث..."),
  pageSize = 10,
  actions,
  mobileCard,
}: TableProps<T>) {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [sortKey, setSortKey] = useState<string | null>(null)
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')

  const filtered = useMemo(() => {
    if (!search) return data
    const q = search.toLowerCase()
    return data.filter((row) =>
      columns.some((col) => {
        const val = (row as any)[col.key]
        return val && String(val).toLowerCase().includes(q)
      })
    )
  }, [data, search, columns])

  const sorted = useMemo(() => {
    if (!sortKey) return filtered
    return [...filtered].sort((a, b) => {
      const aVal = (a as any)[sortKey]
      const bVal = (b as any)[sortKey]
      if (aVal < bVal) return sortDir === 'asc' ? -1 : 1
      if (aVal > bVal) return sortDir === 'asc' ? 1 : -1
      return 0
    })
  }, [filtered, sortKey, sortDir])

  const totalPages = Math.ceil(sorted.length / pageSize)
  const paginated = sorted.slice((page - 1) * pageSize, page * pageSize)

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortKey(key)
      setSortDir('asc')
    }
  }

  const SkeletonRow = () => (
    <tr>
      {columns.map((_, i) => (
        <td key={i} className="px-4 py-3">
          <div className="h-4 bg-slate-700 rounded animate-pulse" style={{ width: `${60 + (i * 20) % 40}%` }}></div>
        </td>
      ))}
      {actions && <td className="px-4 py-3"><div className="h-4 bg-slate-700 rounded animate-pulse w-16"></div></td>}
    </tr>
  )

  return (
    <div className="space-y-4">
      {searchable && (
        <div className="relative">
          <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1) }}
            placeholder={searchPlaceholder}
            className="w-full bg-ink-900 border border-ink-600 text-slate-200 rounded-xl ps-10 pe-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/40 focus:border-amber-500/60 transition-all placeholder-slate-600"
          />
        </div>
      )}

      {/* Desktop Table */}
      <div className="hidden md:block overflow-x-auto rounded-xl border border-ink-600">
        <table className="w-full">
          <thead>
            <tr className="border-b border-ink-600 bg-ink-900">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={cn('text-xs font-semibold text-slate-400 uppercase tracking-wider px-4 py-3 text-start whitespace-nowrap', col.className)}
                  onClick={() => col.sortable && handleSort(col.key)}
                >
                  <div className={cn('flex items-center justify-end gap-1', col.sortable && 'cursor-pointer hover:text-white transition-colors')}>
                    {sortKey === col.key ? (
                      sortDir === 'asc' ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />
                    ) : null}
                    {col.label}
                  </div>
                </th>
              ))}
              {actions && <th className="text-xs font-semibold text-slate-400 uppercase tracking-wider px-4 py-3 text-start">{tx("الإجراءات")}</th>}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => <SkeletonRow key={i} />)
            ) : paginated.length === 0 ? (
              <tr>
                <td colSpan={columns.length + (actions ? 1 : 0)} className="py-16 text-center">
                  <div className="flex flex-col items-center gap-3">
                    {emptyIcon || <span aria-hidden="true" className="block w-12 ledger-rule" />}
                    <p className="text-slate-500 text-sm">{emptyMessage}</p>
                  </div>
                </td>
              </tr>
            ) : (
              paginated.map((row) => (
                <tr key={keyExtractor(row)} className="border-b border-ink-600/50 hover:bg-white/[0.02] transition-colors">
                  {columns.map((col) => (
                    <td key={col.key} className={cn('px-4 py-3 text-sm text-slate-200 text-start', col.className)}>
                      {col.render ? col.render(row) : String((row as any)[col.key] ?? '-')}
                    </td>
                  ))}
                  {actions && (
                    <td className="px-4 py-3 text-start">
                      <div className="flex items-center justify-end gap-2">
                        {actions(row)}
                      </div>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards */}
      {mobileCard && (
        <div className="md:hidden space-y-3">
          {loading ? (
            Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="bg-ink-800 rounded-xl p-4 border border-ink-600 animate-pulse space-y-2">
                <div className="h-5 bg-slate-700 rounded w-3/4"></div>
                <div className="h-4 bg-slate-700 rounded w-1/2"></div>
                <div className="h-4 bg-slate-700 rounded w-2/3"></div>
              </div>
            ))
          ) : paginated.length === 0 ? (
            <div className="text-center py-12">
              {emptyIcon || <span aria-hidden="true" className="block w-12 ledger-rule" />}
              <p className="text-slate-500 text-sm mt-3">{emptyMessage}</p>
            </div>
          ) : (
            paginated.map((row) => (
              <div key={keyExtractor(row)}>
                {mobileCard(row)}
              </div>
            ))
          )}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <p className="text-xs text-slate-500">
            {sorted.length} {tx("نتيجة — صفحة")} {page} {tx("من")} {totalPages}
          </p>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="p-1.5 rounded-lg bg-ink-900 border border-ink-600 text-slate-400 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-all"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
              const p = i + 1
              return (
                <button
                  key={p}
                  onClick={() => setPage(p)}
                  className={cn(
                    'w-8 h-8 rounded-lg text-xs font-medium transition-all',
                    page === p
                      ? 'bg-amber-500 text-[#ffffff] font-bold'
                      : 'bg-ink-900 border border-ink-600 text-slate-400 hover:text-white'
                  )}
                >
                  {p}
                </button>
              )
            })}
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="p-1.5 rounded-lg bg-ink-900 border border-ink-600 text-slate-400 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-all"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
