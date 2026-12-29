import type { User } from '@supabase/supabase-js'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { MAX_EXPENSE_AMOUNT } from '../constants'
import type { ImportedExpenseRow } from '../lib/format'
import { createSampleExpenses } from '../lib/sampleData'
import {
  clearCloudCache,
  clearManualSupabaseConfig,
  loadCloudCache,
  loadLocalExpenses,
  loadPreferredMode,
  saveCloudCache,
  saveLocalExpenses,
  saveManualSupabaseConfig,
  savePreferredMode,
} from '../lib/storage'
import { getActiveSupabaseConfig, getSupabaseClient } from '../lib/supabase'
import type { CategoryId, Expense, ExpenseInput, SpendingType, SupabaseConfig, SyncStatus } from '../types'

const CLOUD_PAGE_SIZE = 1000
const IMPORT_CHUNK_SIZE = 250

interface DbExpenseRow {
  id: string
  user_id: string
  amount: number | string
  category: string
  note: string | null
  spending_type: string | null
  expense_date: string
  created_at: string
  updated_at: string
}

function rowToExpense(row: DbExpenseRow): Expense {
  const spendingType: SpendingType = row.spending_type === 'want' ? 'want' : 'need'
  return {
    id: row.id,
    userId: row.user_id,
    amount: Number(row.amount),
    category: row.category as CategoryId,
    note: row.note ?? '',
    spendingType,
    date: row.expense_date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function sortExpenses(list: Expense[]): Expense[] {
  return list.slice().sort((a, b) => {
    const dateDiff = b.date.localeCompare(a.date)
    if (dateDiff !== 0) return dateDiff
    return b.createdAt.localeCompare(a.createdAt)
  })
}

function expenseFingerprint(row: Pick<ExpenseInput, 'date' | 'amount' | 'category' | 'spendingType' | 'note'>): string {
  const rounded = Math.round(row.amount * 100) / 100
  return `${row.date}|${rounded.toFixed(2)}|${row.category}|${row.spendingType}|${row.note.trim().toLowerCase()}`
}

function getInitialMode(): 'cloud' | 'local' {
  const preferred = loadPreferredMode()
  if (preferred === 'local') return 'local'
  return 'cloud'
}

export function useExpenses() {
  const [config, setConfig] = useState<SupabaseConfig | null>(() => getActiveSupabaseConfig())
  const [mode, setMode] = useState<'cloud' | 'local'>(() => getInitialMode())
  const [user, setUser] = useState<User | null>(null)
  const [authReady, setAuthReady] = useState<boolean>(
    () => !getActiveSupabaseConfig() || getInitialMode() === 'local',
  )
  const [expenses, setExpenses] = useState<Expense[]>(() => {
    if (getInitialMode() === 'local') {
      return sortExpenses(loadLocalExpenses())
    }
    return []
  })
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() =>
    getInitialMode() === 'local' ? 'local' : 'offline',
  )
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null)
  const [cloudLoaded, setCloudLoaded] = useState<boolean>(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const expensesRef = useRef<Expense[]>(expenses)
  const modeRef = useRef(mode)
  const activeUserIdRef = useRef<string | null>(user?.id ?? null)
  const fetchRequestIdRef = useRef(0)

  useEffect(() => {
    expensesRef.current = expenses
  }, [expenses])

  useEffect(() => {
    modeRef.current = mode
  }, [mode])

  useEffect(() => {
    activeUserIdRef.current = user?.id ?? null
  }, [user])

  const setExpensesSynced = useCallback((next: Expense[]) => {
    const sorted = sortExpenses(next)
    expensesRef.current = sorted
    setExpenses(sorted)
    return sorted
  }, [])

  const setCloudExpensesSynced = useCallback(
    (userId: string, next: Expense[], syncedAt: Date) => {
      const sorted = setExpensesSynced(next)
      saveCloudCache(userId, sorted, syncedAt)
      setLastSyncedAt(syncedAt)
      setCloudLoaded(true)
    },
    [setExpensesSynced],
  )

  const commitLocalExpenses = useCallback((next: Expense[]) => {
    const sorted = sortExpenses(next)
    if (!saveLocalExpenses(sorted)) {
      const msg = 'Could not save to browser storage. Storage may be full or disabled.'
      setErrorMessage(msg)
      throw new Error(msg)
    }
    expensesRef.current = sorted
    setExpenses(sorted)
  }, [])

  const dismissError = useCallback(() => {
    setErrorMessage(null)
  }, [])

  const supabase = useMemo(() => getSupabaseClient(config), [config])

  // Keep Supabase auth session in sync without hijacking explicit local mode
  useEffect(() => {
    if (!supabase) return

    let active = true

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!active) return
        if (error) {
          setErrorMessage(error.message)
          setUser(null)
          activeUserIdRef.current = null
        } else {
          const nextUser = data.session?.user ?? null
          setUser(nextUser)
          activeUserIdRef.current = nextUser?.id ?? null
        }
        setAuthReady(true)
      })
      .catch(() => {
        if (!active) return
        setUser(null)
        activeUserIdRef.current = null
        setAuthReady(true)
      })

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return
      const nextUser = session?.user ?? null
      setUser(nextUser)
      activeUserIdRef.current = nextUser?.id ?? null
      if (!nextUser) {
        fetchRequestIdRef.current++
        if (modeRef.current === 'cloud') {
          setExpensesSynced([])
          setLastSyncedAt(null)
          setCloudLoaded(false)
          setSyncStatus('offline')
        }
      }
    })

    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [supabase, setExpensesSynced])

  const fetchCloudExpenses = useCallback(async () => {
    if (!supabase || !user || modeRef.current !== 'cloud') return
    const targetUserId = user.id
    const requestId = ++fetchRequestIdRef.current

    if (!navigator.onLine) {
      setSyncStatus('offline')
      return
    }

    setSyncStatus('syncing')
    setErrorMessage(null)

    const isStale = () =>
      requestId !== fetchRequestIdRef.current ||
      modeRef.current !== 'cloud' ||
      activeUserIdRef.current !== targetUserId

    const allRows: DbExpenseRow[] = []
    let from = 0

    while (true) {
      const { data, error } = await supabase
        .from('expenses')
        .select('id, user_id, amount, category, note, spending_type, expense_date, created_at, updated_at')
        .order('expense_date', { ascending: false })
        .order('created_at', { ascending: false })
        .order('id', { ascending: true })
        .range(from, from + CLOUD_PAGE_SIZE - 1)

      if (isStale()) return

      if (error) {
        setSyncStatus('error')
        setErrorMessage(error.message)
        return
      }

      const page = (data ?? []) as DbExpenseRow[]
      allRows.push(...page)

      if (page.length < CLOUD_PAGE_SIZE) {
        break
      }
      from += CLOUD_PAGE_SIZE
    }

    if (isStale()) return

    setCloudExpensesSynced(targetUserId, allRows.map(rowToExpense), new Date())
    setSyncStatus('synced')
  }, [supabase, user, setCloudExpensesSynced])

  // Watch online/offline connectivity and re-sync when coming back online
  useEffect(() => {
    const onOffline = () => {
      if (mode === 'cloud' && user) setSyncStatus('offline')
    }
    const onOnline = () => {
      if (mode === 'cloud' && user) {
        void fetchCloudExpenses()
      }
    }
    window.addEventListener('offline', onOffline)
    window.addEventListener('online', onOnline)
    return () => {
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('online', onOnline)
    }
  }, [mode, user, fetchCloudExpenses])

  // Hydrate cached cloud snapshot immediately, then refresh from Supabase
  useEffect(() => {
    if (mode !== 'cloud' || !supabase || !user) return
    const timer = window.setTimeout(() => {
      if (modeRef.current !== 'cloud' || activeUserIdRef.current !== user.id) return
      const cached = loadCloudCache(user.id)
      if (cached) {
        setExpensesSynced(cached.expenses)
        setLastSyncedAt(cached.syncedAt)
        setCloudLoaded(true)
      } else {
        setExpensesSynced([])
        setLastSyncedAt(null)
        setCloudLoaded(false)
      }
      void fetchCloudExpenses()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [mode, supabase, user, setExpensesSynced, fetchCloudExpenses])

  const signIn = useCallback(
    async (email: string, password: string) => {
      if (!supabase) throw new Error('Supabase is not configured yet.')
      setErrorMessage(null)
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (error) throw error
      setMode('cloud')
      modeRef.current = 'cloud'
      savePreferredMode('cloud')
    },
    [supabase],
  )

  const signUp = useCallback(
    async (email: string, password: string) => {
      if (!supabase) throw new Error('Supabase is not configured yet.')
      setErrorMessage(null)
      const { data, error } = await supabase.auth.signUp({ email: email.trim(), password })
      if (error) throw error
      return { needsConfirmation: !data.session }
    },
    [supabase],
  )

  const signOut = useCallback(async () => {
    const previousUserId = activeUserIdRef.current
    fetchRequestIdRef.current++
    if (supabase) {
      await supabase.auth.signOut()
    }
    if (previousUserId) {
      clearCloudCache(previousUserId)
    }
    setUser(null)
    activeUserIdRef.current = null
    setExpensesSynced([])
    setSyncStatus('offline')
    setLastSyncedAt(null)
    setCloudLoaded(false)
    setErrorMessage(null)
  }, [supabase, setExpensesSynced])

  const saveSupabaseConnection = useCallback((url: string, anonKey: string) => {
    const trimmedUrl = url.trim().replace(/\/+$/, '')
    const trimmedKey = anonKey.trim()
    if (!trimmedUrl.startsWith('https://') && !trimmedUrl.startsWith('http://localhost')) {
      throw new Error('Supabase URL must start with https://')
    }
    if (!trimmedKey) {
      throw new Error('Please paste your Supabase publishable or anon key.')
    }
    saveManualSupabaseConfig(trimmedUrl, trimmedKey)
    setConfig({ url: trimmedUrl, anonKey: trimmedKey, source: 'manual' })
    setMode('cloud')
    modeRef.current = 'cloud'
    savePreferredMode('cloud')
    setErrorMessage(null)
  }, [])

  const disconnectSupabaseConfig = useCallback(async () => {
    const previousUserId = activeUserIdRef.current
    fetchRequestIdRef.current++
    if (supabase) {
      await supabase.auth.signOut()
    }
    if (previousUserId) {
      clearCloudCache(previousUserId)
    }
    clearManualSupabaseConfig()
    setUser(null)
    activeUserIdRef.current = null
    setExpensesSynced([])
    setSyncStatus('offline')
    setLastSyncedAt(null)
    setCloudLoaded(false)
    setErrorMessage(null)
    setConfig(getActiveSupabaseConfig())
  }, [supabase, setExpensesSynced])

  const enterLocalMode = useCallback(() => {
    fetchRequestIdRef.current++
    setMode('local')
    modeRef.current = 'local'
    savePreferredMode('local')
    setErrorMessage(null)
    setExpensesSynced(loadLocalExpenses())
    setSyncStatus('local')
  }, [setExpensesSynced])

  const enterCloudMode = useCallback(() => {
    fetchRequestIdRef.current++
    setMode('cloud')
    modeRef.current = 'cloud'
    savePreferredMode('cloud')
    setErrorMessage(null)
    const activeUserId = activeUserIdRef.current
    if (activeUserId && supabase) {
      const cached = loadCloudCache(activeUserId)
      if (cached) {
        setExpensesSynced(cached.expenses)
        setLastSyncedAt(cached.syncedAt)
        setCloudLoaded(true)
      } else {
        setExpensesSynced([])
        setLastSyncedAt(null)
        setCloudLoaded(false)
      }
      setSyncStatus(navigator.onLine ? 'syncing' : 'offline')
    } else {
      setExpensesSynced([])
      setLastSyncedAt(null)
      setCloudLoaded(false)
      setSyncStatus('offline')
    }
  }, [supabase, setExpensesSynced])

  const addExpense = useCallback(
    async (input: ExpenseInput): Promise<Expense> => {
      const roundedAmount = Math.round(input.amount * 100) / 100
      if (!Number.isFinite(roundedAmount) || roundedAmount <= 0 || roundedAmount > MAX_EXPENSE_AMOUNT) {
        throw new Error('Enter a valid amount between 0.01 and 9,999,999,999.99.')
      }

      if (mode === 'local') {
        const now = new Date().toISOString()
        const entry: Expense = {
          id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `local-${Date.now()}`,
          amount: roundedAmount,
          category: input.category,
          note: input.note.trim(),
          spendingType: input.spendingType,
          date: input.date,
          createdAt: now,
          updatedAt: now,
        }
        commitLocalExpenses([entry, ...expensesRef.current])
        setErrorMessage(null)
        return entry
      }

      if (!supabase || !user) {
        throw new Error('Please sign in to save expenses to the cloud.')
      }

      if (!navigator.onLine) {
        setSyncStatus('offline')
        throw new Error('You are offline. Reconnect to save expenses to the cloud.')
      }

      const targetUserId = user.id
      setSyncStatus('syncing')
      setErrorMessage(null)

      const { data, error } = await supabase
        .from('expenses')
        .insert({
          user_id: targetUserId,
          amount: roundedAmount,
          category: input.category,
          note: input.note.trim(),
          spending_type: input.spendingType,
          expense_date: input.date,
        })
        .select('id, user_id, amount, category, note, spending_type, expense_date, created_at, updated_at')
        .single()

      if (error) {
        setSyncStatus('error')
        setErrorMessage(error.message)
        throw error
      }

      const created = rowToExpense(data as DbExpenseRow)
      if (modeRef.current === 'cloud' && activeUserIdRef.current === targetUserId) {
        setCloudExpensesSynced(targetUserId, [created, ...expensesRef.current], new Date())
        setSyncStatus('synced')
      }
      return created
    },
    [mode, supabase, user, commitLocalExpenses, setCloudExpensesSynced],
  )

  const updateExpense = useCallback(
    async (id: string, input: ExpenseInput): Promise<Expense> => {
      const roundedAmount = Math.round(input.amount * 100) / 100
      if (!Number.isFinite(roundedAmount) || roundedAmount <= 0 || roundedAmount > MAX_EXPENSE_AMOUNT) {
        throw new Error('Enter a valid amount between 0.01 and 9,999,999,999.99.')
      }

      if (mode === 'local') {
        const existing = expensesRef.current.find((item) => item.id === id)
        if (!existing) throw new Error('Expense not found.')
        const now = new Date().toISOString()
        const updatedEntry: Expense = {
          ...existing,
          amount: roundedAmount,
          category: input.category,
          note: input.note.trim(),
          spendingType: input.spendingType,
          date: input.date,
          updatedAt: now,
        }
        const next = expensesRef.current.map((item) => (item.id === id ? updatedEntry : item))
        commitLocalExpenses(next)
        setErrorMessage(null)
        return updatedEntry
      }

      if (!supabase || !user) {
        throw new Error('Please sign in to update cloud expenses.')
      }

      if (!navigator.onLine) {
        setSyncStatus('offline')
        throw new Error('You are offline. Reconnect to update cloud expenses.')
      }

      const targetUserId = user.id
      setSyncStatus('syncing')
      setErrorMessage(null)

      const { data, error } = await supabase
        .from('expenses')
        .update({
          amount: roundedAmount,
          category: input.category,
          note: input.note.trim(),
          spending_type: input.spendingType,
          expense_date: input.date,
        })
        .eq('id', id)
        .select('id, user_id, amount, category, note, spending_type, expense_date, created_at, updated_at')
        .single()

      if (error) {
        setSyncStatus('error')
        setErrorMessage(error.message)
        throw error
      }

      const updated = rowToExpense(data as DbExpenseRow)
      if (modeRef.current === 'cloud' && activeUserIdRef.current === targetUserId) {
        setCloudExpensesSynced(
          targetUserId,
          expensesRef.current.map((item) => (item.id === id ? updated : item)),
          new Date(),
        )
        setSyncStatus('synced')
      }
      return updated
    },
    [mode, supabase, user, commitLocalExpenses, setCloudExpensesSynced],
  )

  const deleteExpense = useCallback(
    async (id: string): Promise<void> => {
      if (mode === 'local') {
        commitLocalExpenses(expensesRef.current.filter((item) => item.id !== id))
        setErrorMessage(null)
        return
      }

      if (!supabase || !user) {
        throw new Error('Please sign in to delete cloud expenses.')
      }

      if (!navigator.onLine) {
        setSyncStatus('offline')
        throw new Error('You are offline. Reconnect to delete cloud expenses.')
      }

      const targetUserId = user.id
      setSyncStatus('syncing')
      setErrorMessage(null)

      const { error } = await supabase.from('expenses').delete().eq('id', id)
      if (error) {
        setSyncStatus('error')
        setErrorMessage(error.message)
        throw error
      }

      if (modeRef.current === 'cloud' && activeUserIdRef.current === targetUserId) {
        setCloudExpensesSynced(
          targetUserId,
          expensesRef.current.filter((item) => item.id !== id),
          new Date(),
        )
        setSyncStatus('synced')
      }
    },
    [mode, supabase, user, commitLocalExpenses, setCloudExpensesSynced],
  )

  const importExpenses = useCallback(
    async (rows: ImportedExpenseRow[]): Promise<{ added: number; duplicatesSkipped: number }> => {
      if (rows.length === 0) return { added: 0, duplicatesSkipped: 0 }

      const current = expensesRef.current
      const existingIds = new Set(current.map((item) => item.id))
      const existingCounts = new Map<string, number>()
      for (const item of current) {
        const fp = expenseFingerprint(item)
        existingCounts.set(fp, (existingCounts.get(fp) ?? 0) + 1)
      }

      const uniqueRows: ImportedExpenseRow[] = []
      let duplicatesSkipped = 0
      for (const row of rows) {
        const rounded = Math.round(row.amount * 100) / 100
        if (!Number.isFinite(rounded) || rounded <= 0 || rounded > MAX_EXPENSE_AMOUNT) {
          continue
        }
        const normalized: ImportedExpenseRow = {
          ...row,
          amount: rounded,
          note: row.note.trim(),
        }
        if (normalized.sourceId && existingIds.has(normalized.sourceId)) {
          duplicatesSkipped++
          continue
        }
        const fp = expenseFingerprint(normalized)
        const remaining = existingCounts.get(fp) ?? 0
        if (remaining > 0) {
          existingCounts.set(fp, remaining - 1)
          duplicatesSkipped++
          continue
        }
        if (normalized.sourceId) {
          existingIds.add(normalized.sourceId)
        }
        uniqueRows.push(normalized)
      }

      if (uniqueRows.length === 0) {
        return { added: 0, duplicatesSkipped }
      }

      if (mode === 'local') {
        const now = new Date().toISOString()
        const additions: Expense[] = uniqueRows.map((row, idx) => ({
          id:
            typeof crypto !== 'undefined' && crypto.randomUUID
              ? crypto.randomUUID()
              : `local-imp-${Date.now()}-${idx}`,
          amount: row.amount,
          category: row.category,
          note: row.note,
          spendingType: row.spendingType,
          date: row.date,
          createdAt: now,
          updatedAt: now,
        }))
        commitLocalExpenses([...additions, ...current])
        setErrorMessage(null)
        return { added: additions.length, duplicatesSkipped }
      }

      if (!supabase || !user) {
        throw new Error('Please sign in to import expenses into the cloud.')
      }

      if (!navigator.onLine) {
        setSyncStatus('offline')
        throw new Error('You are offline. Reconnect to import expenses into the cloud.')
      }

      const targetUserId = user.id
      setSyncStatus('syncing')
      setErrorMessage(null)

      const allAdded: Expense[] = []
      for (let i = 0; i < uniqueRows.length; i += IMPORT_CHUNK_SIZE) {
        const chunk = uniqueRows.slice(i, i + IMPORT_CHUNK_SIZE)
        const payload = chunk.map((row) => ({
          user_id: targetUserId,
          amount: row.amount,
          category: row.category,
          note: row.note,
          spending_type: row.spendingType,
          expense_date: row.date,
        }))

        const { data, error } = await supabase
          .from('expenses')
          .insert(payload)
          .select('id, user_id, amount, category, note, spending_type, expense_date, created_at, updated_at')

        if (error) {
          if (allAdded.length > 0 && modeRef.current === 'cloud' && activeUserIdRef.current === targetUserId) {
            setCloudExpensesSynced(targetUserId, [...allAdded, ...current], new Date())
          }
          setSyncStatus('error')
          setErrorMessage(
            allAdded.length > 0
              ? `Imported ${allAdded.length} of ${uniqueRows.length} rows before an error occurred: ${error.message}`
              : error.message,
          )
          throw error
        }

        allAdded.push(...((data ?? []) as DbExpenseRow[]).map(rowToExpense))
      }

      if (modeRef.current === 'cloud' && activeUserIdRef.current === targetUserId) {
        setCloudExpensesSynced(targetUserId, [...allAdded, ...current], new Date())
        setSyncStatus('synced')
      }
      return { added: allAdded.length, duplicatesSkipped }
    },
    [mode, supabase, user, commitLocalExpenses, setCloudExpensesSynced],
  )

  const loadSampleData = useCallback(() => {
    if (mode !== 'local') return
    try {
      commitLocalExpenses(createSampleExpenses())
      setErrorMessage(null)
    } catch {
      // Error message already surfaced via setErrorMessage
    }
  }, [mode, commitLocalExpenses])

  const clearLocalData = useCallback(() => {
    if (mode !== 'local') return
    try {
      commitLocalExpenses([])
      setErrorMessage(null)
    } catch {
      // Error message already surfaced via setErrorMessage
    }
  }, [mode, commitLocalExpenses])

  const isLoadingCloud = mode === 'cloud' && Boolean(user && supabase) && !cloudLoaded && syncStatus !== 'error' && syncStatus !== 'offline'

  return {
    config,
    mode,
    user,
    authReady,
    expenses,
    syncStatus,
    lastSyncedAt,
    isLoadingCloud,
    errorMessage,
    isAuthenticatedCloud: mode === 'cloud' && Boolean(user && supabase),
    hasSupabaseConfig: Boolean(config && supabase),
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
  }
}
