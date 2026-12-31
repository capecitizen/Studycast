import { useEffect, useState } from 'react'
import { extract, makeDoc } from './extract'
import { listDocs, saveDoc, putDoc, removeDoc, clearDocs } from './db'
import { SAMPLES } from './samples'
import Setup from './Setup.jsx'

const OFFLINE = 'You are offline. You can listen to downloaded podcasts.'
const NAV = [['home', '🏠', 'Home'], ['downloads', '⬇️', 'My Downloads'], ['library', '📚', 'Library'], ['how', '❓', 'How It Works']]
const card = 'rounded-2xl bg-card p-4'
const button = 'rounded-full bg-brand px-5 py-3 font-bold text-white'
const title = 'text-2xl font-extrabold'

function Details({ doc }) {
  const rows = [['File name', doc.name], [doc.type === 'pptx' ? 'Slides' : doc.estimated ? 'Pages (estimate)' : 'Pages', doc.total], ['Words', doc.words.toLocaleString()], ['Language', doc.language]]
  return (
    <section className={card}>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        {rows.map(([k, v]) => <div key={k} className="contents"><dt>{k}</dt><dd className="break-all font-bold">{v}</dd></div>)}
      </dl>
      {doc.warning && <p className="mt-3 font-bold text-brand">{doc.warning}</p>}
      <h3 className="mt-4 font-bold">{doc.type === 'pptx' ? 'First slide' : 'First page'} preview</h3>
      <p dir="auto" className="whitespace-pre-wrap break-words text-sm">{doc.preview}</p>
    </section>
  )
}

function Home({ doc, setDoc }) {
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  async function keep(next) {
    try { // keep saved choices when the same sample is opened again
      const old = (await listDocs()).find(d => d.id === next.id)
      if (old?.setup) next = { ...next, setup: old.setup }
    } catch { /* the save below reports storage problems */ }
    setDoc(next)
    try { await saveDoc(next); setStatus('Saved to Library.') }
    catch { setStatus('Read successfully, but your device couldn’t save it. Free some storage.') }
  }
  async function upload(file) {
    if (!file || busy) return
    if (!navigator.onLine) return setStatus(OFFLINE)
    setBusy(true)
    setDoc(null)
    setStatus(file.size > 100 * 1024 * 1024 || (navigator.deviceMemory <= 2 && file.size > 30 * 1024 * 1024)
      ? 'Large file for this device. Keep this screen open.' : 'Reading…')
    try { await keep(await extract(file, setStatus)) }
    catch (e) {
      setStatus(e.name === 'PasswordException' ? 'This PDF is password protected. Remove the password and try again.' : e.message || 'This file couldn’t be read.')
    }
    setBusy(false)
  }
  return (
    <>
      <p className="text-lg font-bold">Upload PDF. Get Podcast. Study Smarter.</p>
      <label onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); upload(e.dataTransfer.files[0]) }}
        className="block cursor-pointer rounded-3xl border-2 border-dashed border-brand bg-card px-4 py-12 text-center focus-within:ring-2 focus-within:ring-brand">
        <span className="block text-xl font-extrabold text-brand">{busy ? 'Reading your file…' : 'Drop or click to upload'}</span>
        <span className="text-sm">PDF, DOCX, TXT, PPT, PPTX. Up to 350 pages; PDFs up to 500MB.</span>
        <input type="file" accept=".pdf,.docx,.txt,.ppt,.pptx" className="sr-only" disabled={busy} onChange={e => { upload(e.target.files[0]); e.target.value = '' }} />
      </label>
      <div>
        <p className="mb-2 font-bold">Try a sample</p>
        <div className="flex flex-wrap gap-2">
          {Object.entries(SAMPLES).map(([name, text]) => (
            <button key={name} disabled={busy} className="rounded-full border-2 border-brand px-4 py-2 font-bold text-brand"
              onClick={() => keep({ ...makeDoc(`Sample: ${name}`, 'txt', text, { estimated: true }), id: `sample-${name}` })}>{name}</button>
          ))}
        </div>
      </div>
      {status && <p role="status" className="font-bold text-brand">{status}</p>}
      {doc && <Details doc={doc} />}
      {doc && <Setup key={doc.id} doc={doc} onChange={setDoc} />}
    </>
  )
}

