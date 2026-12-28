import { useState } from 'react'
import { DatePicker } from '@cladd-ui/react/calendar'
import { fetchBudsReportPayload } from '../../lib/api/budsReport'
import { budsPeriodLabel, budsReportRange } from '../../lib/budsReportEntries'
import { formatAppError } from '../../lib/errors'
import { isCalendarDateKey, formatDeviceCalendarDateKey } from '../../lib/timeZone/calendar'
import { cn } from '../../lib/cn'
import type { BudsReportPeriod } from '../../types/budsReport'
import { AlertMessage, MaterialIcon } from '../ui'
import { useBranding } from '../../contexts/BrandingContext'

const PERIODS: Array<{ id: BudsReportPeriod; label: string; dateLabel: string }> = [
  { id: 'daily', label: 'Day', dateLabel: 'Day' },
  { id: 'weekly', label: 'Week', dateLabel: 'Any day in the week' },
  { id: 'monthly', label: 'Month', dateLabel: 'Any day in the month' },
]

function parseCalendarDate(value: string) {
  if (!isCalendarDateKey(value)) return undefined
  const [year, month, day] = value.split('-').map(Number)
  const parsed = new Date(year, month - 1, day)
  return parsed.getFullYear() === year && parsed.getMonth() === month - 1 && parsed.getDate() === day ? parsed : undefined
}

function formatCalendarDate(value: Date) {
  return [value.getFullYear(), String(value.getMonth() + 1).padStart(2, '0'), String(value.getDate()).padStart(2, '0')].join('-')
}

interface BudsReportExportCardProps {
  childId: string
}

export function BudsReportExportCard({ childId }: BudsReportExportCardProps) {
  const { branding } = useBranding()
  const [period, setPeriod] = useState<BudsReportPeriod>('weekly')
  const [date, setDate] = useState(() => formatDeviceCalendarDateKey())
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedName, setSavedName] = useState<string | null>(null)

  const validDate = isCalendarDateKey(date)
  const selectedDate = parseCalendarDate(date)
  const selected = PERIODS.find((item) => item.id === period) ?? PERIODS[1]
  const rangeLabel = validDate ? budsPeriodLabel(period, budsReportRange(period, date)) : 'Choose a date'

  async function exportPdf() {
    if (!validDate) return
    setExporting(true)
    setError(null)
    setSavedName(null)
    try {
      const payload = await fetchBudsReportPayload({ childId, period, anchorDate: date })
      const { downloadBudsPdf } = await import('../../services/budsPdfService')
      setSavedName(await downloadBudsPdf(payload, { branding }))
    } catch (err) {
      setError(formatAppError(err))
    } finally {
      setExporting(false)
    }
  }

  return (
    <section
      aria-labelledby="buds-export-title"
      className="flex flex-col gap-4 rounded-2xl border border-slate-100 bg-white p-4 sm:p-5 shadow-sm"
    >
      <div className="flex items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-sky-700">
          <MaterialIcon name="picture_as_pdf" size={20} />
        </span>
        <div className="min-w-0">
          <h2 id="buds-export-title" className="text-lg font-bold text-slate-900">
            Export check-in report
          </h2>
          <p className="text-sm text-slate-500">PDF of this {branding.studentTermSingular}'s daily check-ins</p>
        </div>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
        <div role="radiogroup" aria-label="Report period" className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 lg:w-64">
          {PERIODS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="radio"
              aria-checked={period === item.id}
              onClick={() => setPeriod(item.id)}
              className={cn(
                'h-9 rounded-lg text-sm font-semibold',
                period === item.id ? 'bg-white text-sky-700 shadow-sm' : 'text-slate-600 hover:text-slate-900',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-1 flex-col gap-1 sm:flex-row sm:items-end sm:gap-3">
          <div className="flex flex-1 flex-col gap-1">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{selected.dateLabel}</span>
            <DatePicker
              mode="single"
              value={selectedDate}
              onChange={(value) => setDate(value ? formatCalendarDate(value) : '')}
              format={formatCalendarDate}
              placeholder="Choose a date"
              size="lg"
              className={cn('min-h-11 w-full', !validDate && 'border-red-400')}
              calendarProps={{ showToday: true }}
            />
          </div>
          <button
            type="button"
            disabled={!validDate || exporting}
            onClick={() => void exportPdf()}
            className="mt-2 inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-primary px-5 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-50 sm:mt-0"
          >
            <MaterialIcon name="download" size={18} />
            {exporting ? 'Preparing PDF…' : 'Download PDF'}
          </button>
        </div>
      </div>

      <p className="text-sm text-slate-600">
        <span className="font-semibold text-slate-900">Covers: </span>
        {period === 'weekly' ? 'Monday - Friday, ' : ''}
        {rangeLabel}
      </p>

      {error ? (
        <AlertMessage>{error}</AlertMessage>
      ) : null}
      {savedName ? <p className="text-sm text-sky-700">Saved {savedName}</p> : null}
    </section>
  )
}
