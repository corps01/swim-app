/** Save a real file without substituting the mobile share sheet for Download. */
export function downloadPdfFile(pdf: Blob | Uint8Array, filename: string): void {
  const file = pdf instanceof Blob ? pdf : new Blob([new Uint8Array(pdf)], { type: 'application/pdf' })
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  try { link.click() } finally {
    link.remove()
    // Browsers may consume the file after the click handler has returned.
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }
}

/** Print the PDF itself, without the app navigation or payment editing controls. */
export async function printPdfFile(pdf: Blob | Uint8Array): Promise<void> {
  if (navigator.pdfViewerEnabled === false) {
    throw new Error('This browser cannot print PDFs directly. Download the PDF, then open it in your device’s PDF viewer to print.')
  }
  const file = pdf instanceof Blob ? pdf : new Blob([new Uint8Array(pdf)], { type: 'application/pdf' })
  const url = URL.createObjectURL(file)
  const frame = document.createElement('iframe')
  frame.title = 'Payment document for printing'
  frame.setAttribute('aria-hidden', 'true')
  frame.tabIndex = -1
  frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:1px;height:1px;border:0'
  let cleanupTimer: number
  const cleanup = () => {
    window.clearTimeout(cleanupTimer)
    frame.remove()
    URL.revokeObjectURL(url)
  }
  // Some PDF viewers do not dispatch afterprint; retain the file until they finish.
  cleanupTimer = window.setTimeout(cleanup, 300_000)
  try {
    await new Promise<void>((resolve, reject) => {
      const loadTimer = window.setTimeout(() => reject(new Error('The PDF could not be opened for printing. Download it and print from your PDF viewer.')), 30_000)
      frame.onerror = () => { window.clearTimeout(loadTimer); reject(new Error('The PDF could not be opened for printing. Please retry or download it.')) }
      frame.onload = () => {
        window.clearTimeout(loadTimer)
        try {
          const viewer = frame.contentWindow
          if (!viewer) throw new Error('The print viewer is unavailable. Download the PDF to print it.')
          viewer.addEventListener('afterprint', () => window.setTimeout(cleanup, 0), { once: true })
          viewer.focus()
          viewer.print()
          resolve()
        } catch (error) { reject(error) }
      }
      frame.src = url
      document.body.appendChild(frame)
    })
  } catch (error) {
    cleanup()
    throw error
  }
}
