const MAX_PAGES = 350
const MAX_CHARS = 3_000_000
const MB = 1024 * 1024

export function countWords(text) {
  if (!Intl.Segmenter) return (text.match(/\p{Script=Han}|[\p{L}\p{M}\p{N}'’]+/gu) || []).length
  let n = 0
  for (const s of new Intl.Segmenter(undefined, { granularity: 'word' }).segment(text)) if (s.isWordLike) n++
  return n
}

export function detectLanguage(text) {
  const sample = text.slice(0, 20000).toLowerCase()
  const letters = (sample.match(/\p{L}/gu) || []).length || 1
  for (const [name, re] of [['Chinese', /\p{Script=Han}/gu], ['Arabic', /\p{Script=Arabic}/gu], ['Hindi', /\p{Script=Devanagari}/gu]])
    if ((sample.match(re) || []).length / letters > 0.3) return name
  const words = sample.match(/[\p{L}\p{M}]+/gu) || []
  const common = { English: 'the and of is to in that are for with', French: 'le la les et des est une dans que pour', Spanish: 'el los las y es una que por para con', Twi: 'yɛ sɛ wɔ na ɛyɛ deɛ nti ɛno mu saa' }
  const scores = Object.entries(common).map(([name, list]) => {
    const set = new Set(list.split(' '))
    return [name, words.filter(w => set.has(w)).length / (words.length || 1)]
  }).sort((a, b) => b[1] - a[1])
  if (scores[0][1] < 0.05) return 'Unknown'
  const twiTerms = scores[0][0] !== 'Twi' && /[ɛɔ]/.test(sample)
  return scores[0][0] + (twiTerms ? ' (with Twi terms)' : '')
}

async function readPdf(file, onProgress) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')).default
  // Read the file in slices as PDF.js asks, rather than all at once
  const range = new pdfjs.PDFDataRangeTransport(file.size, null)
  range.requestDataRange = (begin, end) => file.slice(begin, end).arrayBuffer().then(b => range.onDataRange(begin, new Uint8Array(b)))
  const task = pdfjs.getDocument({ range, disableAutoFetch: true, disableStream: true })
  try {
    const pdf = await task.promise
    const pages = []
    let length = 0
    let read = 0
    while (read < Math.min(pdf.numPages, MAX_PAGES) && length < MAX_CHARS) {
      const page = await pdf.getPage(++read)
      const content = await page.getTextContent()
      const text = content.items.map(i => i.str + (i.hasEOL ? '\n' : '')).join('')
      pages.push(text)
      length += text.length
      page.cleanup()
      onProgress(`Reading page ${read} of ${pdf.numPages}`)
    }
    return { pages, total: pdf.numPages, warning: read < pdf.numPages ? `Only the first ${read} pages were read.` : '' }
  } finally {
    await task.destroy()
  }
}

async function readPptx(file) {
  const { default: JSZip } = await import('jszip')
  const zip = await JSZip.loadAsync(file)
  const number = name => Number(name.match(/(\d+)\.xml$/)[1])
  const names = Object.keys(zip.files).filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => number(a) - number(b))
  const pages = []
  for (const name of names.slice(0, MAX_PAGES)) {
    const xml = new DOMParser().parseFromString(await zip.file(name).async('string'), 'application/xml')
    pages.push([...xml.getElementsByTagName('a:p')].map(p => [...p.getElementsByTagName('a:t')].map(t => t.textContent).join('')).filter(Boolean).join('\n'))
  }
  return { pages, total: names.length, warning: names.length > MAX_PAGES ? `Only the first ${MAX_PAGES} slides were read.` : '' }
}

export async function extract(file, onProgress) {
  const type = file.name.split('.').pop().toLowerCase()
  if (type === 'ppt') throw new Error('Old .ppt files can’t be read in the browser. Open it in PowerPoint or Google Slides, save as .pptx and try again.')
  if (!['pdf', 'docx', 'txt', 'pptx'].includes(type)) throw new Error('Use a PDF, DOCX, TXT or PPTX file.')
  const limit = { pdf: 500, docx: 50, pptx: 100, txt: 10 }[type]
  if (file.size > limit * MB) throw new Error(`This file is too large to read safely. The limit for ${type.toUpperCase()} is ${limit}MB.`)

  let result
  if (type === 'pdf') result = await readPdf(file, onProgress)
  else if (type === 'pptx') result = await readPptx(file)
  else {
    let text
    if (type === 'txt') text = await file.text()
    else {
      const mammoth = (await import('mammoth')).default
      text = (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value
    }
    result = { pages: [text], total: Math.max(1, Math.ceil(countWords(text) / 300)), estimated: true, warning: text.length > MAX_CHARS ? 'Very long text: only the first part was saved.' : '' }
  }
  const text = result.pages.join('\n\n').slice(0, MAX_CHARS).trim()
  if (!text) throw new Error('No text found. If this is a scanned document, it needs text recognition (OCR) first.')
  return makeDoc(file.name, type, text, result)
}

export function makeDoc(name, type, text, { pages = [text], total = 1, estimated = false, warning = '' } = {}) {
  return { id: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`, name, type, text, total, estimated, warning,
    words: countWords(text), language: detectLanguage(text), preview: (pages.find(p => p.trim()) || text).slice(0, 600), savedAt: Date.now() }
}
