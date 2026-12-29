import { ArrowDownRight, ArrowRight, ArrowUpRight, ChevronRight, Plus, Sparkles, Wallet, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  Rectangle,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { CATEGORY_MAP, SPENDING_TYPES, SPENDING_TYPE_MAP } from '../constants'
import {
  formatCurrency,
  formatMonthLabel,
  formatShortDate,
  getDaysInMonth,
  getMonthKey,
  getYearKey,
  shiftMonthKey,
} from '../lib/format'
import type { CategoryId, CurrencyCode, Expense, SpendingType, TimeScope } from '../types'
import { CategoryIcon } from './CategoryIcon'

interface OverviewViewProps {
  expenses: Expense[]
  totalExpenseCount: number
  isLoadingCloud: boolean
  todayISO: string
  selectedMonth: string
  scope: TimeScope
  onScopeChange: (scope: TimeScope) => void
  currency: CurrencyCode
  isDark: boolean
  isLocalMode: boolean
  activeCategory: CategoryId | 'all'
  activeSpendingType: SpendingType | 'all'
  activeQuery: string
  hasFilters: boolean
  onClearFilters: () => void
  onAddExpense: () => void
  onEditExpense: (expense: Expense) => void
  onOpenCategory: (category: CategoryId) => void
  onOpenSpendingType: (spendingType: SpendingType) => void
  onViewAllExpenses: () => void
  onLoadSampleData?: () => void
}

export function OverviewView({
  expenses,
  totalExpenseCount,
  isLoadingCloud,
  todayISO,
  selectedMonth,
  scope,
  onScopeChange,
  currency,
  isDark,
  isLocalMode,
  activeCategory,
  activeSpendingType,
  activeQuery,
  hasFilters,
  onClearFilters,
  onAddExpense,
  onEditExpense,
  onOpenCategory,
  onOpenSpendingType,
  onViewAllExpenses,
  onLoadSampleData,
}: OverviewViewProps) {
  const [trendMode, setTrendMode] = useState<'daily' | 'monthly'>('daily')
  const todayDay = Number(todayISO.slice(8, 10))
  const currentMonth = getMonthKey(todayISO)
  const currentYear = getYearKey(todayISO)
  const selectedYear = getYearKey(selectedMonth)
  const prevYear = String(Number(selectedYear) - 1)

  const scopedExpenses = useMemo(() => {
    if (scope === 'year') {
      return expenses.filter((e) => getYearKey(e.date) === selectedYear)
    }
    return expenses.filter((e) => getMonthKey(e.date) === selectedMonth)
  }, [expenses, selectedMonth, selectedYear, scope])

  const prevMonthKey = useMemo(() => shiftMonthKey(selectedMonth, -1), [selectedMonth])

  const totalSpent = useMemo(() => scopedExpenses.reduce((sum, e) => sum + e.amount, 0), [scopedExpenses])

  const currentThroughTodayTotal = useMemo(
    () => scopedExpenses.filter((e) => e.date <= todayISO).reduce((sum, e) => sum + e.amount, 0),
    [scopedExpenses, todayISO],
  )

  const prevComparison = useMemo(() => {
    if (scope === 'year') {
      const isCurrentYear = selectedYear === currentYear
      if (isCurrentYear) {
        const mm = todayISO.slice(5, 7)
        const prevMonthInYear = `${prevYear}-${mm}`
        const clampedDay = Math.min(todayDay, getDaysInMonth(prevMonthInYear))
        const cutoffISO = `${prevMonthInYear}-${String(clampedDay).padStart(2, '0')}`
        const total = expenses
          .filter((e) => getYearKey(e.date) === prevYear && e.date <= cutoffISO)
          .reduce((sum, e) => sum + e.amount, 0)
        return {
          total,
          currentComparable: currentThroughTodayTotal,
          badgeLabel: `${prevYear} YTD`,
          footLabel: `Same period in ${prevYear}`,
        }
      }
      const total = expenses
        .filter((e) => getYearKey(e.date) === prevYear)
        .reduce((sum, e) => sum + e.amount, 0)
      return {
        total,
        currentComparable: totalSpent,
        badgeLabel: prevYear,
        footLabel: `In ${prevYear}`,
      }
    }

    const prevShort = formatMonthLabel(prevMonthKey, 'short')
    const prevDays = getDaysInMonth(prevMonthKey)
    if (selectedMonth === currentMonth && todayDay < prevDays) {
      const cutoffISO = `${prevMonthKey}-${String(todayDay).padStart(2, '0')}`
      const total = expenses
        .filter((e) => getMonthKey(e.date) === prevMonthKey && e.date <= cutoffISO)
        .reduce((sum, e) => sum + e.amount, 0)
      const rangeText = todayDay === 1 ? `${prevShort} 1` : `${prevShort} 1–${todayDay}`
      return {
        total,
        currentComparable: currentThroughTodayTotal,
        badgeLabel: rangeText,
        footLabel: rangeText,
      }
    }

    const total = expenses
      .filter((e) => getMonthKey(e.date) === prevMonthKey)
      .reduce((sum, e) => sum + e.amount, 0)
    return {
      total,
      currentComparable: totalSpent,
      badgeLabel: prevShort,
      footLabel: 'Last month',
    }
  }, [
    expenses,
    prevMonthKey,
    prevYear,
    scope,
    selectedMonth,
    selectedYear,
    currentMonth,
    currentYear,
    todayISO,
    todayDay,
    totalSpent,
    currentThroughTodayTotal,
  ])

  const prevPeriodTotal = prevComparison.total

  const averageMetric = useMemo(() => {
    if (scope === 'month') {
      const isCurrent = selectedMonth === currentMonth
      const divisor = isCurrent ? todayDay : getDaysInMonth(selectedMonth)
      const numerator = isCurrent ? currentThroughTodayTotal : totalSpent
      return {
        label: 'Daily avg',
        sub: isCurrent ? 'Through today' : 'Per day',
        value: scopedExpenses.length === 0 ? 0 : numerator / Math.max(1, divisor),
      }
    }
    const isCurrent = selectedYear === currentYear
    const monthsElapsed = isCurrent ? Number(currentMonth.slice(5, 7)) : 12
    const numerator = isCurrent ? currentThroughTodayTotal : totalSpent
    return {
      label: 'Monthly avg',
      sub: isCurrent ? `Across ${monthsElapsed} mo` : 'Per month',
      value: scopedExpenses.length === 0 ? 0 : numerator / Math.max(1, monthsElapsed),
    }
  }, [
    scopedExpenses.length,
    scope,
    selectedMonth,
    selectedYear,
    currentMonth,
    currentYear,
    totalSpent,
    currentThroughTodayTotal,
    todayDay,
  ])

  const periodDelta = useMemo(() => {
    if (prevPeriodTotal <= 0) return null
    return ((prevComparison.currentComparable - prevPeriodTotal) / prevPeriodTotal) * 100
  }, [prevPeriodTotal, prevComparison.currentComparable])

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

  const spendingBreakdown = useMemo(() => {
    const totals: Record<SpendingType, { amount: number; count: number }> = {
      need: { amount: 0, count: 0 },
      want: { amount: 0, count: 0 },
    }
    for (const e of scopedExpenses) {
      const key: SpendingType = e.spendingType === 'want' ? 'want' : 'need'
      totals[key].amount += e.amount
      totals[key].count += 1
    }
    const needPct = totalSpent > 0 ? Math.round((totals.need.amount / totalSpent) * 100) : 0
    const wantPct = totalSpent > 0 ? Math.max(0, 100 - needPct) : 0
    return SPENDING_TYPES.map((st) => ({
      ...st,
      amount: Math.round(totals[st.id].amount * 100) / 100,
      count: totals[st.id].count,
      pct: st.id === 'need' ? needPct : wantPct,
    }))
  }, [scopedExpenses, totalSpent])

  const dailyChartData = useMemo(() => {
    const daysCount = getDaysInMonth(selectedMonth)
    const buckets = Array.from({ length: daysCount }, () => ({ need: 0, want: 0 }))
    for (const e of expenses) {
      if (getMonthKey(e.date) !== selectedMonth) continue
      const dayNum = Number(e.date.slice(8, 10))
      if (dayNum >= 1 && dayNum <= daysCount) {
        const key: SpendingType = e.spendingType === 'want' ? 'want' : 'need'
        buckets[dayNum - 1][key] += e.amount
      }
    }
    return buckets.map((b, idx) => {
      const need = Math.round(b.need * 100) / 100
      const want = Math.round(b.want * 100) / 100
      return {
        label: String(idx + 1),
        fullLabel: `${idx + 1} ${formatMonthLabel(selectedMonth, 'short')}`,
        need,
        want,
        amount: Math.round((need + want) * 100) / 100,
      }
    })
  }, [expenses, selectedMonth])

  const monthlyChartData = useMemo(() => {
    const keys: string[] = []
    if (scope === 'year') {
      for (let m = 1; m <= 12; m++) {
        keys.push(`${selectedYear}-${String(m).padStart(2, '0')}`)
      }
    } else {
      for (let i = -5; i <= 0; i++) {
        keys.push(shiftMonthKey(selectedMonth, i))
      }
    }
    return keys.map((key) => {
      let need = 0
      let want = 0
      for (const e of expenses) {
        if (getMonthKey(e.date) !== key) continue
        if (e.spendingType === 'want') want += e.amount
        else need += e.amount
      }
      need = Math.round(need * 100) / 100
      want = Math.round(want * 100) / 100
      return {
        label: formatMonthLabel(key, 'short'),
        fullLabel: formatMonthLabel(key, 'long'),
        need,
        want,
        amount: Math.round((need + want) * 100) / 100,
      }
    })
  }, [expenses, scope, selectedMonth, selectedYear])

  const recentExpenses = scopedExpenses.slice(0, 5)
  const activeTrendData = scope === 'month' && trendMode === 'daily' ? dailyChartData : monthlyChartData
  const needColor = isDark ? SPENDING_TYPE_MAP.need.colorDark : SPENDING_TYPE_MAP.need.color
  const wantColor = isDark ? SPENDING_TYPE_MAP.want.colorDark : SPENDING_TYPE_MAP.want.color
  const gridStroke = isDark ? 'rgba(238,241,239,0.08)' : 'rgba(22,27,24,0.07)'
  const axisColor = isDark ? '#76817B' : '#7A837E'

  const filterParts = useMemo(() => {
    const parts: string[] = []
    if (activeSpendingType !== 'all') {
      parts.push(SPENDING_TYPE_MAP[activeSpendingType]?.label ?? activeSpendingType)
    }
    if (activeCategory !== 'all') {
      parts.push(CATEGORY_MAP[activeCategory]?.label ?? activeCategory)
    }
    if (activeQuery.trim()) {
      parts.push(`"${activeQuery.trim()}"`)
    }
    return parts
  }, [activeSpendingType, activeCategory, activeQuery])

  if (totalExpenseCount === 0 && isLoadingCloud) {
    return (
      <section className="card empty-state">
        <div className="spinner" />
        <p className="empty-desc">Loading your expenses…</p>
      </section>
    )
  }

  if (totalExpenseCount === 0) {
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
            {scope === 'month' ? formatMonthLabel(selectedMonth) : `Year ${selectedYear}`}
            {filterParts.length > 0 && ` · Filtered: ${filterParts.join(' · ')}`}
          </p>
        </div>
        <div className="scope-toggle" role="group" aria-label="Timeframe">
          <button type="button" className={scope === 'month' ? 'active' : ''} onClick={() => onScopeChange('month')}>
            Month
          </button>
          <button
            type="button"
            className={scope === 'year' ? 'active' : ''}
            onClick={() => {
              onScopeChange('year')
              setTrendMode('monthly')
            }}
          >
            Year
          </button>
        </div>
      </div>

      {/* Hero KPI + secondary stats */}
      <section className="hero-summary">
        <div className="kpi-hero">
          <div className="kpi-hero-label">
            <span>
              {scope === 'month'
                ? selectedMonth === currentMonth
                  ? 'Total spent this month'
                  : `Total spent in ${formatMonthLabel(selectedMonth)}`
                : `Total spent in ${selectedYear}`}
            </span>
            {periodDelta !== null && (
              <span className="delta-badge">
                {periodDelta <= 0 ? <ArrowDownRight size={13} /> : <ArrowUpRight size={13} />}
                {Math.abs(Math.round(periodDelta))}% vs {prevComparison.badgeLabel}
              </span>
            )}
          </div>
          <div className="kpi-hero-value tabular">{formatCurrency(totalSpent, currency)}</div>
          <div className="kpi-hero-foot">
            <span>
              {scopedExpenses.length} {scopedExpenses.length === 1 ? 'expense' : 'expenses'}
            </span>
            {prevPeriodTotal > 0 && (
              <span style={{ opacity: 0.78 }}>
                · {prevComparison.footLabel} {formatCurrency(prevPeriodTotal, currency)}
              </span>
            )}
          </div>
        </div>

        <div className="kpi-grid">
          <div className="kpi-tile">
            <span className="kpi-tile-label">{averageMetric.label}</span>
            <span className="kpi-tile-value tabular">{formatCurrency(averageMetric.value, currency)}</span>
            <span className="kpi-tile-sub">{averageMetric.sub}</span>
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
          <h2 className="empty-title">
            {hasFilters
              ? 'No matching expenses'
              : `No expenses in ${scope === 'month' ? formatMonthLabel(selectedMonth) : selectedYear}`}
          </h2>
          <p className="empty-desc">
            {hasFilters
              ? `No expenses match your current filter in ${scope === 'month' ? formatMonthLabel(selectedMonth) : selectedYear}.`
              : `Switch to another ${scope === 'month' ? 'month' : 'year'} or log a new expense to see insights for this period.`}
          </p>
          <div className="empty-actions">
            {hasFilters && (
              <button type="button" className="btn btn-secondary" onClick={onClearFilters}>
                <X size={15} />
                Clear filter
              </button>
            )}
            <button type="button" className="btn btn-primary" onClick={onAddExpense}>
              <Plus size={16} />
              Add expense
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* Needs vs Wants summary */}
          <section className="card needs-wants-card">
            <div className="card-header" style={{ marginBottom: 14 }}>
              <h2 className="card-title">Needs vs Wants</h2>
              {hasFilters ? (
                <button type="button" className="card-action-btn active" onClick={onClearFilters}>
                  Clear filter
                  <X size={13} />
                </button>
              ) : (
                <button type="button" className="card-action-btn" onClick={onViewAllExpenses}>
                  Filter
                  <ChevronRight size={14} />
                </button>
              )}
            </div>

            <div className="split-bar" role="img" aria-label={`Needs ${spendingBreakdown[0].pct}%, Wants ${spendingBreakdown[1].pct}%`}>
              {spendingBreakdown.map((item) =>
                item.amount > 0 && item.pct > 0 ? (
                  <div
                    key={item.id}
                    className={`split-bar-segment ${item.id}`}
                    style={{
                      width: `${item.pct}%`,
                      background: isDark ? item.colorDark : item.color,
                    }}
                  />
                ) : null,
              )}
            </div>

            <div className="needs-wants-grid">
              {spendingBreakdown.map((item) => {
                const color = isDark ? item.colorDark : item.color
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="nw-stat-tile"
                    aria-label={`Filter expenses by ${item.label}`}
                    onClick={() => onOpenSpendingType(item.id)}
                  >
                    <div className="nw-stat-top">
                      <span className="nw-stat-label">
                        <span className="category-dot" style={{ background: color }} />
                        <span>{item.label}</span>
                      </span>
                      <span className="nw-stat-pct tabular" style={{ color }}>
                        {item.pct}%
                        <ChevronRight size={13} className="inline-chevron" />
                      </span>
                    </div>
                    <div className="nw-stat-value tabular">{formatCurrency(item.amount, currency)}</div>
                    <div className="nw-stat-sub">
                      {item.count} {item.count === 1 ? 'entry' : 'entries'} · {item.shortHint}
                    </div>
                  </button>
                )
              })}
            </div>
          </section>

          {/* Charts Grid */}
          <section className="analysis-grid">
            <div className="card">
              <div className="card-header">
                <h2 className="card-title">By category</h2>
                {hasFilters ? (
                  <button type="button" className="card-action-btn active" onClick={onClearFilters}>
                    Clear filter
                    <X size={13} />
                  </button>
                ) : (
                  <button type="button" className="card-action-btn" onClick={onViewAllExpenses}>
                    Filter
                    <ChevronRight size={14} />
                  </button>
                )}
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
                    <span className="donut-center-label">
                      {categoryBreakdown.length} {categoryBreakdown.length === 1 ? 'category' : 'categories'}
                    </span>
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
                      aria-label={`Filter expenses by ${cat.label}`}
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
                          <ChevronRight size={13} className="row-chevron" />
                        </div>
                      </div>
                      <div className="bar-track">
                        <div
                          className="bar-fill"
                          style={{ width: `${cat.pct > 0 ? Math.max(cat.pct, 3) : 0}%`, background: cat.color }}
                        />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="card" style={{ display: 'flex', flexDirection: 'column' }}>
              <div className="card-header" style={{ marginBottom: 10 }}>
                <h2 className="card-title">Spending trend</h2>
                {scope === 'month' ? (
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
                ) : (
                  <span className="card-meta">Jan–Dec {selectedYear}</span>
                )}
              </div>

              <div className="chart-legend">
                <span className="chart-legend-item">
                  <span className="category-dot" style={{ background: needColor }} />
                  Needs
                </span>
                <span className="chart-legend-item">
                  <span className="category-dot" style={{ background: wantColor }} />
                  Wants
                </span>
              </div>

              <div className="chart-box" style={{ flex: 1, minHeight: 240 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={activeTrendData} margin={{ top: 8, right: 6, left: 0, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke={gridStroke} />
                    <XAxis
                      dataKey="label"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: axisColor, fontSize: 11.5 }}
                      interval={trendMode === 'daily' && scope === 'month' ? 4 : scope === 'year' ? 'preserveStartEnd' : 0}
                      minTickGap={6}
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
                        const row = payload[0].payload as {
                          fullLabel: string
                          amount: number
                          need: number
                          want: number
                        }
                        return (
                          <div className="chart-tooltip">
                            <div className="chart-tooltip-label">{row.fullLabel}</div>
                            <div className="chart-tooltip-value tabular">
                              {formatCurrency(row.amount, currency)}
                            </div>
                            {row.amount > 0 && (
                              <div className="chart-tooltip-breakdown">
                                <div className="chart-tooltip-row">
                                  <span>
                                    <span className="category-dot" style={{ background: needColor }} />
                                    Needs
                                  </span>
                                  <span className="tabular">{formatCurrency(row.need, currency)}</span>
                                </div>
                                <div className="chart-tooltip-row">
                                  <span>
                                    <span className="category-dot" style={{ background: wantColor }} />
                                    Wants
                                  </span>
                                  <span className="tabular">{formatCurrency(row.want, currency)}</span>
                                </div>
                              </div>
                            )}
                          </div>
                        )
                      }}
                    />
                    <Bar
                      dataKey="need"
                      stackId="spend"
                      fill={needColor}
                      maxBarSize={38}
                      shape={(barProps) => {
                        const { x, y, width, height, fill, payload } = barProps as {
                          x?: number
                          y?: number
                          width?: number
                          height?: number
                          fill?: string
                          payload?: { want?: number }
                        }
                        const roundTop = (payload?.want ?? 0) <= 0
                        return (
                          <Rectangle
                            x={x}
                            y={y}
                            width={width}
                            height={height}
                            fill={fill}
                            radius={roundTop ? [4, 4, 0, 0] : [0, 0, 0, 0]}
                          />
                        )
                      }}
                    />
                    <Bar dataKey="want" stackId="spend" fill={wantColor} radius={[4, 4, 0, 0]} maxBarSize={38} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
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
                      <span>{cat.shortLabel}</span>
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
