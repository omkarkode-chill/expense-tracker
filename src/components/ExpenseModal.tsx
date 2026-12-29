import { ShieldCheck, Sparkles, Trash2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { CATEGORIES, CURRENCY_MAP, MAX_EXPENSE_AMOUNT, SPENDING_TYPES } from '../constants'
import { getTodayISO, isValidCalendarDate } from '../lib/format'
import type { CategoryId, CurrencyCode, Expense, ExpenseInput, SpendingType } from '../types'
import { CategoryIcon } from './CategoryIcon'

interface ExpenseModalProps {
  open: boolean
  currency: CurrencyCode
  editing: Expense | null
  defaultDate?: string
  onClose: () => void
  onSave: (input: ExpenseInput, editingId?: string) => Promise<void>
  onDelete: (id: string) => Promise<void>
}

export function ExpenseModal({ open, currency, editing, defaultDate, onClose, onSave, onDelete }: ExpenseModalProps) {
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, saving, onClose])

  if (!open) return null

  return (
    <ExpenseModalContent
      key={editing?.id ?? `new-expense-${defaultDate ?? 'today'}`}
      currency={currency}
      editing={editing}
      defaultDate={defaultDate}
      saving={saving}
      setSaving={setSaving}
      onClose={onClose}
      onSave={onSave}
      onDelete={onDelete}
    />
  )
}

function ExpenseModalContent({
  currency,
  editing,
  defaultDate,
  saving,
  setSaving,
  onClose,
  onSave,
  onDelete,
}: Omit<ExpenseModalProps, 'open'> & { saving: boolean; setSaving: (value: boolean) => void }) {
  const [amount, setAmount] = useState(editing ? String(editing.amount) : '')
  const [category, setCategory] = useState<CategoryId>(editing?.category ?? 'food')
  const [spendingType, setSpendingType] = useState<SpendingType>(editing?.spendingType ?? 'need')
  const [date, setDate] = useState(editing?.date ?? defaultDate ?? getTodayISO())
  const [note, setNote] = useState(editing?.note ?? '')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!confirmDelete) return
    const timer = window.setTimeout(() => setConfirmDelete(false), 4000)
    return () => window.clearTimeout(timer)
  }, [confirmDelete])

  const symbol = CURRENCY_MAP[currency]?.symbol ?? '₹'

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    const parsed = Number(amount)
    const rounded = Math.round(parsed * 100) / 100
    if (!Number.isFinite(parsed) || rounded <= 0) {
      setError('Enter a valid amount of at least 0.01.')
      return
    }
    if (rounded > MAX_EXPENSE_AMOUNT) {
      setError('Amount is too large (max 9,999,999,999.99).')
      return
    }
    if (!isValidCalendarDate(date)) {
      setError('Pick a valid expense date.')
      return
    }

    setSaving(true)
    try {
      await onSave(
        {
          amount: Math.round(parsed * 100) / 100,
          category,
          spendingType,
          date,
          note: note.trim(),
        },
        editing?.id,
      )
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save expense.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!editing) return
    if (!confirmDelete) {
      setConfirmDelete(true)
      return
    }
    setSaving(true)
    setError(null)
    try {
      await onDelete(editing.id)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete expense.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="expense-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose()
      }}
    >
      <div className="modal-sheet">
        <div className="modal-header">
          <h2 id="expense-modal-title" className="modal-title">
            {editing ? 'Edit expense' : 'Add expense'}
          </h2>
          <button type="button" className="icon-btn" onClick={onClose} disabled={saving} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="amount-input-wrap">
            <span className="amount-symbol">{symbol}</span>
            <input
              id="expense-amount"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              max={MAX_EXPENSE_AMOUNT}
              placeholder="0"
              className="amount-input tabular"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              onWheel={(e) => e.currentTarget.blur()}
              autoFocus
              required
            />
          </div>

          <div className="form-field">
            <span className="form-label">Category</span>
            <div className="category-grid">
              {CATEGORIES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  id={`cat-${item.id}`}
                  className={`category-choice ${category === item.id ? 'active' : ''}`}
                  onClick={() => setCategory(item.id)}
                >
                  <CategoryIcon category={item.id} size={18} />
                  <span>{item.shortLabel}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="form-field">
            <span className="form-label">Need or Want</span>
            <div className="spending-type-grid" role="radiogroup" aria-label="Need or Want">
              {SPENDING_TYPES.map((st) => {
                const isActive = spendingType === st.id
                const Icon = st.id === 'need' ? ShieldCheck : Sparkles
                return (
                  <button
                    key={st.id}
                    type="button"
                    id={`type-${st.id}`}
                    role="radio"
                    aria-checked={isActive}
                    className={`spending-type-choice ${st.id} ${isActive ? 'active' : ''}`}
                    onClick={() => setSpendingType(st.id)}
                  >
                    <Icon size={17} className="spending-type-icon" />
                    <span className="spending-type-text">
                      <span className="spending-type-title">{st.shortLabel}</span>
                      <span className="spending-type-hint">{st.hint}</span>
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="form-row-2">
            <div className="form-field">
              <label htmlFor="expense-date" className="form-label">
                Date
              </label>
              <input
                id="expense-date"
                type="date"
                className="input tabular"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </div>

            <div className="form-field">
              <label htmlFor="expense-note" className="form-label">
                Note
              </label>
              <input
                id="expense-note"
                type="text"
                maxLength={140}
                placeholder="Rice, pizza, rent..."
                className="input"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
          </div>

          {error && <p className="form-error">{error}</p>}

          <div className="modal-footer">
            {editing && (
              <button
                type="button"
                id="delete-expense-btn"
                className="btn btn-danger btn-sm"
                onClick={handleDelete}
                disabled={saving}
              >
                <Trash2 size={15} />
                {confirmDelete ? 'Confirm delete' : 'Delete'}
              </button>
            )}
            <div className="modal-footer-right">
              <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
                Cancel
              </button>
              <button type="submit" id="save-expense-btn" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving…' : editing ? 'Save changes' : 'Add expense'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
