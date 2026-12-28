import type { CategoryId, Expense, PaymentMethod } from '../types'
import { addDays, getTodayISO } from './format'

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
