export type CategoryId =
  | 'food'
  | 'groceries'
  | 'transport'
  | 'bills'
  | 'shopping'
  | 'health'
  | 'entertainment'
  | 'travel'
  | 'other'

export type PaymentMethod = 'upi' | 'card' | 'cash' | 'bank'

export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP'

export type ThemeMode = 'system' | 'light' | 'dark'

export type AppView = 'overview' | 'expenses' | 'settings'

export type SyncStatus = 'synced' | 'syncing' | 'offline' | 'error' | 'local'

export interface Expense {
  id: string
  userId?: string
  amount: number
  category: CategoryId
  note: string
  paymentMethod: PaymentMethod
  date: string // YYYY-MM-DD (local date)
  createdAt: string
  updatedAt: string
}

export interface ExpenseInput {
  amount: number
  category: CategoryId
  note: string
  paymentMethod: PaymentMethod
  date: string
}

export interface AppSettings {
  currency: CurrencyCode
  theme: ThemeMode
}

export interface SupabaseConfig {
  url: string
  anonKey: string
  source: 'env' | 'manual'
}
