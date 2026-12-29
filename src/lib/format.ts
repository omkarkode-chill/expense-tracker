import { CATEGORY_MAP, CURRENCY_MAP, MAX_EXPENSE_AMOUNT } from '../constants'
import type { CategoryId, CurrencyCode, Expense, ExpenseInput, SpendingType } from '../types'

const VALID_CATEGORIES = new Set<string>(Object.keys(CATEGORY_MAP))

export function formatCurrency(amount: number, currency: CurrencyCode, compact = false): string {
  const meta = CURRENCY_MAP[currency] || CURRENCY_MAP.INR
  const hasDecimals = !compact && Math.abs(amount % 1) > 0.001

  return new Intl.NumberFormat(meta.locale, {
    style: 'currency',
    currency: meta.code,
    notation: compact ? 'compact' : 'standard',
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: compact ? 1 : 2,
  }).format(amount)
}

export function getTodayISO(): string {
  const d = new Date()
  return toLocalISODate(d)
}

export function toLocalISODate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function getMonthKey(isoDate: string): string {
  return isoDate.slice(0, 7)
}

export function getCurrentMonthKey(): string {
  return getMonthKey(getTodayISO())
}

export function getYearKey(isoDateOrMonth: string): string {
  return isoDateOrMonth.slice(0, 4)
}

export function getCurrentYearKey(): string {
  return getYearKey(getTodayISO())
}

export function shiftYearInMonthKey(monthKey: string, delta: number, maxMonthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number)
  const shifted = `${y + delta}-${String(m).padStart(2, '0')}`
  return shifted > maxMonthKey ? maxMonthKey : shifted
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export function formatMonthLabel(monthKey: string, style: 'long' | 'short' = 'long'): string {
  const [y, m] = monthKey.split('-').map(Number)
  const d = new Date(y, m - 1, 1)
  return d.toLocaleDateString('en-US', {
    month: style,
    year: style === 'long' ? 'numeric' : undefined,
  })
}

export function getDaysInMonth(monthKey: string): number {
  const [y, m] = monthKey.split('-').map(Number)
  return new Date(y, m, 0).getDate()
}

export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  const next = new Date(y, m - 1, d + days)
  return toLocalISODate(next)
}

export function formatDateHeading(isoDate: string, todayISO?: string): string {
  const today = todayISO ?? getTodayISO()
  if (isoDate === today) return 'Today'
  if (isoDate === addDays(today, -1)) return 'Yesterday'

  const [y, m, d] = isoDate.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  const currentYear = Number(today.slice(0, 4))

  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: y !== currentYear ? 'numeric' : undefined,
  })
}

export function formatShortDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  return date.toLocaleDateString('en-US', { day: 'numeric', month: 'short' })
}

