import { sessionQuestionLabel } from '../lib/sessionTerminology'
import type { jsPDF } from 'jspdf'
import type { CellDef, CellHook, CellHookData, RowInput, Styles, UserOptions } from 'jspdf-autotable'
import type { BudsDailyEntry, BudsReportPayload, BudsReportSignature } from '../types/budsReport'
import type { AnswerSnapshot, FormSubmissionReview } from '../types/questionnaire'
import { MIN_SLEEP_HOURS } from '../lib/budsFitness'
import { formatAnswer } from '../lib/formQuestions'
import {
  budsEntryFlags,
  budsEntryFromAnswers,
  budsPeriodLabel,
  budsReportRange,
  buildBudsBankOrderIndex,
  datesInRange,
  dayOfWeekFromDateKey,
  formatBudsDayLabel,
  formatBudsLongDate,
  formatBudsMonthLabel,
  shiftDateKey,
  type BudsFlag,
  type BudsFlagSeverity,
} from '../lib/budsReportEntries'
import { formatDeviceCalendarDateKey } from '../lib/timeZone/calendar'
import { fetchBrandingForCourse } from '../lib/api/branding'
import { defaultBranding, replaceStudentTerminology, type InstructorBranding } from '../types/branding'

type Rgb = [number, number, number]
type AutoTable = (doc: jsPDF, options: UserOptions) => void

const COLORS = {
  text: [15, 23, 42] as Rgb,
  muted: [71, 85, 105] as Rgb,
  faint: [148, 163, 184] as Rgb,
  border: [226, 232, 240] as Rgb,
  header: [241, 245, 249] as Rgb,
  section: [248, 250, 252] as Rgb,
  white: [255, 255, 255] as Rgb,
  primary: [0, 100, 124] as Rgb,
  safetyFill: [254, 242, 242] as Rgb,
  safetyText: [185, 28, 28] as Rgb,
  cautionFill: [255, 251, 235] as Rgb,
  cautionText: [180, 83, 9] as Rgb,
  okFill: [240, 253, 244] as Rgb,
  okText: [21, 128, 61] as Rgb,
}

const TONES: Record<BudsFlagSeverity | 'ok' | 'none', { fill: Rgb; text: Rgb }> = {
  safety: { fill: COLORS.safetyFill, text: COLORS.safetyText },
  caution: { fill: COLORS.cautionFill, text: COLORS.cautionText },
  ok: { fill: COLORS.okFill, text: COLORS.okText },
  none: { fill: COLORS.section, text: COLORS.muted },
}

const BASE_STYLES: Partial<Styles> = {
  font: 'helvetica',
  fontSize: 8,
  textColor: COLORS.text,
  lineColor: COLORS.border,
  lineWidth: 0.6,
  cellPadding: 4,
  valign: 'top',
  overflow: 'linebreak',
}

const HEAD_STYLES: Partial<Styles> = {
  fillColor: COLORS.header,
  textColor: COLORS.text,
  fontStyle: 'bold',
  fontSize: 8,
}

interface PdfContext {
  doc: jsPDF
  autoTable: AutoTable
  margin: number
  pageWidth: number
  pageHeight: number
  branding: PdfBranding
}

interface PdfBranding {
  businessName: string
  studentTermSingular: string
  studentTermPlural: string
  logoDataUrl: string | null
}

