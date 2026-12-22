import jpeg from 'npm:jpeg-js@0.4.4'
import png from 'npm:pngjs@7.0.0'
import { Buffer } from 'node:buffer'
import { PDFDocument, PDFDict, PDFRawStream } from 'npm:pdf-lib@1.17.1'

const uuid = '[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}'
const paths = new Map([
  ['profile-photos', new RegExp('^(children/)?'+uuid+'/avatar-'+uuid+'[.](png|jpg)$')],
  ['progress-photos', new RegExp('^'+uuid+'/'+uuid+'[.]jpg$')],
  ['payment-receipts', new RegExp('^'+uuid+'/'+uuid+'/receipt[.](png|jpg|pdf)$')],
  ['instructor-branding', new RegExp('^'+uuid+'/(logo|forms/'+uuid+'|locations/'+uuid+'/'+uuid+'|receipt-assets/(logo|signature)-'+uuid+')[.](png|jpg)$')],
])

export function allowedPath(bucket: string, path: string) {
  return paths.get(bucket)?.test(path) === true
}

export async function cleanFile(bucket: string, path: string, file: File) {
  const limit = (bucket === 'payment-receipts' ? 10 : 2) * 1024 ** 2
  if (!allowedPath(bucket,path) || !file.size || file.size > limit) throw Error()
  const bytes = Buffer.from(await file.arrayBuffer())
  let output: Uint8Array
  if (path.endsWith('.jpg') && file.type === 'image/jpeg') {
    const {width,height,data} = jpeg.decode(bytes, {
      maxResolutionInMP: 8, maxMemoryUsageInMB: 96, tolerantDecoding: false,
    })
    output = jpeg.encode({width,height,data},90).data
  } else if (path.endsWith('.png') && file.type === 'image/png') {
    if (bytes.toString('ascii',12,16) !== 'IHDR' ||
        bytes.readUInt32BE(16)*bytes.readUInt32BE(20) > 8_000_000) throw Error()
    const {width,height,data} = png.PNG.sync.read(bytes)
    output = png.PNG.sync.write({width,height,data})
  } else if (path.endsWith('.pdf') && file.type === 'application/pdf') {
    if (bytes.toString('ascii',0,5) !== '%PDF-') throw Error()
    const pdf = await PDFDocument.load(bytes, {throwOnInvalidObject:true, updateMetadata:false})
    if (!pdf.getPageCount()) throw Error()
    for (const [,obj] of pdf.context.enumerateIndirectObjects()) {
      const dict = obj instanceof PDFRawStream ? obj.dict : obj
      if (dict instanceof PDFDict && /\/(JavaScript|JS|AA|OpenAction|Launch|EmbeddedFiles?|Filespec|RichMedia|XFA|SubmitForm|ImportData)\b/.test(dict.toString())) throw Error()
    }
    output = await pdf.save({useObjectStreams:false})
  } else throw Error()
  if (output.length > limit) throw Error()
  return output
}
