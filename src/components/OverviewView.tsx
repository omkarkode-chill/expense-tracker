import { ArrowDownRight, ArrowRight, ArrowUpRight, Plus, Sparkles, Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { CATEGORY_MAP, PAYMENT_METHODS, PAYMENT_METHOD_MAP } from '../constants'
import {
  formatCurrency,
  formatMonthLabel,
  formatShortDate,
  getCurrentMonthKey,
  getDaysInMonth,
  getMonthKey,
  shiftMonthKey,
} from '../lib/format'
import type { CategoryId, CurrencyCode, Expense, PaymentMethod } from '../types'
import { CategoryIcon } from './CategoryIcon'

interface OverviewViewProps {
  expenses: Expense[]
  selectedMonth: string
  currency: CurrencyCode
  isDark: boolean
  isLocalMode: boolean
  onAddExpense: () => void
  onEditExpense: (expense: Expense) => void
  onOpenCategory: (category: CategoryId) => void
  onViewAllExpenses: () => void
  onLoadSampleData?: () => void
}

export function OverviewView({
  expenses,
  selectedMonth,
  currency,
  isDark,
  isLocalMode,
  onAddExpense,
  onEditExpense,
  onOpenCategory,
  onViewAllExpenses,
  onLoadSampleData,
}: OverviewViewProps) {
  const [scope, setScope] = useState<'month' | 'all'>('month')
  const [trendMode, setTrendMode] = useState<'daily' | 'monthly'>('daily')
  const [todayDay] = useState(() => new Date().getDate())

  const scopedExpenses = useMemo(() => {
    if (scope === 'all') return expenses
    return expenses.filter((e) => getMonthKey(e.date) === selectedMonth)
  }, [expenses, selectedMonth, scope])

  const prevMonthKey = useMemo(() => shiftMonthKey(selectedMonth, -1), [selectedMonth])

  const prevMonthTotal = useMemo(() => {
    return expenses
      .filter((e) => getMonthKey(e.date) === prevMonthKey)
      .reduce((sum, e) => sum + e.amount, 0)
  }, [expenses, prevMonthKey])

  const totalSpent = useMemo(() => scopedExpenses.reduce((sum, e) => sum + e.amount, 0), [scopedExpenses])

  const dailyAverage = useMemo(() => {
    if (scopedExpenses.length === 0) return 0
    if (scope === 'month') {
      const currentMonth = getCurrentMonthKey()
      const divisor = selectedMonth === currentMonth ? todayDay : getDaysInMonth(selectedMonth)
      return totalSpent / Math.max(1, divisor)
    }
    const uniqueDays = new Set(scopedExpenses.map((e) => e.date)).size
    return totalSpent / Math.max(1, uniqueDays)
  }, [scopedExpenses, scope, selectedMonth, totalSpent, todayDay])

  const momDelta = useMemo(() => {
    if (scope !== 'month' || prevMonthTotal <= 0) return null
    return ((totalSpent - prevMonthTotal) / prevMonthTotal) * 100
  }, [scope, prevMonthTotal, totalSpent])

  const categoryBreakdown = useMemo(() => {
    const map = new Map<CategoryId, { amount: number; count: number }>()
    for (const e of scopedExpenses) {
      const cur = map.get(e.category) ?? { amount: 0, count: 0 }
      cur.amount += e.amount
      cur.count += 1
      map.set(e.category, cur)
    }
    return Array.from(map.entries())
      .map(([id, stats]) => ({
        id,
        label: CATEGORY_MAP[id]?.label ?? id,
        shortLabel: CATEGORY_MAP[id]?.shortLabel ?? id,
        color: CATEGORY_MAP[id]?.color ?? '#6C7370',
        amount: Math.round(stats.amount * 100) / 100,
        count: stats.count,
        pct: totalSpent > 0 ? Math.round((stats.amount / totalSpent) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount)
  }, [scopedExpenses, totalSpent])

  const topCategory = categoryBreakdown[0] ?? null

  const paymentBreakdown = useMemo(() => {
    const map = new Map<PaymentMethod, number>()
    for (const e of scopedExpenses) {
      map.set(e.paymentMethod, (map.get(e.paymentMethod) ?? 0) + e.amount)
    }
    return PAYMENT_METHODS.map((pm) => {
      const amount = map.get(pm.id) ?? 0
      return {
        id: pm.id,
        label: pm.label,
        amount,
        pct: totalSpent > 0 ? Math.round((amount / totalSpent) * 100) : 0,
      }
    }).filter((row) => row.amount > 0)
  }, [scopedExpenses, totalSpent])

  const dailyChartData = useMemo(() => {
    const daysCount = getDaysInMonth(selectedMonth)
    const totals = new Array<number>(daysCount).fill(0)
    for (const e of expenses) {
      if (getMonthKey(e.date) !== selectedMonth) continue
      const dayNum = Number(e.date.slice(8, 10))
      if (dayNum >= 1 && dayNum <= daysCount) {
        totals[dayNum - 1] += e.amount
      }
    }
    return totals.map((amount, idx) => ({
      label: String(idx + 1),
      fullLabel: `${idx + 1} ${formatMonthLabel(selectedMonth, 'short')}`,
      amount: Math.round(amount * 100) / 100,
    }))
  }, [expenses, selectedMonth])

  const monthlyChartData = useMemo(() => {
    const keys: string[] = []
    for (let i = -5; i <= 0; i++) {
      keys.push(shiftMonthKey(selectedMonth, i))
    }
    return keys.map((key) => {
      const amount = expenses
        .filter((e) => getMonthKey(e.date) === key)
        .reduce((sum, e) => sum + e.amount, 0)
      return {
        label: formatMonthLabel(key, 'short'),
        fullLabel: formatMonthLabel(key, 'long'),
        amount: Math.round(amount * 100) / 100,
      }
    })
  }, [expenses, selectedMonth])

  const recentExpenses = scopedExpenses.slice(0, 5)
  const activeTrendData = trendMode === 'daily' && scope === 'month' ? dailyChartData : monthlyChartData
  const accentBarColor = isDark ? '#2BA083' : '#0F5C4D'
  const gridStroke = isDark ? 'rgba(238,241,239,0.08)' : 'rgba(22,27,24,0.07)'
  const axisColor = isDark ? '#76817B' : '#7A837E'

  if (expenses.length === 0) {
    return (
      <section className="card empty-state">
        <div className="empty-icon">
          <Wallet size={26} />
        </div>
        <h2 className="empty-title">No expenses recorded yet</h2>
        <p className="empty-desc">
          Start logging your daily spending to unlock clean monthly summaries, category breakdowns, and trend charts.
        </p>
        <div className="empty-actions">
          <button type="button" className="btn btn-primary" onClick={onAddExpense}>
            <Plus size={16} />
            Add your first expense
          </button>
          {isLocalMode && onLoadSampleData && (
            <button type="button" className="btn btn-secondary" onClick={onLoadSampleData}>
              <Sparkles size={16} />
              Load sample data
            </button>
          )}
        </div>
      </section>
    )
  }

  return (
    <div>
      <div className="page-header" style={{ marginBottom: 14 }}>
        <div>
          <h1 className="page-title">Overview</h1>
          <p className="page-subtitle">
            {scope === 'month' ? formatMonthLabel(selectedMonth) : 'All recorded expenses'}
          </p>
        </div>
        <div className="scope-toggle" role="group" aria-label="Timeframe">
          <button type="button" className={scope === 'month' ? 'active' : ''} onClick={() => setScope('month')}>
            Month
          </button>
          <button
            type="button"
            className={scope === 'all' ? 'active' : ''}
            onClick={() => {
              setScope('all')
              setTrendMode('monthly')
            }}
          >
            All time
          </button>
        </div>
      </div>

      {/* Hero KPI + secondary stats */}
      <section className="hero-summary">
        <div className="kpi-hero">
          <div className="kpi-hero-label">
            <span>{scope === 'month' ? 'Total spent this month' : 'Total spent overall'}</span>
            {momDelta !== null && (
              <span className="delta-badge">
                {momDelta <= 0 ? <ArrowDownRight size={13} /> : <ArrowUpRight size={13} />}
                {Math.abs(Math.round(momDelta))}% vs {formatMonthLabel(prevMonthKey, 'short')}
              </span>
            )}
          </div>
          <div className="kpi-hero-value tabular">{formatCurrency(totalSpent, currency)}</div>
          <div className="kpi-hero-foot">
            <span>
              {scopedExpenses.length} {scopedExpenses.length === 1 ? 'expense' : 'expenses'}
            </span>
            {scope === 'month' && prevMonthTotal > 0 && (
              <span style={{ opacity: 0.78 }}>
                · Last month {formatCurrency(prevMonthTotal, currency)}
              </span>
            )}
          </div>
        </div>

        <div className="kpi-grid">
          <div className="kpi-tile">
            <span className="kpi-tile-label">{scope === 'month' ? 'Daily avg' : 'Active day avg'}</span>
            <span className="kpi-tile-value tabular">{formatCurrency(dailyAverage, currency)}</span>
            <span className="kpi-tile-sub">{scope === 'month' ? 'Per day' : 'Spending days'}</span>
          </div>
          <div className="kpi-tile">
            <span className="kpi-tile-label">Entries</span>
            <span className="kpi-tile-value tabular">{scopedExpenses.length}</span>
            <span className="kpi-tile-sub">Transactions</span>
          </div>
          <div className="kpi-tile">
            <span className="kpi-tile-label">Top category</span>
            <span className="kpi-tile-value">{topCategory ? topCategory.shortLabel : '—'}</span>
            <span className="kpi-tile-sub tabular">
              {topCategory ? `${topCategory.pct}% share` : 'No data'}
            </span>
          </div>
        </div>
      </section>

      {scopedExpenses.length === 0 ? (
        <section className="card empty-state" style={{ marginBottom: 18 }}>
          <h2 className="empty-title">No expenses in {formatMonthLabel(selectedMonth)}</h2>
          <p className="empty-desc">
            Switch to another month or log a new expense to see insights for this period.
          </p>
          <div className="empty-actions">
            <button type="button" className="btn btn-primary" onClick={onAddExpense}>
              <Plus size={16} />
              Add expense
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* Charts Grid */}
          <section className="analysis-grid">
            <div className="card">
              <div className="card-header">
                <h2 className="card-title">By category</h2>
                <span className="card-meta">Click to filter</span>
              </div>
              <div className="donut-layout">
                <div className="donut-wrap">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={categoryBreakdown}
                        dataKey="amount"
                        nameKey="label"
                        innerRadius="64%"
                        outerRadius="90%"
                        paddingAngle={2.5}
                        stroke="none"
                      >
                        {categoryBreakdown.map((entry) => (
                          <Cell key={entry.id} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null
                          const item = payload[0].payload as (typeof categoryBreakdown)[number]
                          return (
                            <div className="chart-tooltip">
                              <div className="chart-tooltip-label">{item.label}</div>
                              <div className="chart-tooltip-value tabular">
                                {formatCurrency(item.amount, currency)} ({item.pct}%)
                              </div>
                            </div>
                          )
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="donut-center">
                    <span className="donut-center-label">{categoryBreakdown.length} categories</span>
                    <span className="donut-center-value tabular">
                      {formatCurrency(totalSpent, currency, totalSpent >= 100000)}
                    </span>
                  </div>
                </div>

                <div className="category-breakdown-list">
                  {categoryBreakdown.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      className="category-bar-row"
                      onClick={() => onOpenCategory(cat.id)}
                    >
                      <div className="category-bar-top">
                        <div className="category-bar-left">
                          <span className="category-dot" style={{ background: cat.color }} />
                          <span className="category-name">{cat.label}</span>
                          <span className="category-count">({cat.count})</span>
                        </div>
                        <div className="category-bar-right">
                          <span className="category-amount tabular">{formatCurrency(cat.amount, currency)}</span>
                          <span className="category-pct tabular">{cat.pct}%</span>
                        </div>
                      </div>
                      <div className="bar-track">
                        <div
                          className="bar-fill"
                          style={{ width: `${Math.max(cat.pct, 3)}%`, background: cat.color }}
                        />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="card" style={{ display: 'flex', flexDirection: 'column' }}>
              <div className="card-header">
                <h2 className="card-title">Spending trend</h2>
                {scope === 'month' && (
                  <div className="scope-toggle" role="group" aria-label="Chart granularity">
                    <button
                      type="button"
                      className={trendMode === 'daily' ? 'active' : ''}
                      onClick={() => setTrendMode('daily')}
                    >
                      Daily
                    </button>
                    <button
                      type="button"
                      className={trendMode === 'monthly' ? 'active' : ''}
                      onClick={() => setTrendMode('monthly')}
                    >
                      6 months
                    </button>
                  </div>
                )}
              </div>

              <div className="chart-box" style={{ flex: 1, minHeight: 240 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={activeTrendData} margin={{ top: 8, right: 6, left: -12, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke={gridStroke} />
                    <XAxis
                      dataKey="label"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: axisColor, fontSize: 11.5 }}
                      interval={trendMode === 'daily' && scope === 'month' ? 4 : 0}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: axisColor, fontSize: 11.5 }}
                      tickFormatter={(val: number) =>
                        val === 0 ? '0' : formatCurrency(val, currency, true)
                      }
                      width={56}
                    />
                    <Tooltip
                      cursor={{ fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(22,27,24,0.04)' }}
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null
                        const row = payload[0].payload as { fullLabel: string; amount: number }
                        return (
                          <div className="chart-tooltip">
                            <div className="chart-tooltip-label">{row.fullLabel}</div>
                            <div className="chart-tooltip-value tabular">
                              {formatCurrency(row.amount, currency)}
                            </div>
                          </div>
                        )
                      }}
                    />
                    <Bar dataKey="amount" fill={accentBarColor} radius={[5, 5, 0, 0]} maxBarSize={38} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {paymentBreakdown.length > 0 && (
                <div style={{ marginTop: 20 }}>
                  <div className="card-meta" style={{ fontWeight: 700, marginBottom: 10 }}>
                    Payment methods
                  </div>
                  <div className="payment-strip">
                    {paymentBreakdown.map((pm) => (
                      <div key={pm.id} className="payment-stat">
                        <span className="payment-stat-label">{pm.label}</span>
                        <span className="payment-stat-value tabular">{formatCurrency(pm.amount, currency)}</span>
                        <span className="payment-stat-pct tabular">{pm.pct}% of spend</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Recent expenses preview */}
          <section className="expense-list-card">
            <div className="expense-group-header">
              <span>Recent expenses</span>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ padding: '3px 8px', gap: 4 }}
                onClick={onViewAllExpenses}
              >
                See all
                <ArrowRight size={14} />
              </button>
            </div>
            {recentExpenses.map((expense) => {
              const cat = CATEGORY_MAP[expense.category] ?? CATEGORY_MAP.other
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
                      <span>{cat.shortLabel}</span>
                      <span>·</span>
                      <span>{PAYMENT_METHOD_MAP[expense.paymentMethod] ?? expense.paymentMethod}</span>
                      <span>·</span>
                      <span>{formatShortDate(expense.date)}</span>
                    </div>
                  </div>
                  <span className="expense-amount tabular">{formatCurrency(expense.amount, currency)}</span>
                </button>
              )
            })}
          </section>
        </>
      )}
    </div>
  )
}