async function dataUrlFromImageUrl(url: string | null): Promise<string | null> {
  if (!url) return null
  try {
    const response = await fetch(url)
    if (!response.ok) return null
    const blob = await response.blob()
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader()
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null)
      reader.onerror = () => resolve(null)
      reader.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

async function preparePdfBranding(branding?: InstructorBranding, fallbackName?: string): Promise<PdfBranding> {
  const base = branding ?? defaultBranding('', fallbackName || 'Deep Goal')
  return {
    businessName: base.businessName || fallbackName || 'Deep Goal',
    studentTermSingular: base.studentTermSingular,
    studentTermPlural: base.studentTermPlural,
    logoDataUrl: await dataUrlFromImageUrl(base.logoUrl),
  }
}

function brandedPdfText(value: string, branding: PdfBranding): string {
  return replaceStudentTerminology(value, {
    ...defaultBranding('', branding.businessName),
    businessName: branding.businessName,
    studentTermSingular: branding.studentTermSingular,
    studentTermPlural: branding.studentTermPlural,
  })
}

function capitalizePdfTerm(value: string): string {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : value
}

/** Standard PDF fonts only cover Latin-1; map common typography and drop the rest (e.g. emoji). */
function pdfText(value: string): string {
  return value
    .replace(/[\u2018\u2019\u201B\u2032]/g, "'")
    .replace(/[\u201C\u201D\u2033]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '-')
    .replace(/\r\n?/g, '\n')
    .replace(/[^\n\t\x20-\x7E\u00A0-\u00FF]/g, '')
}

function yesNo(value: boolean | null | undefined): string {
  if (value === true) return 'Yes'
  if (value === false) return 'No'
  return ''
}

function joinLines(...parts: Array<string | null | undefined | false>): string {
  return parts.filter((part): part is string => Boolean(part && part.trim())).join('\n')
}

// ---------------------------------------------------------------------------
// Form rows (shared by the weekly grid and the daily card)
// ---------------------------------------------------------------------------

type CellTone = BudsFlagSeverity | null

interface QuestionRow {
  number: number
  label: string
  value: (entry: BudsDailyEntry) => string
  tone?: (entry: BudsDailyEntry) => CellTone
}

interface QuestionSection {
  title: string
  rows: QuestionRow[]
}

const QUESTION_SECTIONS: QuestionSection[] = [
  {
    title: 'Bowel & Urine Health',
    rows: [
      {
        number: 1,
        label: 'Were all bowel movements since last session normal in consistency and schedule?',
        value: (e) => yesNo(e.bowelNormal),
        tone: (e) => (e.bowelNormal === false ? 'caution' : null),
      },
      {
        number: 2,
        label: 'Was urine output more, normal, or less than usual in the hour after last session?',
        value: (e) => (e.urineOutput ? e.urineOutput[0].toUpperCase() + e.urineOutput.slice(1) : ''),
        tone: (e) => (e.urineOutput === 'more' || e.urineOutput === 'less' ? 'caution' : null),
      },
      {
        number: 3,
        label: 'Has urination frequency/amount been normal since last session?',
        value: (e) => yesNo(e.urinationFrequencyNormal),
        tone: (e) => (e.urinationFrequencyNormal === false ? 'caution' : null),
      },
      {
        number: 4,
        label: 'Explanation for any changes to bowel & urine',
        value: (e) => e.bowelUrineExplanation ?? '',
      },
    ],
  },
  {
    title: 'Diet',
    rows: [
      {
        number: 5,
        label: 'What has your child had to eat or drink in the last two hours? Please note when.',
        value: (e) => joinLines(e.dietTwoHours, e.lastMealTime && `Last meal: ${e.lastMealTime}`),
      },
      {
        number: 6,
        label: 'Please list any new foods given since last session, as well as any reaction.',
        value: (e) => e.dietNewFoods ?? '',
      },
    ],
  },
  {
    title: 'Sleep',
    rows: [
      {
        number: 7,
        label: "Was your child's sleep/nap schedule typical since last session?",
        value: (e) => yesNo(e.sleepScheduleTypical),
        tone: (e) => (e.sleepScheduleTypical === false ? 'caution' : null),
      },
      {
        number: 8,
        label: 'Did your child fall asleep within 10 minutes of last session?',
        value: (e) => yesNo(e.sleepFellAsleepWithin10Min),
      },
      {
        number: 9,
        label: 'Explanation for any changes to sleep',
        value: (e) =>
          joinLines(e.sleepExplanation, typeof e.sleepHours === 'number' && `Hours of sleep: ${e.sleepHours}`),
        tone: (e) => (typeof e.sleepHours === 'number' && e.sleepHours < MIN_SLEEP_HOURS ? 'caution' : null),
      },
    ],
  },
  {
    title: 'Activity',
    rows: [
      {
        number: 10,
        label: "Have there been any changes to your child's activity/energy level or normal routine?",
        // The form asks about changes, so "Yes" means activity was not normal.
        value: (e) => yesNo(e.activityLevelNormal === null ? null : !e.activityLevelNormal),
        tone: (e) => (e.activityLevelNormal === false ? 'caution' : null),
      },
      {
        number: 11,
        label: 'Has your child participated in any activity since last session?',
        value: (e) => yesNo(e.swimmingSinceLastSession),
        tone: (e) => (e.swimmingSinceLastSession === true ? 'caution' : null),
      },
      {
        number: 12,
        label: 'Illnesses, seizures, fever >100.5, vomiting or skin rashes?',
        value: (e) => yesNo(e.illnessOrSymptoms),
        tone: (e) => (e.illnessOrSymptoms === true ? 'safety' : null),
      },
      {
        number: 13,
        label: 'Any injuries or required medical attention?',
        value: (e) => yesNo(e.injuryOrMedicalAttention),
        tone: (e) => (e.injuryOrMedicalAttention === true ? 'safety' : null),
      },
      {
        number: 14,
        label: 'Taken any medication since last session?',
        value: (e) => yesNo(e.medicationTaken),
        tone: (e) => (e.medicationTaken === true ? 'safety' : null),
      },
      {
        number: 15,
        label: 'Explanation for YES answers and list ALL medications',
        value: (e) => e.medicationAndYesExplanation ?? '',
      },
    ],
  },
  {
    title: 'Temperature / Notes',
    rows: [
      {
        number: 16,
        label: "Child's temperature within 1 hour of session and/or 24 hour activity notes",
        value: (e) => joinLines(e.childTemperatureOneHour, e.activityNotes24Hr),
      },
    ],
  },
  {
    title: 'Questions / Concerns',
    rows: [
      {
        number: 17,
        label: 'Do you have any questions or concerns about your child participating in sessions today?',
        value: (e) => joinLines(yesNo(e.questionsOrConcerns), e.questionsExplanation),
        tone: (e) => (e.questionsOrConcerns === true ? 'caution' : null),
      },
      {
        number: 18,
        label: 'Explanation for any missed sessions / session notes',
        value: (e) => e.missedSessionExplanation ?? '',
      },
    ],
  },
]

function answerCell(entry: BudsDailyEntry, row: QuestionRow): CellDef {
  const content = pdfText(row.value(entry))
  const tone = row.tone?.(entry) ?? null
  if (!tone) return { content }
  return {
    content,
    styles: { fillColor: TONES[tone].fill, textColor: TONES[tone].text, fontStyle: 'bold' },
  }
}

const SECTION_BAND = 12

/** Pads every cell in a section's first row so the section title band fits above the question. */
function withSectionBand(cells: CellDef[], padding: { horizontal: number; vertical: number }): CellDef[] {
  return cells.map((cell) => ({
    ...cell,
    styles: {
      ...cell.styles,
      cellPadding: {
        top: SECTION_BAND + padding.vertical,
        bottom: padding.vertical,
        left: padding.horizontal,
        right: padding.horizontal,
      },
    },
  }))
}

/**
 * Draws section titles inside the first row of each section, so a title can never be
 * stranded at the bottom of a page apart from its questions.
 */
function sectionBandHook(doc: jsPDF, titles: Map<number, string>): CellHook {
  return (data) => {
    if (data.section !== 'body' || data.column.index !== data.table.columns.length - 1) return
    const title = titles.get(data.row.index)
    if (!title) return
    const x = data.row.cells[0]?.x ?? data.cell.x
    const width = data.cell.x + data.cell.width - x
    const y = data.cell.y
    doc.setFillColor(...COLORS.section)
    doc.rect(x, y, width, SECTION_BAND, 'F')
    doc.setDrawColor(...COLORS.border)
    doc.setLineWidth(0.6)
    doc.rect(x, y, width, SECTION_BAND, 'S')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(6.5)
    doc.setTextColor(...COLORS.primary)
    doc.text(title.toUpperCase(), x + 4, y + SECTION_BAND - 3.6)
  }
}

// ---------------------------------------------------------------------------
// Page furniture
// ---------------------------------------------------------------------------

function tableEndY(doc: jsPDF): number {
  return (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 0
}

function contentBottom(ctx: PdfContext): number {
  return ctx.pageHeight - ctx.margin - 14
}

function ensureSpace(ctx: PdfContext, y: number, needed: number): number {
  if (y + needed <= contentBottom(ctx)) return y
  ctx.doc.addPage()
  return ctx.margin
}

function tableMargins(ctx: PdfContext): UserOptions['margin'] {
  return { left: ctx.margin, right: ctx.margin, top: ctx.margin, bottom: ctx.margin + 14 }
}

function drawTitle(ctx: PdfContext, subtitle: string, title = 'ISR Daily BUDS Interview'): number {
  const { doc, margin, pageWidth, branding } = ctx
  const text = pdfText(title)
  const maxWidth = pageWidth - margin * 2 - 80
  doc.setFont('helvetica', 'bold')
  let size = 18
  doc.setFontSize(size)
  while (size > 11 && doc.getTextWidth(text) > maxWidth) {
    size -= 1
    doc.setFontSize(size)
  }
  doc.setTextColor(...COLORS.text)
  doc.text(text, margin, margin + 14)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.setTextColor(...COLORS.primary)
  if (branding.logoDataUrl) {
    try {
      const image = doc.getImageProperties(branding.logoDataUrl)
      const size = 18
      const width = Math.min(size, (size * image.width) / image.height)
      doc.addImage(branding.logoDataUrl, image.fileType, pageWidth - margin - width, margin - 4, width, size)
      doc.text(pdfText(branding.businessName), pageWidth - margin - width - 5, margin + 8, { align: 'right' })
    } catch {
      doc.text(pdfText(branding.businessName), pageWidth - margin, margin + 14, { align: 'right' })
    }
  } else {
    doc.text(pdfText(branding.businessName), pageWidth - margin, margin + 14, { align: 'right' })
  }
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.setTextColor(...COLORS.muted)
  doc.text(pdfText(brandedPdfText(subtitle, branding)), margin, margin + 28)
  return margin + 38
}

function drawFields(ctx: PdfContext, startY: number, fields: Array<[string, string]>, perRow: number): number {
  const body: RowInput[] = []
  for (let index = 0; index < fields.length; index += perRow) {
    body.push(
      fields.slice(index, index + perRow).flatMap(([label, value]): CellDef[] => [
        { content: brandedPdfText(label, ctx.branding), styles: { fillColor: COLORS.header, textColor: COLORS.muted, fontStyle: 'bold', fontSize: 7.5 } },
        { content: pdfText(value) },
      ]),
    )
  }
  const columnStyles: UserOptions['columnStyles'] = {}
  for (let column = 0; column < perRow * 2; column += 2) columnStyles[column] = { cellWidth: 78 }
  ctx.autoTable(ctx.doc, {
    startY,
    body,
    theme: 'grid',
    margin: tableMargins(ctx),
    styles: { ...BASE_STYLES, fontSize: 9, minCellHeight: 20, valign: 'middle' },
    columnStyles,
  })
  return tableEndY(ctx.doc) + 14
}

/** `keepWithNext` reserves room for the content that follows so the heading is never stranded. */
function drawHeading(ctx: PdfContext, y: number, text: string, keepWithNext = 40): number {
  const top = ensureSpace(ctx, y, 18 + keepWithNext)
  ctx.doc.setFont('helvetica', 'bold')
  ctx.doc.setFontSize(11)
  ctx.doc.setTextColor(...COLORS.text)
  ctx.doc.text(text, ctx.margin, top + 10)
  return top + 18
}

function drawCallout(ctx: PdfContext, y: number, tone: { fill: Rgb; text: Rgb }, title: string, lines: string[]): number {
  const { doc, margin, pageWidth } = ctx
  const width = pageWidth - margin * 2
  const pad = 10
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  const wrapped = lines.flatMap((line) => doc.splitTextToSize(pdfText(line), width - pad * 2) as string[])
  const height = pad * 2 + 13 + wrapped.length * 11
  const top = ensureSpace(ctx, y, height)

  doc.setFillColor(...tone.fill)
  doc.setDrawColor(...tone.text)
  doc.setLineWidth(0.8)
  doc.roundedRect(margin, top, width, height, 4, 4, 'FD')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.setTextColor(...tone.text)
  doc.text(pdfText(title), margin + pad, top + pad + 9)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(...COLORS.text)
  wrapped.forEach((line, index) => doc.text(line, margin + pad, top + pad + 24 + index * 11))
  return top + height + 10
}

const LEGEND = [
  ['safety', 'Safety flag (illness, injury, medication)'],
  ['caution', 'Change to review before the session'],
] as const

/** Draws the color key below content, or right-aligned at `y` when `alignRight` is set. */
function drawLegend(ctx: PdfContext, y: number, alignRight = false): number {
  const { doc, margin, pageWidth } = ctx
  const top = alignRight ? y : ensureSpace(ctx, y, 16)
  doc.setFontSize(7.5)
  const width = LEGEND.reduce((sum, [, label]) => sum + 13 + doc.getTextWidth(label) + 18, -18)
  let x = alignRight ? pageWidth - margin - width : margin
  for (const [tone, label] of LEGEND) {
    doc.setFillColor(...TONES[tone].fill)
    doc.setDrawColor(...TONES[tone].text)
    doc.setLineWidth(0.6)
    doc.rect(x, top, 9, 9, 'FD')
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(...COLORS.muted)
    doc.text(label, x + 13, top + 7)
    x += 13 + doc.getTextWidth(label) + 18
  }
  return top + 18
}

function drawFooters(ctx: PdfContext, source = 'parent BUDS check-ins') {
  const { doc, margin, pageWidth, pageHeight, branding } = ctx
  const generated = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  const total = doc.getNumberOfPages()
  for (let page = 1; page <= total; page += 1) {
    doc.setPage(page)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(...COLORS.faint)
    doc.text(pdfText(`Generated ${generated} from ${source} in ${branding.businessName}`), margin, pageHeight - margin + 8)
    doc.text(`Page ${page} of ${total}`, pageWidth - margin, pageHeight - margin + 8, { align: 'right' })
  }
}

function formatSignedAt(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

/** Agreement text, signature image, and who signed when. */
function drawSignature(ctx: PdfContext, y: number, signature: BudsReportSignature): number {
  const { doc, margin, pageWidth } = ctx
  let top = drawHeading(ctx, y, 'Parent signature', 130)
  if (signature.legalText?.trim()) {
    top = drawCallout(ctx, top, TONES.none, 'Agreement', [signature.legalText.trim()])
  }

  const width = pageWidth - margin * 2
  const boxHeight = 96
  top = ensureSpace(ctx, top, boxHeight + 22)
  doc.setFillColor(...COLORS.section)
  doc.setDrawColor(...COLORS.border)
  doc.setLineWidth(0.8)
  doc.roundedRect(margin, top, width, boxHeight, 4, 4, 'FD')

  let drewImage = false
  if (signature.imageDataUrl) {
    try {
      const image = doc.getImageProperties(signature.imageDataUrl)
      const scale = Math.min((width - 40) / image.width, (boxHeight - 20) / image.height)
      const w = image.width * scale
      const h = image.height * scale
      doc.addImage(signature.imageDataUrl, image.fileType, margin + (width - w) / 2, top + (boxHeight - h) / 2, w, h)
      drewImage = true
    } catch {
      drewImage = false
    }
  }
  if (!drewImage) {
    doc.setFont('helvetica', 'italic')
    doc.setFontSize(9)
    doc.setTextColor(...COLORS.faint)
    doc.text(
      signature.imageDataUrl ? 'Signature image could not be rendered.' : 'No signature was recorded.',
      margin + width / 2,
      top + boxHeight / 2,
      { align: 'center' },
    )
  }

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(...COLORS.muted)
  doc.text(
    pdfText(`Signed by ${signature.signerName} on ${formatSignedAt(signature.signedAt)}`),
    margin,
    top + boxHeight + 14,
  )
  return top + boxHeight + 22
}

// ---------------------------------------------------------------------------
// Layouts
// ---------------------------------------------------------------------------

function entriesByDate(payload: BudsReportPayload): Map<string, BudsDailyEntry> {
  return new Map(payload.entries.map((entry) => [entry.date.slice(0, 10), entry]))
}

function reportStart(payload: BudsReportPayload): string {
  const raw = payload.startDate ?? payload.entries[0]?.date ?? formatDeviceCalendarDateKey()
  return budsReportRange(payload.period, raw.slice(0, 10)).start
}

function renderWeekly(ctx: PdfContext, payload: BudsReportPayload, fontSize: number) {
  const monday = reportStart(payload)
  const days = datesInRange(monday, shiftDateKey(monday, 4))
  const byDate = entriesByDate(payload)

  const weekend = payload.entries.filter((entry) => entry.date > days[4] && entry.date <= shiftDateKey(monday, 6))
  const weekendNote =
    weekend.length > 0
      ? ` - weekend check-ins not shown: ${weekend.map((entry) => `${entry.dayOfWeek.slice(0, 3)} ${formatBudsDayLabel(entry.date)}`).join(', ')} (export as daily)`
      : ''
  let y = drawTitle(ctx, `Weekly check-in record (Monday - Friday)${weekendNote}`)
  y = drawFields(
    ctx,
    y,
    [
      ['Child name', payload.childName],
      ['Week of', payload.weekOf || `${formatBudsDayLabel(days[0])} - ${formatBudsDayLabel(days[4])}`],
      ['RET Protocols', payload.retProtocols ?? ''],
      ['Instructor', payload.instructorName ?? ''],
    ],
    4,
  )
  drawLegend(ctx, ctx.margin + 21, true)

  const padding = { horizontal: 3.5, vertical: fontSize * 0.37 }
  const sectionTitles = new Map<number, string>()
  const body: RowInput[] = []
  QUESTION_SECTIONS.forEach((section, sectionIndex) => {
    section.rows.forEach((row, rowIndex) => {
      const cells: CellDef[] = [{ content: pdfText(`${row.number}. ${brandedPdfText(row.label, ctx.branding)}`) }]
      for (const day of days) {
        const entry = byDate.get(day)
        if (entry) {
          cells.push(answerCell(entry, row))
        } else {
          const first = sectionIndex === 0 && rowIndex === 0
          cells.push({
            content: first ? 'No check-in' : '',
            styles: { textColor: COLORS.faint, fontStyle: 'italic', fillColor: COLORS.section },
          })
        }
      }
      if (rowIndex === 0) sectionTitles.set(body.length, section.title)
      body.push(rowIndex === 0 ? withSectionBand(cells, padding) : cells)
    })
  })

  const questionWidth = 250
  const dayWidth = (ctx.pageWidth - ctx.margin * 2 - questionWidth) / days.length
  const columnStyles: UserOptions['columnStyles'] = { 0: { cellWidth: questionWidth, textColor: COLORS.muted } }
  days.forEach((_, index) => {
    columnStyles[index + 1] = { cellWidth: dayWidth }
  })

  ctx.autoTable(ctx.doc, {
    startY: y,
    head: [
      [
        { content: 'Question', styles: { halign: 'left' } },
        ...days.map((day) => ({ content: `${dayOfWeekFromDateKey(day)}\n${formatBudsDayLabel(day)}` })),
      ],
    ],
    body,
    theme: 'grid',
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    margin: tableMargins(ctx),
    styles: { ...BASE_STYLES, fontSize, cellPadding: padding },
    headStyles: { ...HEAD_STYLES, halign: 'center', fontSize: fontSize + 0.5 },
    columnStyles,
    didDrawCell: sectionBandHook(ctx.doc, sectionTitles),
  })
}

function renderDaily(ctx: PdfContext, payload: BudsReportPayload) {
  const date = reportStart(payload)
  const entry = entriesByDate(payload).get(date) ?? null

  let y = drawTitle(ctx, 'Daily check-in record')
  const flags = entry ? budsEntryFlags(entry) : []
  const safetyCount = flags.filter((flag) => flag.severity === 'safety').length
  const signed = entry?.signedAt
    ? new Date(entry.signedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
    : 'Not submitted'
  y = drawFields(
    ctx,
    y,
    [
      ['Child name', payload.childName],
      ['Date', formatBudsLongDate(date)],
      ['RET Protocols', payload.retProtocols ?? ''],
      ['Instructor', payload.instructorName ?? ''],
      ['Check-in signed', signed],
      ['Flags', entry ? `${safetyCount} safety, ${flags.length - safetyCount} to review` : '-'],
    ],
    2,
  )

  if (!entry) {
    drawCallout(ctx, y, TONES.none, 'No check-in submitted', [
      'The parent did not submit a BUDS check-in for this date.',
    ])
    return
  }

  const describe = (flag: BudsFlag) => `- ${flag.label}${flag.detail ? `: ${flag.detail}` : ''}`
  const safety = flags.filter((flag) => flag.severity === 'safety')
  const caution = flags.filter((flag) => flag.severity === 'caution')
  if (safety.length > 0) y = drawCallout(ctx, y, TONES.safety, 'Safety flags', safety.map(describe))
  if (caution.length > 0) y = drawCallout(ctx, y, TONES.caution, 'Review before the session', caution.map(describe))
  if (flags.length === 0) {
    y = drawCallout(ctx, y, TONES.ok, 'No safety flags reported', [
      'No illness, injury, medication, or routine changes were reported.',
    ])
  }

  const padding = { horizontal: 5, vertical: 4.5 }
  const sectionTitles = new Map<number, string>()
  const body: RowInput[] = []
  for (const section of QUESTION_SECTIONS) {
    section.rows.forEach((row, rowIndex) => {
      const answer = answerCell(entry, row)
      const cells: CellDef[] = [
        { content: pdfText(`${row.number}. ${brandedPdfText(row.label, ctx.branding)}`), styles: { textColor: COLORS.muted } },
        answer.content
          ? answer
          : { content: 'Not answered', styles: { textColor: COLORS.faint, fontStyle: 'italic' } },
      ]
      if (rowIndex === 0) sectionTitles.set(body.length, section.title)
      body.push(rowIndex === 0 ? withSectionBand(cells, padding) : cells)
    })
  }

  const lastNumber = QUESTION_SECTIONS.flatMap((section) => section.rows).length
  for (const [index, answer] of (entry.otherAnswers ?? []).entries()) {
    const response = formatAnswer(answer.input_type, answer.answer)
    const cells: CellDef[] = [
      { content: pdfText(`${lastNumber + index + 1}. ${sessionQuestionLabel(answer.question_text)}`), styles: { textColor: COLORS.muted } },
      response
        ? { content: pdfText(response) }
        : { content: 'Not answered', styles: { textColor: COLORS.faint, fontStyle: 'italic' } },
    ]
    if (index === 0) sectionTitles.set(body.length, 'Other questions')
    body.push(index === 0 ? withSectionBand(cells, padding) : cells)
  }

  ctx.autoTable(ctx.doc, {
    startY: y + 2,
    head: [[`${capitalizePdfTerm(ctx.branding.studentTermSingular)} question`, 'Response']],
    body,
    theme: 'grid',
    rowPageBreak: 'avoid',
    margin: tableMargins(ctx),
    styles: { ...BASE_STYLES, fontSize: 8.5, cellPadding: padding },
    headStyles: HEAD_STYLES,
    columnStyles: { 0: { cellWidth: (ctx.pageWidth - ctx.margin * 2) * 0.58 } },
    didDrawCell: sectionBandHook(ctx.doc, sectionTitles),
  })
  const afterLegend = drawLegend(ctx, tableEndY(ctx.doc) + 8)
  if (payload.signature) drawSignature(ctx, afterLegend + 6, payload.signature)
}

type StatusMark = { kind: 'ok' } | { kind: 'none' } | { kind: 'flag'; severity: BudsFlagSeverity; text: string }

function domainStatus(entry: BudsDailyEntry | undefined, flags: BudsFlag[], domain: BudsFlag['domain'], answered: boolean): StatusMark {
  if (!entry) return { kind: 'none' }
  const hits = flags.filter((flag) => flag.domain === domain)
  if (hits.length > 0) {
    return {
      kind: 'flag',
      severity: hits.some((flag) => flag.severity === 'safety') ? 'safety' : 'caution',
      text: `! ${hits.map((flag) => flag.short).join(', ')}`,
    }
  }
  return answered ? { kind: 'ok' } : { kind: 'none' }
}

function statusCell(mark: StatusMark): CellDef {
  if (mark.kind === 'flag') {
    const tone = TONES[mark.severity]
    return { content: mark.text, styles: { fillColor: tone.fill, textColor: tone.text, fontStyle: 'bold' } }
  }
  if (mark.kind === 'none') return { content: '-', styles: { textColor: COLORS.faint, halign: 'center' } }
  return { content: '' }
}

function drawCheck(doc: jsPDF, data: CellHookData) {
  const cx = data.cell.x + data.cell.width / 2
  const cy = data.cell.y + data.cell.height / 2
  doc.setDrawColor(...COLORS.okText)
  doc.setLineWidth(1.3)
  doc.line(cx - 4, cy, cx - 1.2, cy + 2.8)
  doc.line(cx - 1.2, cy + 2.8, cx + 4.2, cy - 3)
}

function drawStatBoxes(ctx: PdfContext, y: number, stats: Array<{ value: string; label: string; caption: string; tone?: Rgb }>): number {
  const { doc, margin, pageWidth } = ctx
  const gap = 8
  const width = (pageWidth - margin * 2 - gap * (stats.length - 1)) / stats.length
  const height = 54
  stats.forEach((stat, index) => {
    const x = margin + index * (width + gap)
    doc.setFillColor(...COLORS.section)
    doc.setDrawColor(...COLORS.border)
    doc.setLineWidth(0.6)
    doc.roundedRect(x, y, width, height, 4, 4, 'FD')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(18)
    doc.setTextColor(...(stat.tone ?? COLORS.text))
    doc.text(stat.value, x + 10, y + 23)
    doc.setFontSize(8)
    doc.setTextColor(...COLORS.text)
    doc.text(stat.label, x + 10, y + 36)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    doc.setTextColor(...COLORS.muted)
    doc.text(stat.caption, x + 10, y + 46)
  })
  return y + height + 14
}

function renderMonthly(ctx: PdfContext, payload: BudsReportPayload) {
  const start = reportStart(payload)
  const range = budsReportRange('monthly', start)
  const dates = datesInRange(range.start, range.end)
  const byDate = entriesByDate(payload)
  const attendance = new Map((payload.attendance ?? []).map((row) => [row.date.slice(0, 10), row.mark]))
  const monthEntries = payload.entries.filter((entry) => entry.date >= range.start && entry.date <= range.end)

  let y = drawTitle(ctx, 'Monthly summary')
  y = drawFields(
    ctx,
    y,
    [
      ['Child name', payload.childName],
      ['Month', formatBudsMonthLabel(range.start)],
      ['RET Protocols', payload.retProtocols ?? ''],
      ['Instructor', payload.instructorName ?? ''],
    ],
    2,
  )

  const attended = [...attendance.values()].filter((mark) => mark === 'present').length
  const missed = [...attendance.values()].filter((mark) => mark === 'absent').length
  const hasAttendance = attendance.size > 0
  const flagCount = monthEntries.reduce((sum, entry) => sum + budsEntryFlags(entry).length, 0)
  const safetyCount = monthEntries.reduce(
    (sum, entry) => sum + budsEntryFlags(entry).filter((flag) => flag.severity === 'safety').length,
    0,
  )
  y = drawStatBoxes(ctx, y, [
    { value: String(monthEntries.length), label: 'Check-ins submitted', caption: 'Daily BUDS forms signed' },
    {
      value: hasAttendance ? String(attended) : '-',
      label: 'Sessions completed',
      caption: hasAttendance ? 'Marked present' : 'No attendance marked',
    },
    {
      value: hasAttendance ? String(missed) : '-',
      label: 'Sessions missed',
      caption: hasAttendance ? 'Marked absent' : 'No attendance marked',
      tone: missed > 0 ? COLORS.cautionText : undefined,
    },
    {
      value: String(flagCount),
      label: 'Total flags',
      caption: `${safetyCount} safety, ${flagCount - safetyCount} to review`,
      tone: safetyCount > 0 ? COLORS.safetyText : flagCount > 0 ? COLORS.cautionText : undefined,
    },
  ])

  const checkCells = new Set<string>()
  const body: RowInput[] = dates.map((date, rowIndex) => {
    const entry = byDate.get(date)
    const flags = entry ? budsEntryFlags(entry) : []
    const weekend = ['Saturday', 'Sunday'].includes(dayOfWeekFromDateKey(date))
    const marks: StatusMark[] = [
      entry ? { kind: 'ok' } : { kind: 'none' },
      domainStatus(
        entry,
        flags,
        'bowel_urine',
        Boolean(entry && (entry.bowelNormal !== null || entry.urineOutput !== null || entry.urinationFrequencyNormal !== null)),
      ),
      domainStatus(
        entry,
        flags,
        'diet_sleep',
        Boolean(entry && (entry.dietTwoHours || entry.sleepScheduleTypical !== null || entry.lastMealTime)),
      ),
      domainStatus(
        entry,
        flags,
        'safety',
        Boolean(entry && (entry.illnessOrSymptoms !== null || entry.medicationTaken !== null)),
      ),
    ]
    marks.forEach((mark, index) => {
      if (mark.kind === 'ok') checkCells.add(`${rowIndex}:${index + 2}`)
    })
    const mark = attendance.get(date)
    const session: CellDef =
      mark === 'present'
        ? { content: 'Attended', styles: { textColor: COLORS.okText, fontStyle: 'bold' } }
        : mark === 'absent'
          ? { content: 'Missed', styles: { textColor: COLORS.cautionText, fontStyle: 'bold' } }
          : { content: '' }
    const dayStyles: Partial<Styles> = weekend ? { fillColor: COLORS.section, textColor: COLORS.muted } : {}
    return [
      { content: formatBudsDayLabel(date), styles: dayStyles },
      { content: dayOfWeekFromDateKey(date).slice(0, 3), styles: dayStyles },
      ...marks.map(statusCell),
      session,
    ]
  })

  y = drawHeading(ctx, y, 'Daily status')
  ctx.autoTable(ctx.doc, {
    startY: y,
    head: [['Date', 'Day', 'Check-in', 'Bowel / Urine', 'Diet / Sleep', 'Safety / Meds', 'Session']],
    body,
    theme: 'grid',
    showHead: 'everyPage',
    margin: tableMargins(ctx),
    styles: { ...BASE_STYLES, fontSize: 7.5, cellPadding: 3, valign: 'middle', minCellHeight: 14 },
    headStyles: HEAD_STYLES,
    columnStyles: {
      0: { cellWidth: 70 },
      1: { cellWidth: 34 },
      2: { cellWidth: 48, halign: 'center' },
      5: { cellWidth: 120 },
      6: { cellWidth: 56 },
    },
    didDrawCell: (data) => {
      if (data.section === 'body' && checkCells.has(`${data.row.index}:${data.column.index}`)) drawCheck(ctx.doc, data)
    },
  })
  y = drawLegend(ctx, tableEndY(ctx.doc) + 8)

  const logRows: Array<{ date: string; category: string; detail: string; tone?: CellTone }> = []
  for (const entry of monthEntries) {
    const notes: Array<[string, string | undefined]> = [
      ['Bowel & urine', entry.bowelUrineExplanation],
      ['New foods', entry.dietNewFoods],
      ['Sleep', entry.sleepExplanation],
      ['Illness / medications', entry.medicationAndYesExplanation],
      ['Temperature / activity notes', joinLines(entry.childTemperatureOneHour, entry.activityNotes24Hr)],
      ['Questions / concerns', entry.questionsExplanation],
      ['Missed session / session notes', entry.missedSessionExplanation],
    ]
    for (const [category, detail] of notes) {
      if (detail?.trim()) logRows.push({ date: entry.date, category, detail })
    }
    const explained = Boolean(entry.medicationAndYesExplanation?.trim())
    for (const flag of budsEntryFlags(entry)) {
      if (flag.severity === 'safety' && !explained) {
        logRows.push({ date: entry.date, category: 'Safety flag', detail: `${flag.label} (no explanation given)`, tone: 'safety' })
      }
    }
  }
  for (const [date, mark] of attendance) {
    if (mark === 'absent' && !byDate.get(date)?.missedSessionExplanation?.trim()) {
      logRows.push({ date, category: 'Missed session', detail: 'Marked absent; no explanation logged.', tone: 'caution' })
    }
  }
  logRows.sort((a, b) => a.date.localeCompare(b.date))

  y = drawHeading(ctx, y + 6, 'Detailed log', 60)
  if (logRows.length === 0) {
    drawCallout(ctx, y, TONES.ok, 'Nothing to report', ['No explanations, safety flags, or missed sessions were logged this month.'])
    return
  }
  ctx.autoTable(ctx.doc, {
    startY: y,
    head: [['Date', 'Category', 'Details']],
    body: logRows.map((row) => [
      `${dayOfWeekFromDateKey(row.date).slice(0, 3)} ${formatBudsDayLabel(row.date)}`,
      row.tone
        ? { content: row.category, styles: { textColor: TONES[row.tone].text, fontStyle: 'bold' } }
        : row.category,
      pdfText(row.detail),
    ]),
    theme: 'grid',
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    margin: tableMargins(ctx),
    styles: { ...BASE_STYLES, fontSize: 8 },
    headStyles: HEAD_STYLES,
    columnStyles: { 0: { cellWidth: 80 }, 1: { cellWidth: 120 } },
  })
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

const WEEKLY_FONT_SIZES = [7, 6.5, 6]

/**
 * Renders a BUDS report as PDF bytes. Weekly is landscape Letter; daily and monthly are portrait.
 * jsPDF is loaded on demand so it stays out of the main bundle.
 */
export async function generateBudsPdf(payload: BudsReportPayload, branding?: InstructorBranding): Promise<Uint8Array<ArrayBuffer>> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const pdfBranding = await preparePdfBranding(branding, payload.instructorName)

  function render(weeklyFontSize: number): PdfContext {
    const doc = new jsPDF({
      orientation: payload.period === 'weekly' ? 'landscape' : 'portrait',
      unit: 'pt',
      format: 'letter',
    })
    doc.setProperties({
      title: budsPdfFilename(payload).replace(/\.pdf$/, ''),
      subject: 'ISR Daily BUDS Interview',
      creator: pdfBranding.businessName,
    })
    const ctx: PdfContext = {
      doc,
      autoTable,
      margin: payload.period === 'weekly' ? 30 : 36,
      pageWidth: doc.internal.pageSize.getWidth(),
      pageHeight: doc.internal.pageSize.getHeight(),
      branding: pdfBranding,
    }
    if (payload.period === 'weekly') renderWeekly(ctx, payload, weeklyFontSize)
    else if (payload.period === 'daily') renderDaily(ctx, payload)
    else renderMonthly(ctx, payload)
    return ctx
  }

  // The paper weekly form is a single landscape page; shrink long weeks slightly to keep it that way.
  let ctx = render(WEEKLY_FONT_SIZES[0])
  for (const size of WEEKLY_FONT_SIZES.slice(1)) {
    if (payload.period !== 'weekly' || ctx.doc.getNumberOfPages() === 1) break
    ctx = render(size)
  }

  drawFooters(ctx)
  return new Uint8Array(ctx.doc.output('arraybuffer'))
}

/** BUDS_Weekly_[ChildName]_[StartDate].pdf, BUDS_Daily_[ChildName]_[Date].pdf, BUDS_Monthly_[ChildName]_[YYYY-MM].pdf */
export function budsPdfFilename(payload: BudsReportPayload): string {
  const name = fileSlug(payload.childName, 'Student')
  const start = reportStart(payload)
  if (payload.period === 'weekly') return `BUDS_Weekly_${name}_${start}.pdf`
  if (payload.period === 'daily') return `BUDS_Daily_${name}_${start}.pdf`
  return `BUDS_Monthly_${name}_${start.slice(0, 7)}.pdf`
}

/** Generates the report and saves it through the browser's download flow. Returns the filename. */
export async function downloadBudsPdf(payload: BudsReportPayload, options: { branding?: InstructorBranding } = {}): Promise<string> {
  const filename = budsPdfFilename(payload)
  await savePdf(await generateBudsPdf(payload, options.branding), filename)
  return filename
}

// ---------------------------------------------------------------------------
// Single signed form (seasonal waivers and questionnaires)
// ---------------------------------------------------------------------------

export interface SignedFormPdfInput {
  title: string
  childName: string
  courseName: string | null
  parentName: string
  answers: AnswerSnapshot[]
  signature: BudsReportSignature
}

function renderSignedForm(ctx: PdfContext, form: SignedFormPdfInput) {
  let y = drawTitle(ctx, 'Signed form record', form.title)
  y = drawFields(
    ctx,
    y,
    [
      ['Child name', form.childName],
      ['Course', form.courseName ?? ''],
      ['Parent', form.parentName],
      ['Signed', formatSignedAt(form.signature.signedAt)],
    ],
    2,
  )

  if (form.answers.length === 0) {
    y = drawCallout(ctx, y, TONES.none, 'No answers', ['No answers were recorded on this form.'])
  } else {
    ctx.autoTable(ctx.doc, {
      startY: y,
      head: [['Question', 'Response']],
      body: form.answers.map((answer, index): RowInput => {
        const response = formatAnswer(answer.input_type, answer.answer)
        return [
          { content: pdfText(`${index + 1}. ${brandedPdfText(sessionQuestionLabel(answer.question_text), ctx.branding)}`), styles: { textColor: COLORS.muted } },
          response
            ? { content: pdfText(response) }
            : { content: 'Not answered', styles: { textColor: COLORS.faint, fontStyle: 'italic' } },
        ]
      }),
      theme: 'grid',
      rowPageBreak: 'avoid',
      margin: tableMargins(ctx),
      styles: { ...BASE_STYLES, fontSize: 8.5, cellPadding: { horizontal: 5, vertical: 4.5 } },
      headStyles: HEAD_STYLES,
      columnStyles: { 0: { cellWidth: (ctx.pageWidth - ctx.margin * 2) * 0.58 } },
    })
    y = tableEndY(ctx.doc) + 14
  }

  drawSignature(ctx, y, form.signature)
}

export async function generateSignedFormPdf(form: SignedFormPdfInput, branding?: InstructorBranding): Promise<Uint8Array<ArrayBuffer>> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const pdfBranding = await preparePdfBranding(branding)
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'letter' })
  doc.setProperties({ title: pdfText(form.title), subject: 'Signed form', creator: pdfBranding.businessName })
  const ctx: PdfContext = {
    doc,
    autoTable,
    margin: 36,
    pageWidth: doc.internal.pageSize.getWidth(),
    pageHeight: doc.internal.pageSize.getHeight(),
    branding: pdfBranding,
  }
  renderSignedForm(ctx, form)
  drawFooters(ctx, 'signed forms')
  return new Uint8Array(ctx.doc.output('arraybuffer'))
}

function fileSlug(value: string, fallback: string): string {
  return (
    value
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || fallback
  )
}

/** Form_[Title]_[ChildName]_[SignedDate].pdf */
export function signedFormPdfFilename(form: SignedFormPdfInput): string {
  const signed = new Date(form.signature.signedAt)
  const date = Number.isNaN(signed.getTime()) ? formatDeviceCalendarDateKey() : formatDeviceCalendarDateKey(signed)
  return `Form_${fileSlug(form.title, 'Form')}_${fileSlug(form.childName, 'Student')}_${date}.pdf`
}

/**
 * Single export of one signed submission. A daily BUDS check-in uses the daily BUDS layout built
 * from this submission's own answers; any other form uses the signed-form layout. Never loads
 * other days or students.
 */
export async function downloadFormSubmissionPdf(
  review: FormSubmissionReview,
  options: { instructorName?: string; branding?: InstructorBranding } = {},
): Promise<string> {
  const branding = options.branding ?? (review.courseId ? await fetchBrandingForCourse(review.courseId) : undefined)
  const signature: BudsReportSignature = {
    signerName: review.parentName,
    signedAt: review.signedAt,
    legalText: review.legalTextSnapshot,
    imageDataUrl: review.signatureDataUrl,
  }

  const date = review.sessionDate
  const entry = date
    ? budsEntryFromAnswers(date, review.answers, buildBudsBankOrderIndex([]), review.signedAt)
    : null
  if (date && entry) {
    return downloadBudsPdf({
      period: 'daily',
      childName: review.swimmerName,
      weekOf: budsPeriodLabel('daily', budsReportRange('daily', date)),
      instructorName: options.instructorName,
      startDate: date,
      endDate: date,
      entries: [entry],
      signature,
    }, { branding: branding ?? undefined })
  }

  const form: SignedFormPdfInput = {
    title: review.templateTitle,
    childName: review.swimmerName,
    courseName: review.courseName,
    parentName: review.parentName,
    answers: review.answers,
    signature,
  }
  const filename = signedFormPdfFilename(form)
  await savePdf(await generateSignedFormPdf(form, branding ?? defaultBranding('', options.instructorName || 'Deep Goal')), filename)
  return filename
}

// ---------------------------------------------------------------------------
// Saving
// ---------------------------------------------------------------------------

export async function savePdf(bytes: Uint8Array<ArrayBuffer>, filename: string): Promise<void> {
  const file = new File([bytes], filename, { type: 'application/pdf' })

  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] }) && isTouchDevice()) {
    try {
      await navigator.share({ files: [file], title: filename })
      return
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return
    }
  }

  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

function isTouchDevice(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
}
