import { Plus, ReceiptText, Search, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { CATEGORIES, CATEGORY_MAP, SPENDING_TYPES, SPENDING_TYPE_MAP } from '../constants'
import { formatCurrency, formatDateHeading, formatMonthLabel, getMonthKey, getYearKey } from '../lib/format'
import type { CategoryId, CurrencyCode, Expense, SpendingType, TimeScope } from '../types'
import { CategoryIcon } from './CategoryIcon'

type SortOrder = 'newest' | 'oldest' | 'highest' | 'lowest'

interface ExpensesViewProps {
  expenses: Expense[]
  selectedMonth: string
  scope: TimeScope
  onScopeChange: (scope: TimeScope) => void
  currency: CurrencyCode
  isDark: boolean
  initialCategory: CategoryId | 'all'
  initialSpendingType: SpendingType | 'all'
  onCategoryChange: (category: CategoryId | 'all') => void
  onSpendingTypeChange: (spendingType: SpendingType | 'all') => void
  onAddExpense: () => void
  onEditExpense: (expense: Expense) => void
}

export function ExpensesView({
  expenses,
  selectedMonth,
  scope,
  onScopeChange,
  currency,
  isDark,
  initialCategory,
  initialSpendingType,
  onCategoryChange,
  onSpendingTypeChange,
  onAddExpense,
  onEditExpense,
}: ExpensesViewProps) {
  const [query, setQuery] = useState('')
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest')
  const selectedYear = getYearKey(selectedMonth)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = expenses.filter((e) => {
      if (scope === 'month' && getMonthKey(e.date) !== selectedMonth) return false
      if (scope === 'year' && getYearKey(e.date) !== selectedYear) return false
      if (initialCategory !== 'all' && e.category !== initialCategory) return false
      if (initialSpendingType !== 'all' && e.spendingType !== initialSpendingType) return false
      if (q) {
        const cat = CATEGORY_MAP[e.category]?.label.toLowerCase() ?? ''
        const st = SPENDING_TYPE_MAP[e.spendingType]
        const typeText = `${st?.label ?? ''} ${st?.shortLabel ?? ''}`.toLowerCase()
        const note = e.note.toLowerCase()
        if (!note.includes(q) && !cat.includes(q) && !typeText.includes(q)) return false
      }
      return true
    })

    return list.slice().sort((a, b) => {
      switch (sortOrder) {
        case 'oldest':
          return a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)
        case 'highest':
          return b.amount - a.amount
        case 'lowest':
          return a.amount - b.amount
        case 'newest':
        default:
          return b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
      }
    })
  }, [expenses, scope, selectedMonth, selectedYear, initialCategory, initialSpendingType, query, sortOrder])

  const filteredTotal = useMemo(() => filtered.reduce((sum, e) => sum + e.amount, 0), [filtered])

  const grouped = useMemo(() => {
    if (sortOrder === 'highest' || sortOrder === 'lowest') {
      return [{ key: 'sorted', label: sortOrder === 'highest' ? 'Highest first' : 'Lowest first', total: filteredTotal, items: filtered }]
    }
    const map = new Map<string, Expense[]>()
    for (const e of filtered) {
      const arr = map.get(e.date) ?? []
      arr.push(e)
      map.set(e.date, arr)
    }
    return Array.from(map.entries()).map(([date, items]) => ({
      key: date,
      label: formatDateHeading(date),
      total: items.reduce((s, i) => s + i.amount, 0),
      items,
    }))
  }, [filtered, sortOrder, filteredTotal])

  const hasFilters = Boolean(query.trim() || initialCategory !== 'all' || initialSpendingType !== 'all')

  return (
    <div>
      <div className="page-header" style={{ marginBottom: 14 }}>
        <div>
          <h1 className="page-title">Expenses</h1>
          <p className="page-subtitle tabular">
            {filtered.length} {filtered.length === 1 ? 'entry' : 'entries'} · {formatCurrency(filteredTotal, currency)}
            {scope === 'month' ? ` in ${formatMonthLabel(selectedMonth)}` : ` in ${selectedYear}`}
          </p>
        </div>
        <div className="scope-toggle" role="group" aria-label="Timeframe">
          <button type="button" className={scope === 'month' ? 'active' : ''} onClick={() => onScopeChange('month')}>
            Month
          </button>
          <button type="button" className={scope === 'year' ? 'active' : ''} onClick={() => onScopeChange('year')}>
            Year
          </button>
        </div>
      </div>

      <div className="filters-bar">
        <div className="filters-row">
          <div className="search-field">
            <Search size={16} />
            <input
              id="expense-search"
              type="search"
              className="input"
              placeholder="Search note, category, or need/want..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <select
            aria-label="Filter by Need or Want"
            className="select select-compact"
            value={initialSpendingType}
            onChange={(e) => onSpendingTypeChange(e.target.value as SpendingType | 'all')}
          >
            <option value="all">Needs & Wants</option>
            {SPENDING_TYPES.map((st) => (
              <option key={st.id} value={st.id}>
                {st.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort expenses"
            className="select select-compact"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as SortOrder)}
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="highest">Highest amount</option>
            <option value="lowest">Lowest amount</option>
          </select>
        </div>

        <div className="chip-scroll" role="group" aria-label="Filter by category">
          <button
            type="button"
            className={`filter-chip ${initialCategory === 'all' ? 'active' : ''}`}
            onClick={() => onCategoryChange('all')}
          >
            All
          </button>
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              className={`filter-chip ${initialCategory === cat.id ? 'active' : ''}`}
              onClick={() => onCategoryChange(cat.id)}
            >
              {cat.shortLabel}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <section className="card empty-state">
          <div className="empty-icon">
            <ReceiptText size={24} />
          </div>
          <h2 className="empty-title">No matching expenses</h2>
          <p className="empty-desc">
            {hasFilters
              ? 'Try clearing your search or filters.'
              : `You haven't logged any expenses in ${scope === 'month' ? formatMonthLabel(selectedMonth) : selectedYear}.`}
          </p>
          <div className="empty-actions">
            {hasFilters && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setQuery('')
                  onSpendingTypeChange('all')
                  onCategoryChange('all')
                }}
              >
                <X size={15} />
                Clear filters
              </button>
            )}
            <button type="button" className="btn btn-primary" onClick={onAddExpense}>
              <Plus size={16} />
              Add expense
            </button>
          </div>
        </section>
      ) : (
        <div className="expense-list-card">
          {grouped.map((group) => (
            <div key={group.key} className="expense-group">
              <div className="expense-group-header">
                <span>{group.label}</span>
                <span className="tabular">{formatCurrency(group.total, currency)}</span>
              </div>
              {group.items.map((expense) => {
                const cat = CATEGORY_MAP[expense.category] ?? CATEGORY_MAP.other
                const st = SPENDING_TYPE_MAP[expense.spendingType] ?? SPENDING_TYPE_MAP.need
                return (
                  <button
                    key={expense.id}
                    type="button"
                    className="expense-row"
                    onClick={() => onEditExpense(expense)}
                  >
                    <span
                      className="expense-icon-badge"
                      style={{
                        background: isDark ? cat.tintDark : cat.tintLight,
                        color: cat.color,
                      }}
                    >
                      <CategoryIcon category={expense.category} size={18} />
                    </span>
                    <div className="expense-main">
                      <div className="expense-title">{expense.note || cat.label}</div>
                      <div className="expense-meta">
                        <span>{cat.label}</span>
                        <span>·</span>
                        <span
                          className="type-badge"
                          style={{
                            background: isDark ? st.tintDark : st.tintLight,
                            color: isDark ? st.colorDark : st.color,
                          }}
                        >
                          {st.shortLabel}
                        </span>
                        {(sortOrder === 'highest' || sortOrder === 'lowest') && (
                          <>
                            <span>·</span>
                            <span>{formatDateHeading(expense.date)}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <span className="expense-amount tabular">{formatCurrency(expense.amount, currency)}</span>
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
