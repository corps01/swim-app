import type { Receipt } from '../lib/billing'
import { downloadPdfFile, printPdfFile } from './pdfFiles'

export function receiptPdfFilename(name: string): string {
  const base = Array.from(name, char => char.charCodeAt(0) < 32 ? '-' : char).join('').replace(/[\\/<>:"|?*]/g, '-').replace(/\.(pdf|png|jpe?g)$/i, '').trim().slice(0, 160)
  return `${base || 'Receipt'}.pdf`
}

/** Preserve provider PDFs; convert uploaded receipt photos to a printable PDF locally. */
export async function receiptAsPdf(file: Blob): Promise<Blob> {
  if (!file.size || file.size > 10 * 1024 * 1024) throw new Error('The receipt is empty or exceeds the 10 MB limit.')
  const header = new Uint8Array(await file.slice(0, 8).arrayBuffer())
  if (new TextDecoder().decode(header).startsWith('%PDF-')) return new Blob([file], { type: 'application/pdf' })
  const png = header[0] === 137 && header[1] === 80 && header[2] === 78 && header[3] === 71
  const jpeg = header[0] === 255 && header[1] === 216 && header[2] === 255
  if (!png && !jpeg) throw new Error('This receipt is not a valid PDF, PNG or JPG. Ask your instructor to upload it again.')
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const { jsPDF } = await import('jspdf')
    const doc = new jsPDF({ unit: 'pt', format: 'letter', orientation: image.naturalWidth > image.naturalHeight ? 'landscape' : 'portrait' })
    const width = doc.internal.pageSize.getWidth(), height = doc.internal.pageSize.getHeight()
    const scale = Math.min((width - 48) / image.naturalWidth, (height - 48) / image.naturalHeight)
    const imageWidth = image.naturalWidth * scale, imageHeight = image.naturalHeight * scale
    doc.addImage(image, png ? 'PNG' : 'JPEG', (width - imageWidth) / 2, (height - imageHeight) / 2, imageWidth, imageHeight)
    return new Blob([doc.output('arraybuffer')], { type: 'application/pdf' })
  } finally { URL.revokeObjectURL(url) }
}

export async function exportReceipt(file: Blob, receipt: Receipt, action: 'download' | 'print'): Promise<void> {
  const pdf = await receiptAsPdf(file)
  if (action === 'print') await printPdfFile(pdf)
  else downloadPdfFile(pdf, receiptPdfFilename(receipt.name))
}
