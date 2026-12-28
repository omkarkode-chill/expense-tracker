import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { SupabaseConfig } from '../types'
import { loadManualSupabaseConfig } from './storage'

export function getActiveSupabaseConfig(): SupabaseConfig | null {
  const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim()
  const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim()

  if (envUrl && envKey) {
    return {
      url: envUrl.replace(/\/+$/, ''),
      anonKey: envKey,
      source: 'env',
    }
  }

  return loadManualSupabaseConfig()
}

let cachedKey = ''
let cachedClient: SupabaseClient | null = null

export function getSupabaseClient(config: SupabaseConfig | null): SupabaseClient | null {
  if (!config) {
    cachedClient = null
    cachedKey = ''
    return null
  }

  const nextKey = `${config.url}|${config.anonKey}`
  if (cachedClient && cachedKey === nextKey) {
    return cachedClient
  }

  cachedClient = createClient(config.url, config.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  })
  cachedKey = nextKey
  return cachedClient
}
