import { effectiveCurrency, type BillingPlan, type BillingWorkspace, type DocumentSettings, type Obligation } from '../lib/billing'
import { buildPaymentDocumentModel } from '../lib/paymentDocument'
import type { InstructorBranding } from '../types/branding'
import { downloadPdfFile, printPdfFile } from './pdfFiles'
import { fitPdfText, pdfTextSetup } from './pdfText'
import { receiptAssetBlob } from '../lib/api/billing'

export async function renderReceipt(workspace: BillingWorkspace, plan: BillingPlan, settings: DocumentSettings, branding: InstructorBranding, record?: Obligation) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = new jsPDF({ unit: 'pt', format: settings.pageSize === 'a4' ? 'a4' : 'letter' })
  const pageWidth = doc.internal.pageSize.getWidth(), pageHeight = doc.internal.pageSize.getHeight(), margin = 38, width = pageWidth - margin * 2
  const model = buildPaymentDocumentModel(workspace, plan, settings, branding, record)
  const money = (amount: number, currency: string) => { try { return new Intl.NumberFormat(settings.locale || undefined, { style: 'currency', currency: currency || effectiveCurrency(workspace) }).format(amount) } catch { return `${amount.toFixed(2)} ${currency}` } }
  ;(await pdfTextSetup([model, model.title.toUpperCase(), model.studentLabel.toUpperCase(), model.amountLabel.toUpperCase(), money(model.amount, model.currency)]))(doc)
  const accent = hexRgb(model.accentColor), accentText = hexRgb(model.accentTextColor), ink: [number, number, number] = [15,23,42], muted: [number, number, number] = [71,85,105]
  const date = (value: string) => value || '—'
  doc.setProperties({ title: model.title, creator: model.businessName, subject: `Session ${plan.session_date}` })
  doc.setFont('helvetica', 'normal'); doc.setTextColor(...ink)

  // A fixed, shared letter/A4 grid keeps the normal one-to-six stage plans on one page.
  doc.setFillColor(...accent); doc.rect(0, 0, pageWidth, 142, 'F')
  const logoWidth = 138, logoHeight = 48, logoX = margin, logoY = 22
  let logo: string | null = null
  if (model.showLogo) {
    for (const path of [settings.logoPath, branding.logoPath]) if (path && !logo) { const blob = await receiptAssetBlob(path); if (blob) logo = await imageData(blob).catch(() => null) }
  }
  if (logo) {
    try { const dims = doc.getImageProperties(logo), scale = Math.min((logoWidth-12)/dims.width,(logoHeight-10)/dims.height); doc.addImage(logo,'PNG',logoX+6,logoY+5,dims.width*scale,dims.height*scale,undefined,'FAST') }
    catch { logo = null }
  }
  doc.setFont('helvetica','bold'); doc.setFontSize(15); doc.setTextColor(...accentText)
  doc.text(doc.splitTextToSize(model.businessName,logoWidth+10).slice(0,3),margin,logo?91:44)
  doc.setFont('helvetica','normal'); doc.setFontSize(8.5); doc.setTextColor(...accentText)
  let contactY = 31
  const businessLines = [...model.address, ...model.contacts, model.showTaxId ? model.taxId : ''].filter(Boolean)
  for (const line of businessLines.slice(0,9)) { doc.text(doc.splitTextToSize(line,150).slice(0,1),margin+160,contactY); contactY += 13 }
  doc.setFont('helvetica','bold'); doc.setTextColor(...accentText); fitPdfText(doc,model.title.toUpperCase(),width*.4,25,10); doc.text(model.title.toUpperCase(),pageWidth-margin,51,{align:'right'})
  doc.setFont('helvetica','normal'); doc.setFontSize(9); doc.text(`${model.documentNumberLabel} ${model.documentNumber}`,pageWidth-margin,75,{align:'right'})

  const top = 163, leftWidth = width*.53, cardX = margin+width*.58, cardW = width*.42
  doc.setFont('helvetica','bold'); doc.setFontSize(9); doc.setTextColor(...accent); doc.text(model.studentLabel.toUpperCase(),margin,top)
  doc.setTextColor(...ink); fitPdfText(doc,model.studentName,leftWidth,12); doc.text(model.studentName || '—',margin,top+19)
  doc.setFont('helvetica','normal'); doc.setFontSize(9.5); doc.setTextColor(...muted)
  const about = [...(model.courseName ? doc.splitTextToSize(`${model.courseName} · Session ${model.sessionDate}`,leftWidth).slice(0,3) : []), ...(model.basePrice ? [model.basePrice] : [])]
  if (about.length) doc.text(about,margin,top+37)
  doc.setFillColor(243,245,253); doc.roundedRect(cardX,top-9,cardW,80,7,7,'F')
  doc.setFont('helvetica','bold'); doc.setFontSize(8.5); doc.setTextColor(...accent); doc.text(model.amountLabel.toUpperCase(),cardX+cardW-14,top+9,{align:'right'})
  fitPdfText(doc,money(model.amount,model.currency),cardW-28,21); doc.setTextColor(...ink); doc.text(money(model.amount,model.currency),cardX+cardW-14,top+34,{align:'right'})
  doc.setFont('helvetica','normal'); doc.setFontSize(8.5); doc.setTextColor(...muted); doc.text(model.dateLabel,cardX+14,top+58)
  doc.setFont('helvetica','bold'); doc.setTextColor(...ink); doc.text(date(model.date),cardX+cardW-14,top+58,{align:'right'})

  const stripY = 253
  doc.setDrawColor(226,232,240); doc.line(margin,stripY,margin+width,stripY)
  doc.setFont('helvetica','bold'); doc.setFontSize(9); doc.setTextColor(...ink); doc.text('Payment status',margin+2,stripY+17)
  doc.setFont('helvetica','normal'); doc.setTextColor(...muted); doc.text(model.status,margin+88,stripY+17)
  if (model.reference) { doc.setFontSize(8.5); doc.text(doc.splitTextToSize(model.reference,width-4).slice(0,1),margin+2,stripY+32) }
  doc.line(margin,stripY+42,margin+width,stripY+42)

  autoTable(doc, {
    startY: 308, margin: { left: margin, right: margin, top: 30, bottom: 45 },
    head: [['DESCRIPTION','QTY','PRICE','AMOUNT']],
    body: model.rows.map((row) => [row.detail ? `${row.description}\n${row.detail}` : row.description,row.quantity,row.price,row.amount]),
    columnStyles: { 0:{cellWidth:width*.55,halign:'left'},1:{cellWidth:width*.12,halign:'right'},2:{cellWidth:width*.16,halign:'right'},3:{cellWidth:width*.17,halign:'right'} },
    styles: { font:'helvetica',fontSize:9,cellPadding:{top:9,right:7,bottom:9,left:7},overflow:'linebreak',textColor:ink,lineColor:[226,232,240],lineWidth:.45 },
    headStyles: { fillColor:accent,textColor:accentText,fontStyle:'bold',fontSize:8 }, alternateRowStyles:{fillColor:[247,248,252]},
  })
  let y = (doc as typeof doc & {lastAutoTable:{finalY:number}}).lastAutoTable.finalY + 22
  if (y > pageHeight-155) { doc.addPage(); y = 48 }
  const notesW = width*.55, totalX = margin+width*.60, totalW = width*.40
  doc.setFont('helvetica','bold'); doc.setFontSize(9); doc.setTextColor(...ink)
  if (model.invoiceNumber) { doc.text('Plan ref',margin,y); doc.setFont('helvetica','normal'); doc.text(model.invoiceNumber,margin+48,y) }
  if (model.note) {
    doc.setFont('helvetica','bold'); doc.setFontSize(8.5); doc.setTextColor(...muted); doc.text('NOTES',margin,y+18)
    doc.setFont('helvetica','normal'); doc.setTextColor(...ink); doc.setFontSize(8.5)
    doc.text(doc.splitTextToSize(model.note,notesW).slice(0,3),margin,y+31)
  }
  const totals = [ ['Subtotal',money(model.subtotal,model.currency)] ]
  doc.setFontSize(9); doc.setTextColor(...muted)
  totals.forEach(([label,value],i)=>{ const rowY=y+i*17; doc.text(label,totalX,rowY); doc.setTextColor(...ink); doc.text(value,totalX+totalW,rowY,{align:'right'}); doc.setTextColor(...muted) })
  const barY = y+20; doc.setFillColor(...accent); doc.rect(totalX,barY,totalW,30,'F')
  doc.setFont('helvetica','bold'); doc.setFontSize(10); doc.setTextColor(...accentText); doc.text('Total',totalX+10,barY+19); doc.text(money(model.subtotal,model.currency),totalX+totalW-10,barY+19,{align:'right'})
  y = Math.max(y+78,barY+43)
  if (y > pageHeight-90) { doc.addPage(); y = 60 }
  if (model.showSignature) {
    const col = width/3, lineY = Math.min(y+14,pageHeight-61)
    if (model.signer) { doc.setFont('helvetica','normal'); doc.setFontSize(8.5); doc.setTextColor(...ink); doc.text(doc.splitTextToSize(model.signer,col-12).slice(0,1),margin,lineY-5) }
    doc.setDrawColor(71,85,105)
    for(let i=0;i<3;i++){ const x=margin+col*i; doc.line(x,lineY,x+col-12,lineY) }
    doc.setFont('helvetica','normal'); doc.setFontSize(8); doc.setTextColor(...muted)
    doc.text('Received by',margin,lineY+12); doc.text('Signature',margin+col,lineY+12); doc.text('Date',margin+col*2,lineY+12)
    if (model.showSignature && settings.signaturePath) {
      const blob = await receiptAssetBlob(settings.signaturePath)
      if (blob) { const data = await imageData(blob).catch(()=>null); if(data) try { const d=doc.getImageProperties(data), scale=Math.min((col-18)/d.width,24/d.height); doc.addImage(data,'PNG',margin+col+4,lineY-25,d.width*scale,d.height*scale,undefined,'FAST') } catch { /* Keep the signature line available if the asset cannot be decoded. */ } }
    }
    if (model.date) { doc.setFontSize(8.5); doc.setTextColor(...ink); doc.text(model.date,margin+col*2,lineY-5) }
  }
  if (model.showFooter) { const footer = model.footer || `${model.businessName} · ${model.title}`; doc.setFont('helvetica','normal'); doc.setFontSize(7.5); doc.setTextColor(...muted); doc.text(doc.splitTextToSize(footer,width).slice(0,2),pageWidth/2,pageHeight-28,{align:'center',maxWidth:width}) }
  for(let page=1;page<=doc.getNumberOfPages();page++){doc.setPage(page);doc.setFont('helvetica','normal');doc.setFontSize(7);doc.setTextColor(100,116,139);doc.text(`${record?'Payment record':'Invoice'} · ${page}/${doc.getNumberOfPages()}`,margin,pageHeight-12)}
  return new Uint8Array(doc.output('arraybuffer'))
}
export async function buildPaymentPdf(w: BillingWorkspace, plan: BillingPlan, settings: DocumentSettings, branding: InstructorBranding, receipt?: Obligation) { return renderReceipt(w,plan,settings,branding,receipt) }
export async function downloadPaymentPdf(w: BillingWorkspace, plan: BillingPlan, settings: DocumentSettings, branding: InstructorBranding, receipt?: Obligation) {
  downloadPdfFile(await buildPaymentPdf(w,plan,settings,branding,receipt),`${receipt?'Payment-record':'Invoice'}-${plan.session_date}-${(receipt?.id??plan.id).slice(0,8)}.pdf`)
}
export async function printPaymentPdf(w: BillingWorkspace, plan: BillingPlan, settings: DocumentSettings, branding: InstructorBranding, receipt?: Obligation) { await printPdfFile(await buildPaymentPdf(w,plan,settings,branding,receipt)) }
async function imageData(blob: Blob): Promise<string> {
  const objectUrl=URL.createObjectURL(blob)
  try { const image=new Image(); image.src=objectUrl; await image.decode(); const scale=Math.min(800/image.naturalWidth,800/image.naturalHeight,1); const canvas=document.createElement('canvas'); canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));const context=canvas.getContext('2d');if(!context)throw new Error('Image unavailable');context.drawImage(image,0,0,canvas.width,canvas.height);return canvas.toDataURL('image/png') }
  finally { URL.revokeObjectURL(objectUrl) }
}
function hexRgb(color: string): [number,number,number] { const match=/^#([0-9a-f]{6})$/i.exec(color);if(!match)return [2,132,199];const n=Number.parseInt(match[1],16);return [n>>16,(n>>8)&255,n&255] }
