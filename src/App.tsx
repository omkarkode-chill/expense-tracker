import {
  ChevronLeft,
  ChevronRight,
  Cloud,
  LayoutDashboard,
  ListOrdered,
  Plus,
  Settings,
} from 'lucide-react'
import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react'
import { AuthView } from './components/AuthView'
import { ExpenseModal } from './components/ExpenseModal'
import { ExpensesView } from './components/ExpensesView'
import { SettingsView } from './components/SettingsView'
import { CATEGORY_MAP, SPENDING_TYPE_MAP } from './constants'
import { useExpenses } from './hooks/useExpenses'
import {
  formatMonthLabel,
  getMonthKey,
  getTodayISO,
  getYearKey,
  shiftMonthKey,
  shiftYearInMonthKey,
} from './lib/format'
import { loadSettings, saveSettings } from './lib/storage'
import type { AppSettings, AppView, CategoryId, Expense, ExpenseInput, SpendingType, TimeScope } from './types'

const OverviewView = lazy(() =>
  import('./components/OverviewView').then((mod) => ({ default: mod.OverviewView })),
)

export function App() {
  const {
    config,
    mode,
    user,
    authReady,
    expenses,
    syncStatus,
    lastSyncedAt,
    isLoadingCloud,
    errorMessage,
    hasSupabaseConfig,
    signIn,
    signUp,
    signOut,
    saveSupabaseConnection,
    disconnectSupabaseConfig,
    enterLocalMode,
    enterCloudMode,
    fetchCloudExpenses,
    dismissError,
    addExpense,
    updateExpense,
    deleteExpense,
    importExpenses,
    loadSampleData,
    clearLocalData,
  } = useExpenses()

  const [settings, setSettings] = useState<AppSettings>(() => loadSettings())
  const [systemDark, setSystemDark] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)').matches : false,
  )
  const [view, setView] = useState<AppView>('overview')
  const [scope, setScope] = useState<TimeScope>('month')
  const [todayISO, setTodayISO] = useState<string>(() => getTodayISO())
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getMonthKey(getTodayISO()))
  const [historyCategory, setHistoryCategory] = useState<CategoryId | 'all'>('all')
  const [historySpendingType, setHistorySpendingType] = useState<SpendingType | 'all'>('all')
  const [historyQuery, setHistoryQuery] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const currentMonthKey = getMonthKey(todayISO)
  const isDark = settings.theme === 'dark' || (settings.theme === 'system' && systemDark)

  const maxMonthKey = useMemo(() => {
    let max = currentMonthKey
    for (const e of expenses) {
      const m = getMonthKey(e.date)
      if (m > max) max = m
    }
    return max
  }, [expenses, currentMonthKey])
  const maxYearKey = getYearKey(maxMonthKey)
  const activeMonth = selectedMonth > maxMonthKey ? maxMonthKey : selectedMonth
  const selectedYearKey = getYearKey(activeMonth)
  const defaultExpenseDate = activeMonth === currentMonthKey ? todayISO : `${activeMonth}-01`

  useEffect(() => {
    const syncToday = () => {
      const next = getTodayISO()
      setTodayISO((prev) => (prev === next ? prev : next))
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncToday()
      }
    }

    const now = new Date()
    const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1)
    const msUntilMidnight = Math.max(1000, nextMidnight.getTime() - now.getTime())
    const timer = window.setTimeout(syncToday, msUntilMidnight)

    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [todayISO])

  const hasFilters = Boolean(
    historyQuery.trim() || historyCategory !== 'all' || historySpendingType !== 'all',
  )

  const filteredExpenses = useMemo(() => {
    const q = historyQuery.trim().toLowerCase()
    if (!q && historyCategory === 'all' && historySpendingType === 'all') {
      return expenses
    }
    const numericQ = q.replace(/[,₹$€£\s]/g, '')
    return expenses.filter((e) => {
      if (historyCategory !== 'all' && e.category !== historyCategory) return false
      if (historySpendingType !== 'all' && e.spendingType !== historySpendingType) return false
      if (q) {
        const catMeta = CATEGORY_MAP[e.category]
        const catText = `${catMeta?.label ?? ''} ${catMeta?.shortLabel ?? ''}`.toLowerCase()
        const st = SPENDING_TYPE_MAP[e.spendingType]
        const typeText = `${st?.label ?? ''} ${st?.shortLabel ?? ''}`.toLowerCase()
        const note = e.note.toLowerCase()
        const amountStr = `${e.amount} ${e.amount.toFixed(2)}`
        const matchesAmount = Boolean(numericQ) && amountStr.includes(numericQ)
        if (!note.includes(q) && !catText.includes(q) && !typeText.includes(q) && !matchesAmount) {
          return false
        }
      }
      return true
    })
  }, [expenses, historyCategory, historySpendingType, historyQuery])

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = isDark ? 'dark' : 'light'
    const themeColor = isDark ? '#101413' : '#0F5C4D'
    const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
    if (metas.length === 0) {
      const meta = document.createElement('meta')
      meta.name = 'theme-color'
      meta.content = themeColor
      document.head.appendChild(meta)
    } else {
      metas.forEach((meta) => {
        meta.removeAttribute('media')
        meta.content = themeColor
      })
    }
  }, [isDark])

  const notify = useCallback((message: string) => {
    setToast(message)
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 3200)
    return () => window.clearTimeout(timer)
  }, [toast])

  function handleUpdateSettings(next: AppSettings) {
    setSettings(next)
    saveSettings(next)
  }

  function openNewExpense() {
    setEditingExpense(null)
    setModalOpen(true)
  }

  function openEditExpense(expense: Expense) {
    setEditingExpense(expense)
    setModalOpen(true)
  }

  async function handleSaveExpense(input: ExpenseInput, editingId?: string) {
    if (editingId) {
      await updateExpense(editingId, input)
      notify('Expense updated.')
    } else {
      await addExpense(input)
      notify('Expense added.')
    }
  }

  async function handleDeleteExpense(id: string) {
    await deleteExpense(id)
    notify('Expense deleted.')
  }

  function handleClearFilters() {
    setHistoryCategory('all')
    setHistorySpendingType('all')
    setHistoryQuery('')
  }

  function handleOpenCategory(category: CategoryId) {
    setHistoryCategory(category)
    setHistorySpendingType('all')
    setHistoryQuery('')
    setView('expenses')
  }

  function handleOpenSpendingType(spendingType: SpendingType) {
    setHistorySpendingType(spendingType)
    setHistoryCategory('all')
    setHistoryQuery('')
    setView('expenses')
  }

  if (!authReady && mode === 'cloud' && hasSupabaseConfig) {
    return (
      <div className="loading-screen">
        <div className="spinner" />
        <span>Loading Spendlog…</span>
      </div>
    )
  }

  // Show auth / Supabase setup when in cloud mode and not signed in
  if (mode === 'cloud' && (!hasSupabaseConfig || !user)) {
    return (
      <AuthView
        config={config}
        onSignIn={signIn}
        onSignUp={signUp}
        onSaveConfig={(url, key) => {
          saveSupabaseConnection(url, key)
          notify('Supabase project saved.')
        }}
        onEnterLocalMode={() => {
          enterLocalMode()
          notify('Switched to local browser mode.')
        }}
      />
    )
  }

  const syncLabel =
    mode === 'local'
      ? 'Local'
      : syncStatus === 'synced'
        ? 'Synced'
        : syncStatus === 'syncing'
          ? 'Syncing'
          : syncStatus === 'offline'
            ? 'Offline'
            : 'Sync error'

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="top-bar-inner">
          <a
            href="#overview"
            className="brand"
            onClick={(e) => {
              e.preventDefault()
              setView('overview')
            }}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 64 64"
              fill="none"
              className="brand-mark"
              aria-hidden="true"
            >
              <rect width="64" height="64" rx="16" fill="#0F5C4D" />
              <rect x="14" y="18" width="36" height="28" rx="6" fill="#F5F4F0" />
              <path d="M14 27H50" stroke="#0F5C4D" strokeWidth="2.5" />
              <rect x="20" y="34" width="12" height="4" rx="2" fill="#0F5C4D" />
              <circle cx="42" cy="36" r="3" fill="#D97736" />
              <path d="M24 18C24 14.6863 26.6863 12 30 12H34C37.3137 12 40 14.6863 40 18" stroke="#A7D7C5" strokeWidth="3" strokeLinecap="round" />
            </svg>
            <span>Spendlog</span>
          </a>

          <nav className="desktop-nav" aria-label="Primary">
            <button
              type="button"
              id="nav-overview"
              className={`nav-tab ${view === 'overview' ? 'active' : ''}`}
              onClick={() => setView('overview')}
            >
              <LayoutDashboard size={15} />
              Overview
            </button>
            <button
              type="button"
              id="nav-expenses"
              className={`nav-tab ${view === 'expenses' ? 'active' : ''}`}
              onClick={() => setView('expenses')}
            >
              <ListOrdered size={15} />
              Expenses
            </button>
            <button
              type="button"
              id="nav-settings"
              className={`nav-tab ${view === 'settings' ? 'active' : ''}`}
              onClick={() => setView('settings')}
            >
              <Settings size={15} />
              Settings
            </button>
          </nav>

          <div className="top-bar-actions">
            {mode === 'cloud' ? (
              <button
                type="button"
                className={`sync-pill sync-pill-btn ${syncStatus}`}
                title={
                  lastSyncedAt
                    ? `Synced ${lastSyncedAt.toLocaleTimeString()} · Click to refresh`
                    : `${syncLabel} · Click to refresh`
                }
                aria-label={`${syncLabel}. Refresh cloud sync`}
                disabled={syncStatus === 'syncing'}
                onClick={() => void fetchCloudExpenses()}
              >
                <span className="sync-dot" />
                {syncLabel}
              </button>
            ) : (
              <span className={`sync-pill ${syncStatus}`} title={syncLabel}>
                <span className="sync-dot" />
                {syncLabel}
              </span>
            )}
            <button
              type="button"
              id="add-expense-desktop-btn"
              className="btn btn-primary btn-sm btn-primary-desktop"
              onClick={openNewExpense}
            >
              <Plus size={16} />
              Add expense
            </button>
          </div>
        </div>
      </header>

      <main className="main-content">
        {mode === 'local' && (
          <div className="banner banner-local">
            <span>
              <strong>Local mode:</strong> expenses are saved only in this browser.
            </span>
            <button type="button" className="btn btn-primary btn-sm" onClick={enterCloudMode}>
              <Cloud size={14} />
              Connect cloud sync
            </button>
          </div>
        )}

        {errorMessage && (
          <div className="banner banner-error">
            <span>{errorMessage}</span>
            <div style={{ display: 'flex', gap: 8 }}>
              {mode === 'cloud' && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => void fetchCloudExpenses()}>
                  Retry
                </button>
              )}
              <button type="button" className="btn btn-ghost btn-sm" onClick={dismissError}>
                Dismiss
              </button>
            </div>
          </div>
        )}

        {view !== 'settings' && (
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 16 }}>
            <div className="month-switcher" aria-label={scope === 'month' ? 'Select month' : 'Select year'}>
              <button
                type="button"
                className="month-switcher-btn"
                aria-label={scope === 'month' ? 'Previous month' : 'Previous year'}
                onClick={() =>
                  setSelectedMonth(
                    scope === 'month'
                      ? shiftMonthKey(activeMonth, -1)
                      : shiftYearInMonthKey(activeMonth, -1, maxMonthKey),
                  )
                }
              >
                <ChevronLeft size={17} />
              </button>
              <span className="month-switcher-label">
                {scope === 'month' ? formatMonthLabel(activeMonth) : selectedYearKey}
              </span>
              <button
                type="button"
                className="month-switcher-btn"
                aria-label={scope === 'month' ? 'Next month' : 'Next year'}
                disabled={scope === 'month' ? activeMonth >= maxMonthKey : selectedYearKey >= maxYearKey}
                onClick={() =>
                  setSelectedMonth(
                    scope === 'month'
                      ? shiftMonthKey(activeMonth, 1)
                      : shiftYearInMonthKey(activeMonth, 1, maxMonthKey),
                  )
                }
              >
                <ChevronRight size={17} />
              </button>
            </div>
          </div>
        )}

        {view === 'overview' && (
          <Suspense
            fallback={
              <section className="card empty-state">
                <div className="spinner" />
                <p className="empty-desc">Loading overview…</p>
              </section>
            }
          >
            <OverviewView
              expenses={filteredExpenses}
              totalExpenseCount={expenses.length}
              isLoadingCloud={isLoadingCloud}
              todayISO={todayISO}
              selectedMonth={activeMonth}
              scope={scope}
              onScopeChange={setScope}
              currency={settings.currency}
              isDark={isDark}
              isLocalMode={mode === 'local'}
              activeCategory={historyCategory}
              activeSpendingType={historySpendingType}
              activeQuery={historyQuery}
              hasFilters={hasFilters}
              onClearFilters={handleClearFilters}
              onAddExpense={openNewExpense}
              onEditExpense={openEditExpense}
              onOpenCategory={handleOpenCategory}
              onOpenSpendingType={handleOpenSpendingType}
              onViewAllExpenses={() => setView('expenses')}
              onLoadSampleData={() => {
                loadSampleData()
                notify('Loaded sample expenses.')
              }}
            />
          </Suspense>
        )}

        {view === 'expenses' && (
          <ExpensesView
            expenses={filteredExpenses}
            todayISO={todayISO}
            selectedMonth={activeMonth}
            scope={scope}
            onScopeChange={setScope}
            currency={settings.currency}
            isDark={isDark}
            initialCategory={historyCategory}
            initialSpendingType={historySpendingType}
            query={historyQuery}
            hasFilters={hasFilters}
            onCategoryChange={setHistoryCategory}
            onSpendingTypeChange={setHistorySpendingType}
            onQueryChange={setHistoryQuery}
            onClearFilters={handleClearFilters}
            onAddExpense={openNewExpense}
            onEditExpense={openEditExpense}
          />
        )}

        {view === 'settings' && (
          <SettingsView
            settings={settings}
            expenses={expenses}
            mode={mode}
            userEmail={user?.email ?? null}
            config={config}
            syncStatus={syncStatus}
            lastSyncedAt={lastSyncedAt}
            onUpdateSettings={handleUpdateSettings}
            onRefreshSync={fetchCloudExpenses}
            onImportExpenses={importExpenses}
            onSignOut={signOut}
            onEnterCloudMode={enterCloudMode}
            onDisconnectConfig={disconnectSupabaseConfig}
            onLoadSampleData={loadSampleData}
            onClearLocalData={clearLocalData}
            onNotify={notify}
          />
        )}
      </main>

      {/* Mobile Floating Add Button */}
      {view !== 'settings' && (
        <button
          type="button"
          id="add-expense-fab"
          className="fab"
          aria-label="Add expense"
          onClick={openNewExpense}
        >
          <Plus size={26} strokeWidth={2.4} />
        </button>
      )}

      {/* Mobile Bottom Navigation */}
      <nav className="bottom-nav" aria-label="Primary mobile">
        <button
          type="button"
          className={`bottom-nav-btn ${view === 'overview' ? 'active' : ''}`}
          onClick={() => setView('overview')}
        >
          <LayoutDashboard size={20} />
          <span>Overview</span>
        </button>
        <button
          type="button"
          className={`bottom-nav-btn ${view === 'expenses' ? 'active' : ''}`}
          onClick={() => setView('expenses')}
        >
          <ListOrdered size={20} />
          <span>Expenses</span>
        </button>
        <button
          type="button"
          className={`bottom-nav-btn ${view === 'settings' ? 'active' : ''}`}
          onClick={() => setView('settings')}
        >
          <Settings size={20} />
          <span>Settings</span>
        </button>
      </nav>

      <ExpenseModal
        open={modalOpen}
        currency={settings.currency}
        editing={editingExpense}
        defaultDate={defaultExpenseDate}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveExpense}
        onDelete={handleDeleteExpense}
      />

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <span>{toast}</span>
        </div>
      )}
    </div>
  )
}

export default App
