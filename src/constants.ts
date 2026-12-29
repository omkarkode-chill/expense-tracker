import type { CategoryId, CurrencyCode, SpendingType } from './types'

export const MAX_EXPENSE_AMOUNT = 9_999_999_999.99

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

export interface SpendingTypeMeta {
  id: SpendingType
  label: string
  shortLabel: string
  hint: string
  shortHint: string
  color: string
  colorDark: string
  tintLight: string
  tintDark: string
}

export const SPENDING_TYPES: SpendingTypeMeta[] = [
  {
    id: 'need',
    label: 'Needs',
    shortLabel: 'Need',
    hint: 'Essentials like rice, bills',
    shortHint: 'Essentials',
    color: '#157A55',
    colorDark: '#39B985',
    tintLight: '#E6F5EF',
    tintDark: 'rgba(57, 185, 133, 0.16)',
  },
  {
    id: 'want',
    label: 'Wants',
    shortLabel: 'Want',
    hint: 'Extras like pizza, movies',
    shortHint: 'Extras',
    color: '#D97736',
    colorDark: '#E89154',
    tintLight: '#FDF1E8',
    tintDark: 'rgba(232, 145, 84, 0.16)',
  },
]

export const SPENDING_TYPE_MAP: Record<SpendingType, SpendingTypeMeta> = SPENDING_TYPES.reduce(
  (acc, item) => {
    acc[item.id] = item
    return acc
  },
  {} as Record<SpendingType, SpendingTypeMeta>,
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
