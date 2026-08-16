'use client'
import { useState } from 'react'
import Link from 'next/link'
import { deleteTransaction, bulkUpdateTransactionsCategory } from '@/actions/transactions'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'

type Row = {
  transaction: {
    id: string
    date: Date
    type: 'income' | 'expense'
    amount: number
    description: string
    categoryId?: string | null
  }
  category: { id?: string; name: string } | null
}

type CategoryItem = {
  id: string
  name: string
  type: 'income' | 'expense'
}

export function TransactionList({
  rows: initialRows,
  categories = [],
}: {
  rows: Row[]
  categories?: CategoryItem[]
}) {
  const [rows, setRows] = useState(initialRows)
  const [filter, setFilter] = useState<'all' | 'income' | 'expense'>('all')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [bulkCategoryId, setBulkCategoryId] = useState<string>('')
  const [isBulkUpdating, setIsBulkUpdating] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const filtered = filter === 'all' ? rows : rows.filter(r => r.transaction.type === filter)
  const filteredIds = filtered.map(r => r.transaction.id)
  const isAllFilteredSelected = filteredIds.length > 0 && filteredIds.every(id => selectedIds.has(id))
  const someFilteredSelected = filteredIds.some(id => selectedIds.has(id))

  const expenseCategories = categories.filter(c => c.type === 'expense')
  const incomeCategories = categories.filter(c => c.type === 'income')

  function toggleSelect(id: string) {
    setError('')
    setSuccess('')
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  function toggleSelectAll() {
    setError('')
    setSuccess('')
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (isAllFilteredSelected) {
        filteredIds.forEach(id => next.delete(id))
      } else {
        filteredIds.forEach(id => next.add(id))
      }
      return next
    })
  }

  function clearSelection() {
    setSelectedIds(new Set())
    setBulkCategoryId('')
    setError('')
    setSuccess('')
  }

  async function handleDelete(id: string) {
    if (!confirm('Delete this transaction?')) return
    setError('')
    setSuccess('')
    const prev = rows
    setRows(rows.filter(r => r.transaction.id !== id))
    setSelectedIds(prevSet => {
      const next = new Set(prevSet)
      next.delete(id)
      return next
    })
    try {
      await deleteTransaction(id)
    } catch (err) {
      setRows(prev)
      setError(err instanceof Error ? err.message : 'Failed to delete transaction')
    }
  }

  async function handleBulkCategoryApply() {
    if (!bulkCategoryId || selectedIds.size === 0) return
    setError('')
    setSuccess('')
    setIsBulkUpdating(true)

    const idsToUpdate = Array.from(selectedIds)
    const categoryIdToSet = bulkCategoryId === '__none__' ? null : bulkCategoryId
    const targetCategory = categories.find(c => c.id === categoryIdToSet) || null

    const prevRows = rows
    setRows(prev =>
      prev.map(row =>
        selectedIds.has(row.transaction.id)
          ? {
              ...row,
              transaction: {
                ...row.transaction,
                categoryId: categoryIdToSet,
              },
              category: targetCategory ? { id: targetCategory.id, name: targetCategory.name } : null,
            }
          : row
      )
    )

    try {
      await bulkUpdateTransactionsCategory(idsToUpdate, categoryIdToSet)
      setSuccess(`Updated category for ${idsToUpdate.length} transaction${idsToUpdate.length === 1 ? '' : 's'}.`)
      setSelectedIds(new Set())
      setBulkCategoryId('')
    } catch (err) {
      setRows(prevRows)
      setError(err instanceof Error ? err.message : 'Failed to update transaction categories')
    } finally {
      setIsBulkUpdating(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* Top Filter and Add Controls */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-3">
          <Select value={filter} onValueChange={v => setFilter(v as typeof filter)}>
            <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="income">Income</SelectItem>
              <SelectItem value="expense">Expense</SelectItem>
            </SelectContent>
          </Select>

          {filtered.length > 0 && (
            <label className="flex items-center gap-2 text-xs font-medium text-muted-foreground cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isAllFilteredSelected}
                ref={el => {
                  if (el) el.indeterminate = !isAllFilteredSelected && someFilteredSelected
                }}
                onChange={toggleSelectAll}
                className="h-4 w-4 rounded border-input text-primary focus:ring-ring cursor-pointer"
              />
              <span>Select all ({filtered.length})</span>
            </label>
          )}
        </div>

        <Link href="/transactions/new"><Button>Add</Button></Link>
      </div>

      {/* Bulk Action Toolbar */}
      {selectedIds.size > 0 && (
        <div className="bg-muted/70 border rounded-md p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2">
            <Badge variant="default" className="text-xs font-semibold px-2 py-0.5">
              {selectedIds.size} selected
            </Badge>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-xs text-muted-foreground hover:text-foreground"
              onClick={clearSelection}
            >
              Clear selection
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select value={bulkCategoryId} onValueChange={setBulkCategoryId}>
              <SelectTrigger className="w-52 h-8 text-xs bg-background">
                <SelectValue placeholder="Assign category..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">None (Uncategorized)</SelectItem>
                {expenseCategories.length > 0 && (
                  <SelectGroup>
                    <SelectLabel>Expense Categories</SelectLabel>
                    {expenseCategories.map(c => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                )}
                {incomeCategories.length > 0 && (
                  <SelectGroup>
                    <SelectLabel>Income Categories</SelectLabel>
                    {incomeCategories.map(c => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                )}
              </SelectContent>
            </Select>

            <Button
              size="sm"
              className="h-8 text-xs"
              disabled={!bulkCategoryId || isBulkUpdating}
              onClick={handleBulkCategoryApply}
            >
              {isBulkUpdating ? 'Updating...' : 'Apply Category'}
            </Button>
          </div>
        </div>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}
      {success && <p className="text-sm text-emerald-600 dark:text-emerald-400 font-medium">{success}</p>}

      {/* Transaction List */}
      <div className="border rounded-md divide-y">
        {filtered.map(({ transaction: t, category }) => {
          const isSelected = selectedIds.has(t.id)
          return (
            <div
              key={t.id}
              className={cn(
                'p-3 flex items-start gap-3 transition-colors',
                isSelected && 'bg-muted/40'
              )}
            >
              <div className="pt-0.5 shrink-0">
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => toggleSelect(t.id)}
                  aria-label={`Select ${t.description}`}
                  className="h-4 w-4 rounded border-input text-primary focus:ring-ring cursor-pointer"
                />
              </div>

              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium leading-snug truncate">{t.description}</p>
                  <Badge variant={t.type === 'income' ? 'default' : 'secondary'} className="shrink-0">
                    {t.type === 'income' ? '+' : '-'}${t.amount.toFixed(2)}
                  </Badge>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">
                    {new Date(t.date).toLocaleDateString()} · {category?.name ?? '—'}
                  </p>
                  <div className="flex items-center gap-1 shrink-0">
                    <Link href={`/transactions/${t.id}/edit`}>
                      <Button variant="ghost" size="sm">Edit</Button>
                    </Link>
                    <Button variant="ghost" size="sm" onClick={() => handleDelete(t.id)}>Delete</Button>
                  </div>
                </div>
              </div>
            </div>
          )
        })}
        {filtered.length === 0 && <p className="p-4 text-sm text-muted-foreground">No transactions.</p>}
      </div>
    </div>
  )
}
