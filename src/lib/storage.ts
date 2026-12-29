import type { AppSettings, Expense, SupabaseConfig } from '../types'

const EXPENSES_KEY = 'spendlog_local_expenses_v1'
const SETTINGS_KEY = 'spendlog_settings_v1'
const SUPABASE_CONFIG_KEY = 'spendlog_supabase_config_v1'
const MODE_KEY = 'spendlog_mode_v1'

export const DEFAULT_SETTINGS: AppSettings = {
  currency: 'INR',
  theme: 'system',
}

export function loadLocalExpenses(): Expense[] {
  try {
    const raw = localStorage.getItem(EXPENSES_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.map((item) => ({
      ...item,
      spendingType: item?.spendingType === 'want' ? 'want' : 'need',
    })) as Expense[]
  } catch {
    return []
  }
}

export function saveLocalExpenses(expenses: Expense[]): boolean {
  try {
    localStorage.setItem(EXPENSES_KEY, JSON.stringify(expenses))
    return true
  } catch {
    return false
  }
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (!raw) return DEFAULT_SETTINGS
    const parsed = JSON.parse(raw) as Partial<AppSettings>
    return {
      currency: parsed.currency ?? DEFAULT_SETTINGS.currency,
      theme: parsed.theme ?? DEFAULT_SETTINGS.theme,
    }
  } catch {
    return DEFAULT_SETTINGS
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadManualSupabaseConfig(): SupabaseConfig | null {
  try {
    const raw = localStorage.getItem(SUPABASE_CONFIG_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { url?: string; anonKey?: string }
    if (!parsed.url?.trim() || !parsed.anonKey?.trim()) return null
    return {
      url: parsed.url.trim().replace(/\/+$/, ''),
      anonKey: parsed.anonKey.trim(),
      source: 'manual',
    }
  } catch {
    return null
  }
}

export function saveManualSupabaseConfig(url: string, anonKey: string): void {
  localStorage.setItem(
    SUPABASE_CONFIG_KEY,
    JSON.stringify({
      url: url.trim().replace(/\/+$/, ''),
      anonKey: anonKey.trim(),
    }),
  )
}

export function clearManualSupabaseConfig(): void {
  localStorage.removeItem(SUPABASE_CONFIG_KEY)
}

export function loadPreferredMode(): 'cloud' | 'local' {
  try {
    const mode = localStorage.getItem(MODE_KEY)
    return mode === 'local' ? 'local' : 'cloud'
  } catch {
    return 'cloud'
  }
}

export function savePreferredMode(mode: 'cloud' | 'local'): void {
  try {
    localStorage.setItem(MODE_KEY, mode)
  } catch {
    // Ignore storage errors
  }
}

interface CloudCachePayload {
  expenses: Expense[]
  syncedAt: string
}

function getCloudCacheKey(userId: string): string {
  return `spendlog_cloud_cache_v1_${userId}`
}

export function loadCloudCache(userId: string): { expenses: Expense[]; syncedAt: Date | null } | null {
  try {
    const raw = localStorage.getItem(getCloudCacheKey(userId))
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<CloudCachePayload>
    if (!Array.isArray(parsed.expenses)) return null
    const expenses = parsed.expenses.map((item) => ({
      ...item,
      spendingType: item?.spendingType === 'want' ? 'want' : 'need',
    })) as Expense[]
    const syncedDate = parsed.syncedAt ? new Date(parsed.syncedAt) : null
    return {
      expenses,
      syncedAt: syncedDate && !Number.isNaN(syncedDate.getTime()) ? syncedDate : null,
    }
  } catch {
    return null
  }
}

export function saveCloudCache(userId: string, expenses: Expense[], syncedAt: Date): void {
  try {
    const payload: CloudCachePayload = {
      expenses,
      syncedAt: syncedAt.toISOString(),
    }
    localStorage.setItem(getCloudCacheKey(userId), JSON.stringify(payload))
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function clearCloudCache(userId: string): void {
  try {
    localStorage.removeItem(getCloudCacheKey(userId))
  } catch {
    // Ignore storage errors
  }
}

