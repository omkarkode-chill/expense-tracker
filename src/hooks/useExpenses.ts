import type { User } from '@supabase/supabase-js'
import { useCallback, useEffect, useMemo, useState } from 'react'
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

export function useExpenses() {
  const [config, setConfig] = useState<SupabaseConfig | null>(() => getActiveSupabaseConfig())
  const [mode, setMode] = useState<'cloud' | 'local'>(() => {
    const cfg = getActiveSupabaseConfig()
    if (!cfg) return loadPreferredMode()
    return 'cloud'
  })
  const [user, setUser] = useState<User | null>(null)
  const [authReady, setAuthReady] = useState<boolean>(() => !getActiveSupabaseConfig())
  const [expenses, setExpenses] = useState<Expense[]>(() => {
    const cfg = getActiveSupabaseConfig()
    if (!cfg && loadPreferredMode() === 'local') {
      return sortExpenses(loadLocalExpenses())
    }
    return []
  })
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() => {
    const cfg = getActiveSupabaseConfig()
    return !cfg && loadPreferredMode() === 'local' ? 'local' : 'offline'
  })
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const supabase = useMemo(() => getSupabaseClient(config), [config])

  // Watch online/offline connectivity
  useEffect(() => {
    const onOffline = () => {
      if (mode === 'cloud' && user) setSyncStatus('offline')
    }
    const onOnline = () => {
      if (mode === 'cloud' && user) setSyncStatus('synced')
    }
    window.addEventListener('offline', onOffline)
    window.addEventListener('online', onOnline)
    return () => {
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('online', onOnline)
    }
  }, [mode, user])

  // Keep Supabase auth session in sync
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

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return
      setUser(session?.user ?? null)
      if (session?.user) {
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

    const { data, error } = await supabase
      .from('expenses')
      .select('id, user_id, amount, category, note, spending_type, expense_date, created_at, updated_at')
      .order('expense_date', { ascending: false })
      .order('created_at', { ascending: false })

    if (error) {
      setSyncStatus('error')
      setErrorMessage(error.message)
      return
    }

    const mapped = sortExpenses((data as DbExpenseRow[]).map(rowToExpense))
    setExpenses(mapped)
    setSyncStatus('synced')
    setLastSyncedAt(new Date())
  }, [supabase, user])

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
    setExpenses([])
    setLastSyncedAt(null)
    setErrorMessage(null)
  }, [supabase])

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
    setConfig(getActiveSupabaseConfig())
  }, [supabase])

  const enterLocalMode = useCallback(() => {
    setMode('local')
    savePreferredMode('local')
    setErrorMessage(null)
    setExpenses(sortExpenses(loadLocalExpenses()))
    setSyncStatus('local')
  }, [])

  const enterCloudMode = useCallback(() => {
    setMode('cloud')
    savePreferredMode('cloud')
  }, [])

  const addExpense = useCallback(
    async (input: ExpenseInput): Promise<Expense> => {
      if (mode === 'local') {
        const now = new Date().toISOString()
        const entry: Expense = {
          id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `local-${Date.now()}`,
          amount: Math.round(input.amount * 100) / 100,
          category: input.category,
          note: input.note.trim(),
          spendingType: input.spendingType,
          date: input.date,
          createdAt: now,
          updatedAt: now,
        }
        setExpenses((prev) => {
          const next = sortExpenses([entry, ...prev])
          saveLocalExpenses(next)
          return next
        })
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
          amount: Math.round(input.amount * 100) / 100,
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
      setExpenses((prev) => sortExpenses([created, ...prev]))
      setSyncStatus('synced')
      setLastSyncedAt(new Date())
      return created
    },
    [mode, supabase, user],
  )

  const updateExpense = useCallback(
    async (id: string, input: ExpenseInput): Promise<Expense> => {
      if (mode === 'local') {
        const now = new Date().toISOString()
        let updatedEntry: Expense | null = null
        setExpenses((prev) => {
          const next = sortExpenses(
            prev.map((item) => {
              if (item.id !== id) return item
              updatedEntry = {
                ...item,
                amount: Math.round(input.amount * 100) / 100,
                category: input.category,
                note: input.note.trim(),
                spendingType: input.spendingType,
                date: input.date,
                updatedAt: now,
              }
              return updatedEntry
            }),
          )
          saveLocalExpenses(next)
          return next
        })
        if (!updatedEntry) throw new Error('Expense not found.')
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
          amount: Math.round(input.amount * 100) / 100,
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
      setExpenses((prev) => sortExpenses(prev.map((item) => (item.id === id ? updated : item))))
      setSyncStatus('synced')
      setLastSyncedAt(new Date())
      return updated
    },
    [mode, supabase, user],
  )

  const deleteExpense = useCallback(
    async (id: string): Promise<void> => {
      if (mode === 'local') {
        setExpenses((prev) => {
          const next = prev.filter((item) => item.id !== id)
          saveLocalExpenses(next)
          return next
        })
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

      setExpenses((prev) => prev.filter((item) => item.id !== id))
      setSyncStatus('synced')
      setLastSyncedAt(new Date())
    },
    [mode, supabase, user],
  )

  const importExpenses = useCallback(
    async (rows: ExpenseInput[]): Promise<number> => {
      if (rows.length === 0) return 0

      if (mode === 'local') {
        const now = new Date().toISOString()
        const additions: Expense[] = rows.map((row, idx) => ({
          id:
            typeof crypto !== 'undefined' && crypto.randomUUID
              ? crypto.randomUUID()
              : `local-imp-${Date.now()}-${idx}`,
          amount: Math.round(row.amount * 100) / 100,
          category: row.category,
          note: row.note.trim(),
          spendingType: row.spendingType,
          date: row.date,
          createdAt: now,
          updatedAt: now,
        }))
        setExpenses((prev) => {
          const next = sortExpenses([...additions, ...prev])
          saveLocalExpenses(next)
          return next
        })
        return additions.length
      }

      if (!supabase || !user) {
        throw new Error('Please sign in to import expenses into the cloud.')
      }

      setSyncStatus('syncing')
      setErrorMessage(null)

      const payload = rows.map((row) => ({
        user_id: user.id,
        amount: Math.round(row.amount * 100) / 100,
        category: row.category,
        note: row.note.trim(),
        spending_type: row.spendingType,
        expense_date: row.date,
      }))

      const { data, error } = await supabase
        .from('expenses')
        .insert(payload)
        .select('id, user_id, amount, category, note, spending_type, expense_date, created_at, updated_at')

      if (error) {
        setSyncStatus('error')
        setErrorMessage(error.message)
        throw error
      }

      const added = (data as DbExpenseRow[]).map(rowToExpense)
      setExpenses((prev) => sortExpenses([...added, ...prev]))
      setSyncStatus('synced')
      setLastSyncedAt(new Date())
      return added.length
    },
    [mode, supabase, user],
  )

  const loadSampleData = useCallback(() => {
    if (mode !== 'local') return
    const sample = sortExpenses(createSampleExpenses())
    setExpenses(sample)
    saveLocalExpenses(sample)
  }, [mode])

  const clearLocalData = useCallback(() => {
    if (mode !== 'local') return
    setExpenses([])
    saveLocalExpenses([])
  }, [mode])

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