function Library({ current, setCurrent }) {
  const [docs, setDocs] = useState(null)
  const [open, setOpen] = useState(null)
  const [error, setError] = useState('')
  const load = () => listDocs().then(setDocs).catch(() => { setDocs([]); setError('Your browser is blocking storage.') })
  useEffect(() => { load() }, [])
  // Keep the Home copy in step, so it can't overwrite newer changes
  const sync = next => {
    setDocs(list => list.map(d => d.id === next.id ? next : d))
    if (current?.id === next.id) setCurrent(next)
  }
  const act = work => work().then(load).catch(() => setError('That change couldn’t be saved.'))

  return (
    <>
      <h2 className={title}>Library</h2>
      {error && <p role="alert">{error}</p>}
      {docs?.length === 0 && <p className={card}>No documents yet. Upload one from Home.</p>}
      {docs?.map(d => (
        <section key={d.id} className={card}>
          <button className="w-full break-all text-left font-bold" onClick={() => setOpen(open === d.id ? null : d.id)}>{d.name}</button>
          <p className="text-sm">{d.words.toLocaleString()} words, {d.language}</p>
          <div className="mt-2 flex gap-4 font-bold text-brand">
            <button onClick={() => setOpen(open === d.id ? null : d.id)}>{open === d.id ? 'Close' : 'Open'}</button>
            <button onClick={() => { const name = window.prompt('New name', d.name)?.trim(); if (name) { sync({ ...d, name }); act(() => putDoc({ ...d, name })) } }}>Rename</button>
            <button onClick={() => window.confirm(`Delete ${d.name}?`) && (current?.id === d.id && setCurrent(null), act(() => removeDoc(d.id)))}>Delete</button>
          </div>
          {open === d.id && <div className="mt-3 flex flex-col gap-3 rounded-xl bg-white p-2"><Details doc={d} /><Setup doc={d} onChange={sync} /></div>}
        </section>
      ))}
      {docs?.length > 0 && <button className={button} onClick={() => window.confirm('Delete every document?') && (setCurrent(null), act(clearDocs))}>Clear all</button>}
    </>
  )
}

function Settings() {
  const names = ['OPENAI_API_KEY', 'ELEVENLABS_API_KEY']
  const [keys, setKeys] = useState(() => Object.fromEntries(names.map(n => [n, localStorage.getItem(n) || ''])))
  const [status, setStatus] = useState('')
  function save(e) {
    e.preventDefault()
    try { names.forEach(n => localStorage.setItem(n, keys[n].trim())); setStatus('Saved on this device.') }
    catch { setStatus('Your browser is blocking storage.') }
  }
  return (
    <form onSubmit={save} className="flex flex-col gap-4">
      <h2 className={title}>Settings</h2>
      <p>Keys are kept on this device only. They aren’t needed yet.</p>
      {names.map(n => (
        <label key={n} className="font-bold">{n}
          <input type="password" autoComplete="off" value={keys[n]} onChange={e => setKeys({ ...keys, [n]: e.target.value })} className="mt-1 w-full rounded-xl bg-card p-3 font-normal" />
        </label>
      ))}
      <button className={button}>Save keys</button>
      {status && <p role="status">{status}</p>}
    </form>
  )
}

export default function App() {
  const [page, setPage] = useState(() => location.hash.slice(1) || 'home')
  const [doc, setDoc] = useState(null)
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const route = () => setPage(location.hash.slice(1) || 'home')
    const network = () => setOnline(navigator.onLine)
    // Stop a missed drop from opening the file and leaving the app
    const stop = e => e.preventDefault()
    const events = [['hashchange', route], ['online', network], ['offline', network], ['dragover', stop], ['drop', stop]]
    events.forEach(([n, f]) => window.addEventListener(n, f))
    return () => events.forEach(([n, f]) => window.removeEventListener(n, f))
  }, [])

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 px-4 pt-4 pb-28">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-black text-brand">StudyCast</h1>
        <a href="#settings" aria-label="Settings" className="text-2xl">⚙️</a>
      </header>
      {!online && <p role="status" className="rounded-xl bg-brand p-3 font-bold text-white">{OFFLINE}</p>}
      {page === 'library' ? <Library current={doc} setCurrent={setDoc} /> : page === 'settings' ? <Settings />
        : page === 'downloads' ? <><h2 className={title}>My Downloads</h2><p className={card}>No downloaded podcasts yet.</p></>
        : page === 'how' ? <><h2 className={title}>How It Works</h2>
            <ol className={`${card} list-decimal pl-8`}><li>Upload your notes or try a sample.</li><li>Check the page count, words, language and preview.</li><li>Find it again in Library.</li></ol>
            <p>Your document is read on your device. Podcast generation is coming next.</p></>
        : <Home doc={doc} setDoc={setDoc} />}
      <nav className="fixed inset-x-0 bottom-0 border-t border-card bg-white pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto grid max-w-md grid-cols-4">
          {NAV.map(([id, icon, label]) => (
            <a key={id} href={`#${id}`} aria-current={page === id ? 'page' : undefined} className={`py-2 text-center text-xs ${page === id ? 'font-bold text-brand' : ''}`}>
              <span aria-hidden="true" className="block text-xl">{icon}</span>{label}
            </a>
          ))}
        </div>
      </nav>
    </div>
  )
}