function escapeCSVField(value: string | number): string {
  const raw = String(value)
  // Protect spreadsheets from formula injection
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`
  }
  return safe
}

export function expensesToCSV(expenses: Expense[]): string {
  const header = ['date', 'amount', 'category', 'spending_type', 'note'].join(',')
  const lines = expenses
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
    .map((e) =>
      [
        escapeCSVField(e.date),
        escapeCSVField(e.amount.toFixed(2)),
        escapeCSVField(e.category),
        escapeCSVField(e.spendingType),
        escapeCSVField(e.note),
      ].join(','),
    )
  return [header, ...lines].join('\n')
}

export function triggerDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  URL.revokeObjectURL(url)
}

function parseCSVRows(rawText: string): string[][] {
  // Strip UTF-8 BOM often added by Excel
  const text = rawText.replace(/^\uFEFF/, '')
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"'
        i++
      } else if (ch === '"') {
        inQuotes = false
      } else {
        field += ch
      }
      continue
    }

    if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') {
        i++
      }
      row.push(field)
      field = ''
      if (row.some((cell) => cell.trim().length > 0)) {
        rows.push(row)
      }
      row = []
    } else {
      field += ch
    }
  }

  if (inQuotes) {
    throw new Error('Malformed CSV: unclosed quoted field.')
  }

  row.push(field)
  if (row.some((cell) => cell.trim().length > 0)) {
    rows.push(row)
  }
  return rows
}

function parseAmountValue(raw: unknown): number {
  if (typeof raw === 'number') return raw
  if (typeof raw !== 'string') return NaN
  const cleaned = raw.trim().replace(/[₹$€£,\s]/g, '')
  if (!cleaned) return NaN
  return Number(cleaned)
}

export function isValidCalendarDate(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d
}

function normalizeCategory(raw: string): CategoryId {
  const cleaned = raw.trim().toLowerCase()
  if (VALID_CATEGORIES.has(cleaned)) return cleaned as CategoryId
  for (const meta of Object.values(CATEGORY_MAP)) {
    if (meta.label.toLowerCase() === cleaned || meta.shortLabel.toLowerCase() === cleaned) {
      return meta.id
    }
  }
  return 'other'
}

function normalizeSpendingType(raw: string): SpendingType {
  const cleaned = raw.trim().toLowerCase()
  if (
    cleaned === 'want' ||
    cleaned === 'wants' ||
    cleaned.includes('discretion') ||
    cleaned.includes('optional') ||
    cleaned.includes('extra')
  ) {
    return 'want'
  }
  return 'need'
}

function sanitizeNote(raw: string): string {
  const trimmed = raw.trim()
  return trimmed.startsWith("'") && /^'[=+\-@\t\r]/.test(trimmed) ? trimmed.slice(1) : trimmed
}

export interface ImportedExpenseRow extends ExpenseInput {
  sourceId?: string
}

export interface ImportParseResult {
  rows: ImportedExpenseRow[]
  skippedCount: number
  adjustedDateCount: number
}

export function parseImportedExpensesDetailed(rawText: string, filename: string): ImportParseResult {
  const trimmed = rawText.replace(/^\uFEFF/, '').trim()
  if (!trimmed) {
    return { rows: [], skippedCount: 0, adjustedDateCount: 0 }
  }

  let skippedCount = 0
  let adjustedDateCount = 0

  if (filename.toLowerCase().endsWith('.json') || trimmed.startsWith('[') || trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed) as unknown
    let list: unknown[]
    if (Array.isArray(parsed)) {
      list = parsed
    } else if (
      typeof parsed === 'object' &&
      parsed !== null &&
      Array.isArray((parsed as { expenses?: unknown }).expenses)
    ) {
      list = (parsed as { expenses: unknown[] }).expenses
    } else {
      throw new Error('JSON file must be an array or an object with an "expenses" array.')
    }

    const rows: ImportedExpenseRow[] = []
    for (const item of list) {
      if (!item || typeof item !== 'object') {
        skippedCount++
        continue
      }
      const row = item as Record<string, unknown>
      const amount = parseAmountValue(row.amount)
      const roundedAmount = Math.round(amount * 100) / 100
      if (!Number.isFinite(amount) || roundedAmount <= 0 || roundedAmount > MAX_EXPENSE_AMOUNT) {
        skippedCount++
        continue
      }

      const rawDate = typeof row.date === 'string'
        ? row.date.trim()
        : typeof row.expense_date === 'string'
          ? row.expense_date.trim()
          : ''
      let dateStr: string
      if (isValidCalendarDate(rawDate)) {
        dateStr = rawDate
      } else {
        dateStr = getTodayISO()
        adjustedDateCount++
      }

      const sourceId = typeof row.id === 'string' && row.id.trim() ? row.id.trim() : undefined

      rows.push({
        sourceId,
        amount: roundedAmount,
        category: normalizeCategory(String(row.category ?? 'other')),
        spendingType: normalizeSpendingType(
          String(row.spendingType ?? row.spending_type ?? row.type ?? row.need_want ?? 'need'),
        ),
        note: sanitizeNote(String(row.note ?? '')).slice(0, 140),
        date: dateStr,
      })
    }
    return { rows, skippedCount, adjustedDateCount }
  }

  // RFC 4180 CSV parsing (supports quoted multi-line notes & UTF-8 BOM)
  const parsedRows = parseCSVRows(trimmed)
  if (parsedRows.length < 2) {
    return { rows: [], skippedCount: 0, adjustedDateCount: 0 }
  }
  const headers = parsedRows[0].map((h) => h.trim().toLowerCase())

  const idxDate = headers.findIndex((h) => h === 'date' || h === 'expense_date')
  const idxAmount = headers.findIndex((h) => h === 'amount')
  const idxCategory = headers.findIndex((h) => h === 'category')
  const idxSpendingType = headers.findIndex(
    (h) => h === 'spending_type' || h === 'spendingtype' || h === 'type' || h === 'need_want',
  )
  const idxNote = headers.findIndex((h) => h === 'note' || h === 'description')

  if (idxAmount === -1) {
    throw new Error('CSV must include an "amount" column.')
  }

  const rows: ImportedExpenseRow[] = []
  for (let i = 1; i < parsedRows.length; i++) {
    const cols = parsedRows[i]
    const amount = parseAmountValue(cols[idxAmount] ?? '')
    const roundedAmount = Math.round(amount * 100) / 100
    if (!Number.isFinite(amount) || roundedAmount <= 0 || roundedAmount > MAX_EXPENSE_AMOUNT) {
      skippedCount++
      continue
    }

    const rawDate = idxDate >= 0 ? (cols[idxDate] ?? '').trim() : ''
    let date: string
    if (isValidCalendarDate(rawDate)) {
      date = rawDate
    } else {
      date = getTodayISO()
      adjustedDateCount++
    }

    rows.push({
      amount: roundedAmount,
      category: normalizeCategory(idxCategory >= 0 ? (cols[idxCategory] ?? 'other') : 'other'),
      spendingType: normalizeSpendingType(idxSpendingType >= 0 ? (cols[idxSpendingType] ?? 'need') : 'need'),
      note: sanitizeNote(idxNote >= 0 ? (cols[idxNote] ?? '') : '').slice(0, 140),
      date,
    })
  }
  return { rows, skippedCount, adjustedDateCount }
}

export function parseImportedExpenses(rawText: string, filename: string): ExpenseInput[] {
  return parseImportedExpensesDetailed(rawText, filename).rows
}
