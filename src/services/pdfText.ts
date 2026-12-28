import type { jsPDF } from 'jspdf'
import regularUrl from '../assets/fonts/NotoSans_400Regular.ttf?url'
import boldUrl from '../assets/fonts/NotoSans_700Bold.ttf?url'

const FULL_FONT = 'NotoSans'
/** What the fonts built into PDF readers can draw. One character outside this scrambles the whole line. */
const BUILT_IN = /^[\n\t\x20-\x7E\u00A0-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u2122]*$/

/** Use plain spaces and hyphens where devices insert special ones, and remove invisible marks. */
export function cleanPdfText(value: string): string {
  return value.normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g, ' ')
    .replace(/[\u00AD\u200B-\u200F\u2028-\u202E\u2060-\u2069\uFEFF]|\p{Variation_Selector}/gu, '')
    .replace(/[\u2010-\u2012\u2212]/g, '-')
    .replace(/[\u201B\u2032]/g, '’').replace(/\u2033/g, '”')
}

async function fontData(url: string): Promise<string> {
  const response = await fetch(url)
  if (!response.ok) throw new Error('The PDF font could not be loaded. Check your connection and try again.')
  const bytes = new Uint8Array(await response.arrayBuffer())
  let binary = ''
  for (let start = 0; start < bytes.length; start += 0x8000) binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000))
  return btoa(binary)
}

/**
 * Prepare documents whose text may hold any name. Call once with everything that will be printed,
 * then use the returned function on each new document before drawing.
 */
export async function pdfTextSetup(content: unknown): Promise<(doc: jsPDF) => void> {
  const all: string[] = []
  JSON.stringify(content, (_key, value) => { if (typeof value === 'string') all.push(value); return value })
  const fonts = BUILT_IN.test(cleanPdfText(all.join(' '))) ? null : await Promise.all([fontData(regularUrl), fontData(boldUrl)])

  return doc => {
    let drawable = (char: string) => BUILT_IN.test(char)
    if (fonts) {
      fonts.forEach((data, index) => {
        const file = `${FULL_FONT}-${index}.ttf`
        doc.addFileToVFS(file, data)
        doc.addFont(file, FULL_FONT, index ? 'bold' : 'normal')
      })
      doc.setFont(FULL_FONT, 'normal')
      const known = (doc.getFont() as unknown as { metadata: { cmap: { unicode: { codeMap: Record<number, number> } } } }).metadata.cmap.unicode.codeMap
      drawable = char => char === '\n' || char === '\t' || Boolean(known[char.codePointAt(0)!])
      const setFont = doc.setFont.bind(doc)
      doc.setFont = (name, style, weight) => name === 'helvetica' ? setFont(FULL_FONT, style?.startsWith('bold') ? 'bold' : 'normal') : setFont(name, style, weight)
    }
    const clean = (value: string) => Array.from(cleanPdfText(value), char =>
      drawable(char) ? char : /\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}/u.test(char) ? '' : '?').join('')
    const each = (value: string | string[]) => Array.isArray(value) ? value.map(clean) : clean(value)
    const text = doc.text.bind(doc), split = doc.splitTextToSize.bind(doc), width = doc.getTextWidth.bind(doc)
    doc.text = ((value: string | string[], ...rest: unknown[]) => (text as (...args: unknown[]) => jsPDF)(each(value), ...rest)) as typeof doc.text
    // Tables pass a list of lines here although the type says text.
    doc.splitTextToSize = (value: string | string[], max: number, options?: unknown) => split(each(value) as string, max, options)
    doc.getTextWidth = value => width(clean(value))
  }
}

/** Largest size, up to `size`, at which the text stays on one line. */
export function fitPdfText(doc: jsPDF, value: string, maxWidth: number, size: number, smallest = 8) {
  doc.setFontSize(size)
  while (size > smallest && doc.getTextWidth(value) > maxWidth) doc.setFontSize(--size)
}
