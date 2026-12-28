import type { CategoryId, Expense, SpendingType } from '../types'
import { addDays, getTodayISO } from './format'

export function createSampleExpenses(): Expense[] {
  const today = getTodayISO()
  const now = new Date().toISOString()
  const rows: Array<{
    daysAgo: number
    amount: number
    category: CategoryId
    note: string
    spendingType: SpendingType
  }> = [
    { daysAgo: 0, amount: 280, category: 'food', note: 'Pizza & cold coffee', spendingType: 'want' },
    { daysAgo: 0, amount: 145, category: 'transport', note: 'Metro + auto commute', spendingType: 'need' },
    { daysAgo: 1, amount: 1640, category: 'groceries', note: 'Rice, veggies, milk & pantry', spendingType: 'need' },
    { daysAgo: 2, amount: 899, category: 'bills', note: 'Mobile & fiber recharge', spendingType: 'need' },
    { daysAgo: 3, amount: 520, category: 'entertainment', note: 'Evening movie ticket & snacks', spendingType: 'want' },
    { daysAgo: 4, amount: 420, category: 'health', note: 'Pharmacy essentials', spendingType: 'need' },
    { daysAgo: 6, amount: 2150, category: 'shopping', note: 'Running socks & desk lamp', spendingType: 'want' },
    { daysAgo: 9, amount: 780, category: 'food', note: 'Weekend dinner with friends', spendingType: 'want' },
    { daysAgo: 12, amount: 2400, category: 'bills', note: 'Electricity bill', spendingType: 'need' },
    { daysAgo: 32, amount: 1850, category: 'groceries', note: 'Monthly staples', spendingType: 'need' },
    { daysAgo: 35, amount: 2200, category: 'bills', note: 'Electricity & water', spendingType: 'need' },
    { daysAgo: 38, amount: 1320, category: 'food', note: 'Takeout & cafe visits', spendingType: 'want' },
    { daysAgo: 41, amount: 950, category: 'transport', note: 'Fuel refill', spendingType: 'need' },
  ]

  return rows.map((row, index) => ({
    id: `sample-${index}-${Date.now()}`,
    amount: row.amount,
    category: row.category,
    note: row.note,
    spendingType: row.spendingType,
    date: addDays(today, -row.daysAgo),
    createdAt: now,
    updatedAt: now,
  }))
}
