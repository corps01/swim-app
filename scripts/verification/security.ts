// Run with deno run --no-config scripts/verification/security.ts
import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import jpeg from 'npm:jpeg-js@0.4.4'
import png from 'npm:pngjs@7.0.0'
import { PDFDocument } from 'npm:pdf-lib@1.17.1'
import { allowedPath,cleanFile } from '../../supabase/functions/validated-upload/content.ts'
import { validCheckoutBody } from '../../supabase/functions/_shared/checkoutBody.ts'

const id = crypto.randomUUID()
for (const capture of [false,true]) {
  const body = {bookingRequestId:id,merchantId:null,...(capture ? {orderId:'ABC'} : {})}
  assert(validCheckoutBody(body,capture))
  for (const extra of [{price:0.01},{quantity:-1},{quantity:0},{amount:1},{status:'COMPLETED'}]) {
    assert(!validCheckoutBody({...body,...extra},capture))
  }
}
assert(validCheckoutBody({bookingRequestId:id,config:true},false))
const image = {width:1,height:1,data:Buffer.from([50,100,200,255])}
const pdf = await PDFDocument.create()
pdf.addPage()
const docs = [
  ['profile-photos',id+'/avatar-'+id+'.png','image/png',png.PNG.sync.write(image)],
  ['instructor-branding',id+'/logo.png','image/png',png.PNG.sync.write(image)],
  ['progress-photos',id+'/'+id+'.jpg','image/jpeg',jpeg.encode(image).data],
  ['payment-receipts',id+'/'+id+'/receipt.pdf','application/pdf',await pdf.save()],
] as const
for (const [bucket,path,type,bytes] of docs) {
  assert(!allowedPath(bucket,'../'+path))
  const check = (data:Uint8Array) => cleanFile(bucket,path,new File([new Uint8Array(data)],'photo',{type}))
  assert((await check(bytes)).length)
  await assert.rejects(check(Buffer.from('plain text pretending to be a file')))
  await assert.rejects(check(bytes.slice(0,12)))
}
pdf.addJavaScript('fixture','void 0')
await assert.rejects(cleanFile(docs[3][0],docs[3][1],new File([await pdf.save()],'receipt.pdf',{type:'application/pdf'})))
console.log('Checkout allowlists and four upload buckets verified with synthetic files.')
