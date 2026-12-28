import type { CategoryId, CurrencyCode, Expense, PaymentMethod } from './types'
import { addDays, getTodayISO } from './lib/format'

export interface CategoryMeta {
  id: CategoryId
  label: string
  shortLabel: string
  color: string
  tintLight: string
  tintDark: string
}

export const CATEGORIES: CategoryMeta[] = [
  {
    id: 'food',
    label: 'Food & Dining',
    shortLabel: 'Food',
    color: '#D97736',
    tintLight: '#FDF1E8',
    tintDark: '#362316',
  },
  {
    id: 'groceries',
    label: 'Groceries',
    shortLabel: 'Groceries',
    color: '#1E8565',
    tintLight: '#E6F5EF',
    tintDark: '#132B23',
  },
  {
    id: 'transport',
    label: 'Transport',
    shortLabel: 'Transport',
    color: '#2F6F9F',
    tintLight: '#E8F2F9',
    tintDark: '#152735',
  },
  {
    id: 'bills',
    label: 'Bills & Utilities',
    shortLabel: 'Bills',
    color: '#5F6CAF',
    tintLight: '#ECEFF9',
    tintDark: '#1E2236',
  },
  {
    id: 'shopping',
    label: 'Shopping',
    shortLabel: 'Shopping',
    color: '#B85478',
    tintLight: '#F9EBF0',
    tintDark: '#331922',
  },
  {
    id: 'health',
    label: 'Health',
    shortLabel: 'Health',
    color: '#2C8E8B',
    tintLight: '#E7F5F4',
    tintDark: '#142C2B',
  },
  {
    id: 'entertainment',
    label: 'Entertainment',
    shortLabel: 'Fun',
    color: '#8D6E3B',
    tintLight: '#F6F0E4',
    tintDark: '#2D2415',
  },
  {
    id: 'travel',
    label: 'Travel',
    shortLabel: 'Travel',
    color: '#3A7D5C',
    tintLight: '#E9F4EE',
    tintDark: '#152B20',
  },
  {
    id: 'other',
    label: 'Other',
    shortLabel: 'Other',
    color: '#6C7370',
    tintLight: '#EFF0EF',
    tintDark: '#232625',
  },
]

export const CATEGORY_MAP: Record<CategoryId, CategoryMeta> = CATEGORIES.reduce(
  (acc, item) => {
    acc[item.id] = item
    return acc
  },
  {} as Record<CategoryId, CategoryMeta>,
)

export interface PaymentMethodMeta {
  id: PaymentMethod
  label: string
}

export const PAYMENT_METHODS: PaymentMethodMeta[] = [
  { id: 'upi', label: 'UPI' },
  { id: 'card', label: 'Card' },
  { id: 'cash', label: 'Cash' },
  { id: 'bank', label: 'Bank' },
]

export const PAYMENT_METHOD_MAP: Record<PaymentMethod, string> = PAYMENT_METHODS.reduce(
  (acc, item) => {
    acc[item.id] = item.label
    return acc
  },
  {} as Record<PaymentMethod, string>,
)

export interface CurrencyMeta {
  code: CurrencyCode
  symbol: string
  locale: string
  label: string
}

export const CURRENCIES: CurrencyMeta[] = [
  { code: 'INR', symbol: '₹', locale: 'en-IN', label: 'INR (₹) — Indian Rupee' },
  { code: 'USD', symbol: '$', locale: 'en-US', label: 'USD ($) — US Dollar' },
  { code: 'EUR', symbol: '€', locale: 'de-DE', label: 'EUR (€) — Euro' },
  { code: 'GBP', symbol: '£', locale: 'en-GB', label: 'GBP (£) — British Pound' },
]

export const CURRENCY_MAP: Record<CurrencyCode, CurrencyMeta> = CURRENCIES.reduce(
  (acc, item) => {
    acc[item.code] = item
    return acc
  },
  {} as Record<CurrencyCode, CurrencyMeta>,
)

export function createSampleExpenses(): Expense[] {
  const today = getTodayISO()
  const now = new Date().toISOString()
  const rows: Array<{
    daysAgo: number
    amount: number
    category: CategoryId
    note: string
    paymentMethod: PaymentMethod
  }> = [
    { daysAgo: 0, amount: 280, category: 'food', note: 'Lunch bowl & filter coffee', paymentMethod: 'upi' },
    { daysAgo: 0, amount: 145, category: 'transport', note: 'Metro + auto commute', paymentMethod: 'upi' },
    { daysAgo: 1, amount: 1640, category: 'groceries', note: 'Weekly veggies, milk & pantry', paymentMethod: 'upi' },
    { daysAgo: 2, amount: 899, category: 'bills', note: 'Mobile & fiber recharge', paymentMethod: 'card' },
    { daysAgo: 3, amount: 520, category: 'entertainment', note: 'Evening movie ticket & snacks', paymentMethod: 'card' },
    { daysAgo: 4, amount: 420, category: 'health', note: 'Pharmacy essentials', paymentMethod: 'cash' },
    { daysAgo: 6, amount: 2150, category: 'shopping', note: 'Running socks & desk lamp', paymentMethod: 'card' },
    { daysAgo: 9, amount: 780, category: 'food', note: 'Weekend dinner with friends', paymentMethod: 'upi' },
    { daysAgo: 12, amount: 2400, category: 'bills', note: 'Electricity bill', paymentMethod: 'bank' },
    { daysAgo: 32, amount: 1850, category: 'groceries', note: 'Monthly staples', paymentMethod: 'upi' },
    { daysAgo: 35, amount: 2200, category: 'bills', note: 'Electricity & water', paymentMethod: 'bank' },
    { daysAgo: 38, amount: 1320, category: 'food', note: 'Takeout & cafe visits', paymentMethod: 'upi' },
    { daysAgo: 41, amount: 950, category: 'transport', note: 'Fuel refill', paymentMethod: 'card' },
  ]

  return rows.map((row, index) => ({
    id: `sample-${index}-${Date.now()}`,
    amount: row.amount,
    category: row.category,
    note: row.note,
    paymentMethod: row.paymentMethod,
    date: addDays(today, -row.daysAgo),
    createdAt: now,
    updatedAt: now,
  }))
}
