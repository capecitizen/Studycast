import { useState } from 'react'
import { putDoc } from './db'

const MODES = {
  podcast: ['Podcast', 'Two Hosts Discuss'],
  read: ['Read Aloud', 'Single Narrator'],
  extras: ['Quick Extras', 'Summary, Flashcards, Quiz, Key Terms'],
}
const STYLES = {
  exam: ['Exam Cram', 10, '10 min, fast. Definitions, formulas, mnemonics and “Remember this for exam”.'],
  deep: ['Deep Dive', 15, '15 or 25 min. Explains everything, with hard parts twice.'],
  fun: ['Fun + Deep Dive', 25, '25 or 35 min. Jokes and Ghana examples: trotro, market, mum, football, jollof.'],
}
const LENGTHS = [5, 10, 15, 25, 35]
const LANGUAGES = ['Auto-Detect', 'English', 'French', 'Twi (English + Twi terms)', 'Ga', 'Chinese Mandarin', 'Spanish', 'Arabic', 'Hindi']
const VOICES = ['Ama Female + Kwame Male', '2 Females', '2 Males']
const DEFAULTS = { mode: null, style: 'exam', length: 10, language: 'Auto-Detect', translate: false, voices: VOICES[0], command: '' }

const pick = on => `rounded-2xl border-2 p-4 text-left font-bold ${on ? 'border-brand bg-brand text-white' : 'border-transparent bg-card'}`

export default function Setup({ doc, onChange }) {
  const s = { ...DEFAULTS, ...doc.setup }
  const [showSummary, setShowSummary] = useState(false)
  const [error, setError] = useState('')

  function update(patch) {
    const next = { ...doc, setup: { ...s, ...patch } }
    onChange(next)
    putDoc(next).then(() => setError('')).catch(() => setError('Your choices couldn’t be saved on this device.'))
  }

  function generate() {
    if (!navigator.onLine) return setError('You are offline. You can listen to downloaded podcasts.')
    setError('')
    setShowSummary(true)
  }

  if (showSummary) {
    const rows = [
      ['Document', doc.name],
      ['Mode', MODES[s.mode].join(' - ')],
      ...(s.mode === 'podcast' ? [['Style', STYLES[s.style][0]], ['Length', `${s.length} min`], ['Voices', s.voices]] : []),
      ['Language', s.language === 'Auto-Detect' ? `Auto-Detect (${doc.language})` : s.language],
      ['Translate to English', s.translate ? 'ON' : 'OFF'],
      ['Extra command', s.command.trim() || 'None'],
    ]
    return (
      <section className="flex flex-col gap-3 rounded-2xl border-2 border-brand p-4">
        <h3 className="text-xl font-extrabold">Your choices</h3>
        {rows.map(([k, v]) => <p key={k} className="whitespace-pre-wrap break-words">{k}: <b>{v}</b></p>)}
        <p className="text-sm">Nothing is generated yet. That comes in Phase 3.</p>
        <button className="rounded-full bg-brand py-3 font-bold text-white" onClick={() => setShowSummary(false)}>Back</button>
      </section>
    )
  }

  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-lg font-extrabold">Choose one mode</h3>
      {Object.entries(MODES).map(([id, [name, text]]) => (
        <button key={id} aria-pressed={s.mode === id} className={pick(s.mode === id)} onClick={() => update({ mode: id })}>
          {name}<span className="block text-sm font-normal">{text}</span>
        </button>
      ))}

      {s.mode && <>
        {s.mode === 'podcast' && <>
          <h3 className="font-bold">Style</h3>
          {Object.entries(STYLES).map(([id, [name, length, text]]) => (
            <button key={id} aria-pressed={s.style === id} className={`${pick(s.style === id)} py-6 text-lg`} onClick={() => update({ style: id, length })}>
              {name}<span className="block text-sm font-normal">{text}</span>
            </button>
          ))}
          <h3 className="font-bold">Length</h3>
          <div className="flex flex-wrap gap-2">
            {LENGTHS.map(n => <button key={n} aria-pressed={s.length === n} className={pick(s.length === n)} onClick={() => update({ length: n })}>{n} min</button>)}
          </div>
          <h3 className="font-bold">Voices</h3>
          {VOICES.map(v => <button key={v} aria-pressed={s.voices === v} className={pick(s.voices === v)} onClick={() => update({ voices: v })}>{v}</button>)}
        </>}

        <label className="font-bold">Language
          <select value={s.language} onChange={e => update({ language: e.target.value })} className="mt-1 w-full rounded-xl bg-card p-3 font-normal">
            {LANGUAGES.map(l => <option key={l}>{l}</option>)}
          </select>
        </label>
        <label className="flex items-center justify-between rounded-xl bg-card p-4 font-bold">
          Translate to English: {s.translate ? 'ON' : 'OFF'}
          <input type="checkbox" role="switch" className="h-6 w-6 accent-brand" checked={s.translate} onChange={e => update({ translate: e.target.checked })} />
        </label>
        <label className="font-bold">Add extra command (optional)
          <textarea rows={5} maxLength={1000} value={s.command} onChange={e => update({ command: e.target.value })}
            placeholder="Focus only chapter 3, explain like I'm 15, use simple English, more exam questions..."
            className="mt-1 w-full rounded-xl bg-card p-3 font-normal" />
        </label>
        <button className="rounded-full bg-brand py-4 font-bold text-white" onClick={generate}>Generate</button>
      </>}
      {error && <p role="alert" className="font-bold text-brand">{error}</p>}
    </section>
  )
}
