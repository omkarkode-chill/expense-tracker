import type { User } from '@supabase/supabase-js'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { MAX_EXPENSE_AMOUNT } from '../constants'
import type { ImportedExpenseRow } from '../lib/format'
import { createSampleExpenses } from '../lib/sampleData'
import {
  clearManualSupabaseConfig,
  loadLocalExpenses,
  loadPreferredMode,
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
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const expensesRef = useRef<Expense[]>(expenses)
  useEffect(() => {
    expensesRef.current = expenses
  }, [expenses])

  const setExpensesSynced = useCallback((next: Expense[]) => {
    const sorted = sortExpenses(next)
    expensesRef.current = sorted
    setExpenses(sorted)
  }, [])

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

  const supabase = useMemo(() => getSupabaseClient(config), [config])

  // Keep Supabase auth session in sync without hijacking explicit local mode on reload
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
        } else {
          setUser(data.session?.user ?? null)
        }
        setAuthReady(true)
      })
      .catch(() => {
        if (!active) return
        setUser(null)
        setAuthReady(true)
      })

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return
      setUser(session?.user ?? null)
      if (event === 'SIGNED_IN' && session?.user) {
        setMode('cloud')
        savePreferredMode('cloud')
      }
    })

    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [supabase])

  const fetchCloudExpenses = useCallback(async () => {
    if (!supabase || !user) return
    if (!navigator.onLine) {
      setSyncStatus('offline')
      return
    }

    setSyncStatus('syncing')
    setErrorMessage(null)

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

    setExpensesSynced(allRows.map(rowToExpense))
    setSyncStatus('synced')
    setLastSyncedAt(new Date())
  }, [supabase, user, setExpensesSynced])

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

  // Refresh cloud expenses when user signs in
  useEffect(() => {
    if (mode !== 'cloud' || !supabase || !user) return
    const timer = window.setTimeout(() => {
      void fetchCloudExpenses()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [mode, supabase, user, fetchCloudExpenses])

  const signIn = useCallback(
    async (email: string, password: string) => {
      if (!supabase) throw new Error('Supabase is not configured yet.')
      setErrorMessage(null)
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (error) throw error
      setMode('cloud')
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
    if (supabase) {
      await supabase.auth.signOut()
    }
    setUser(null)
    setExpensesSynced([])
    setSyncStatus('offline')
    setLastSyncedAt(null)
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
    savePreferredMode('cloud')
    setErrorMessage(null)
  }, [])

  const disconnectSupabaseConfig = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut()
    }
    clearManualSupabaseConfig()
    setUser(null)
    setExpensesSynced([])
    setSyncStatus('offline')
    setLastSyncedAt(null)
    setConfig(getActiveSupabaseConfig())
  }, [supabase, setExpensesSynced])

  const enterLocalMode = useCallback(() => {
    setMode('local')
    savePreferredMode('local')
    setErrorMessage(null)
    setExpensesSynced(loadLocalExpenses())
    setSyncStatus('local')
  }, [setExpensesSynced])

  const enterCloudMode = useCallback(() => {
    setMode('cloud')
    savePreferredMode('cloud')
    setSyncStatus('offline')
  }, [])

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

      setSyncStatus('syncing')
      setErrorMessage(null)

      const { data, error } = await supabase
        .from('expenses')
        .insert({
          user_id: user.id,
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
      setExpensesSynced([created, ...expensesRef.current])
      setSyncStatus('synced')
      setLastSyncedAt(new Date())
      return created
    },
    [mode, supabase, user, commitLocalExpenses, setExpensesSynced],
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
      setExpensesSynced(expensesRef.current.map((item) => (item.id === id ? updated : item)))
      setSyncStatus('synced')
      setLastSyncedAt(new Date())
      return updated
    },
    [mode, supabase, user, commitLocalExpenses, setExpensesSynced],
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

      setSyncStatus('syncing')
      setErrorMessage(null)

      const { error } = await supabase.from('expenses').delete().eq('id', id)
      if (error) {
        setSyncStatus('error')
        setErrorMessage(error.message)
        throw error
      }

      setExpensesSynced(expensesRef.current.filter((item) => item.id !== id))
      setSyncStatus('synced')
      setLastSyncedAt(new Date())
    },
    [mode, supabase, user, commitLocalExpenses, setExpensesSynced],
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

      setSyncStatus('syncing')
      setErrorMessage(null)

      const allAdded: Expense[] = []
      for (let i = 0; i < uniqueRows.length; i += IMPORT_CHUNK_SIZE) {
        const chunk = uniqueRows.slice(i, i + IMPORT_CHUNK_SIZE)
        const payload = chunk.map((row) => ({
          user_id: user.id,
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
          if (allAdded.length > 0) {
            setExpensesSynced([...allAdded, ...current])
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

      setExpensesSynced([...allAdded, ...current])
      setSyncStatus('synced')
      setLastSyncedAt(new Date())
      return { added: allAdded.length, duplicatesSkipped }
    },
    [mode, supabase, user, commitLocalExpenses, setExpensesSynced],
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

  return {
    config,
    mode,
    user,
    authReady,
    expenses,
    syncStatus,
    lastSyncedAt,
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
    addExpense,
    updateExpense,
    deleteExpense,
    importExpenses,
    loadSampleData,
    clearLocalData,
  }
}
