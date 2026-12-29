import {
  Cloud,
  Download,
  LogOut,
  RefreshCw,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { CURRENCIES } from '../constants'
import {
  expensesToCSV,
  parseImportedExpensesDetailed,
  triggerDownload,
  type ImportedExpenseRow,
} from '../lib/format'
import type {
  AppSettings,
  CurrencyCode,
  Expense,
  SupabaseConfig,
  SyncStatus,
  ThemeMode,
} from '../types'

interface SettingsViewProps {
  settings: AppSettings
  expenses: Expense[]
  mode: 'cloud' | 'local'
  userEmail: string | null
  config: SupabaseConfig | null
  syncStatus: SyncStatus
  lastSyncedAt: Date | null
  onUpdateSettings: (next: AppSettings) => void
  onRefreshSync: () => Promise<void>
  onImportExpenses: (rows: ImportedExpenseRow[]) => Promise<{ added: number; duplicatesSkipped: number }>
  onSignOut: () => Promise<void>
  onEnterCloudMode: () => void
  onDisconnectConfig: () => Promise<void>
  onLoadSampleData: () => void
  onClearLocalData: () => void
  onNotify: (message: string) => void
}

export function SettingsView({
  settings,
  expenses,
  mode,
  userEmail,
  config,
  syncStatus,
  lastSyncedAt,
  onUpdateSettings,
  onRefreshSync,
  onImportExpenses,
  onSignOut,
  onEnterCloudMode,
  onDisconnectConfig,
  onLoadSampleData,
  onClearLocalData,
  onNotify,
}: SettingsViewProps) {
  const fileRef = useRef<HTMLInputElement | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!confirmClear) return
    const timer = window.setTimeout(() => setConfirmClear(false), 4000)
    return () => window.clearTimeout(timer)
  }, [confirmClear])

  function handleExportCSV() {
    if (expenses.length === 0) {
      onNotify('No expenses to export yet.')
      return
    }
    const stamp = new Date().toISOString().slice(0, 10)
    triggerDownload(expensesToCSV(expenses), `spendlog-${stamp}.csv`, 'text/csv;charset=utf-8')
    onNotify(`Exported ${expenses.length} expenses to CSV.`)
  }

  function handleExportJSON() {
    if (expenses.length === 0) {
      onNotify('No expenses to export yet.')
      return
    }
    const stamp = new Date().toISOString().slice(0, 10)
    const payload = JSON.stringify({ exportedAt: new Date().toISOString(), expenses }, null, 2)
    triggerDownload(payload, `spendlog-backup-${stamp}.json`, 'application/json')
    onNotify(`Exported ${expenses.length} expenses to JSON.`)
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setBusy(true)
    try {
      const text = await file.text()
      const { rows, skippedCount, adjustedDateCount } = parseImportedExpensesDetailed(text, file.name)
      if (rows.length === 0) {
        onNotify(
          skippedCount > 0
            ? `No valid rows found (${skippedCount} invalid skipped).`
            : 'No valid expense rows found in that file.',
        )
        return
      }
      const { added, duplicatesSkipped } = await onImportExpenses(rows)
      const notes: string[] = []
      if (duplicatesSkipped > 0) notes.push(`${duplicatesSkipped} duplicate${duplicatesSkipped === 1 ? '' : 's'} skipped`)
      if (skippedCount > 0) notes.push(`${skippedCount} invalid skipped`)
      if (adjustedDateCount > 0) notes.push(`${adjustedDateCount} date${adjustedDateCount === 1 ? '' : 's'} set to today`)

      if (added === 0 && duplicatesSkipped > 0) {
        onNotify(`All ${duplicatesSkipped} row${duplicatesSkipped === 1 ? '' : 's'} already imported.`)
      } else {
        const suffix = notes.length > 0 ? ` (${notes.join(', ')})` : ''
        onNotify(`Imported ${added} expense${added === 1 ? '' : 's'}${suffix}.`)
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not import file.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <div className="page-header" style={{ marginBottom: 14 }}>
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">Preferences, cloud sync, and data backups.</p>
        </div>
      </div>

      <div className="settings-stack">
        {/* Account & Sync */}
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Cloud sync & account</h2>
            <span className={`sync-pill ${syncStatus}`}>
              <span className="sync-dot" />
              {mode === 'local'
                ? 'Local only'
                : syncStatus === 'synced'
                  ? 'Synced'
                  : syncStatus === 'syncing'
                    ? 'Syncing…'
                    : syncStatus === 'offline'
                      ? 'Offline'
                      : 'Sync issue'}
            </span>
          </div>

          {mode === 'cloud' && userEmail ? (
            <>
              <div className="setting-row">
                <div>
                  <div className="setting-label">{userEmail}</div>
                  <div className="setting-desc">
                    {lastSyncedAt
                      ? `Last synced at ${lastSyncedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                      : 'Protected by Supabase Row Level Security'}
                  </div>
                </div>
                <div className="settings-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => void onRefreshSync()}
                    disabled={syncStatus === 'syncing'}
                  >
                    <RefreshCw size={14} />
                    Sync now
                  </button>
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => void onSignOut()}>
                    <LogOut size={14} />
                    Sign out
                  </button>
                </div>
              </div>
              {config?.source === 'manual' && (
                <div className="setting-row">
                  <div>
                    <div className="setting-label">Connected project</div>
                    <div className="setting-desc">{config.url}</div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => void onDisconnectConfig()}
                  >
                    Disconnect
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="setting-row">
              <div>
                <div className="setting-label">Running in local browser mode</div>
                <div className="setting-desc">
                  Data is saved only in this browser. Connect Supabase to sync across your phone and laptop.
                </div>
              </div>
              <button type="button" className="btn btn-primary btn-sm" onClick={onEnterCloudMode}>
                <Cloud size={15} />
                Connect cloud sync
              </button>
            </div>
          )}
        </section>

        {/* Preferences */}
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Preferences</h2>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-label">Currency</div>
              <div className="setting-desc">Used across totals, charts, and inputs.</div>
            </div>
            <select
              aria-label="Currency"
              className="select select-compact"
              style={{ minWidth: 210 }}
              value={settings.currency}
              onChange={(e) =>
                onUpdateSettings({ ...settings, currency: e.target.value as CurrencyCode })
              }
            >
              {CURRENCIES.map((cur) => (
                <option key={cur.code} value={cur.code}>
                  {cur.label}
                </option>
              ))}
            </select>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-label">Appearance</div>
              <div className="setting-desc">Match your device or lock a theme.</div>
            </div>
            <div className="scope-toggle" role="group" aria-label="Theme">
              {(['system', 'light', 'dark'] as ThemeMode[]).map((theme) => (
                <button
                  key={theme}
                  type="button"
                  className={settings.theme === theme ? 'active' : ''}
                  onClick={() => onUpdateSettings({ ...settings, theme })}
                >
                  {theme.charAt(0).toUpperCase() + theme.slice(1)}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Backup & Data */}
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Data & backups</h2>
            <span className="card-meta tabular">{expenses.length} entries</span>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-label">Export your records</div>
              <div className="setting-desc">Download a spreadsheet-safe CSV or full JSON backup anytime.</div>
            </div>
            <div className="settings-actions">
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportCSV}>
                <Download size={14} />
                Export CSV
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportJSON}>
                <Download size={14} />
                Export JSON
              </button>
            </div>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-label">Import from CSV or JSON</div>
              <div className="setting-desc">Restore a backup or bring in past expenses.</div>
            </div>
            <div>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,.json,text/csv,application/json"
                style={{ display: 'none' }}
                onChange={(e) => void handleFileChange(e)}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => fileRef.current?.click()}
                disabled={busy}
              >
                <Upload size={14} />
                {busy ? 'Importing…' : 'Import file'}
              </button>
            </div>
          </div>

          {mode === 'local' && (
            <div className="setting-row">
              <div>
                <div className="setting-label">Local mode helpers</div>
                <div className="setting-desc">Load sample expenses to preview charts, or wipe this browser.</div>
              </div>
              <div className="settings-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    onLoadSampleData()
                    onNotify('Loaded sample expenses.')
                  }}
                >
                  <Sparkles size={14} />
                  Load sample
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => {
                    if (!confirmClear) {
                      setConfirmClear(true)
                      return
                    }
                    onClearLocalData()
                    setConfirmClear(false)
                    onNotify('Cleared local expenses.')
                  }}
                >
                  <Trash2 size={14} />
                  {confirmClear ? 'Confirm wipe' : 'Clear local'}
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Android Install Tip */}
        <section className="card">
          <div className="card-header" style={{ marginBottom: 10 }}>
            <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Smartphone size={17} />
              Install on Android 16
            </h2>
          </div>
          <div className="setup-note">
            Open this site in Chrome on your phone, tap the <strong>⋮ menu</strong>, and choose{' '}
            <strong>Add to Home screen</strong> → <strong>Install</strong>. It opens full-screen like a native app and automatically updates whenever new features are pushed to GitHub.
          </div>
        </section>
      </div>
    </div>
  )
}
