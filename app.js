/* Companion client.
   The conversation surface: streaming replies, continuity across reloads,
   memory the player controls, a sense of time, and presence. */

const $ = id => document.getElementById(id)
const v = id => $(id).value
const nameOf = () => (v('nick') || '').trim() || 'Alex'

const KEY = {
  facts: 'companionFacts', noticed: 'companionNoticed', threads: 'companionThreads',
  factMeta: 'companionFactMeta',
  log: 'companionLog', seen: 'companionSeen'
}
const CAP = 12
// One check-in per session, somewhere between five and a half and nine quiet
// minutes, so it does not land on the same beat every time like a timer.
const CHECKIN_MIN = 5.5 * 60 * 1000
const CHECKIN_SPREAD = 3.5 * 60 * 1000
const checkInGap = () => CHECKIN_MIN + Math.random() * CHECKIN_SPREAD

/* What they say when you go quiet depends on what you were saying.
   Heavy last turn: nothing is asked of you. A question answered: a way back in.
   Ordinary pause: an open door. Kept as a pure function so it can be tested. */
function checkInLine(state) {
  const mood = (state && state.mood) || 'Warm'
  if (state && state.affect === 'low') {
    return pick([
      'No rush. I am not going anywhere.',
      'Still here. You do not have to fill the quiet.',
      'Take the time you need. I will be around.'
    ])
  }
  if (state && state.afterQuestion) {
    return pick([
      'Did that land anywhere useful?',
      'Now that it has settled, what are you making of it?',
      'Do you want to take that any further?'
    ])
  }
  if (mood === 'Playful') return pick(['I will not nag. Still here though.', 'Leaving you to it, unless you would rather talk.'])
  if (mood === 'Quiet') return pick(['Still here.', 'I am around if you want to keep going.'])
  return pick([
    'Still here when you want to pick it back up.',
    'I am around, if the rest of it wants saying.',
    'No rush. The thread can wait.'
  ])
}
const RESUME_AFTER = 90 * 60 * 1000    // a gap worth naming

const read = (k, fallback) => {
  try { const raw = localStorage.getItem(k); return raw ? JSON.parse(raw) : fallback }
  catch { return fallback }
}
const write = (k, value) => {
  try { localStorage.setItem(k, JSON.stringify(value)) }
  catch { setStatus('This browser profile will not store anything for this page.') }
}

let facts = read(KEY.facts, [])
// Where each kept fact came from and when it was noted, kept alongside the facts so
// notes stored before this existed still load (their source reads as unrecorded).
let factMeta = read(KEY.factMeta, [])
let noticed = read(KEY.noticed, [])
let threads = read(KEY.threads, [])
let log = read(KEY.log, [])          // [{role:'user'|'them', text, ts}]
let epoch = 0, online = false, modelName = '', providerName = '', busy = false, extractMark = 0
let session = { nudged: false, lastInput: Date.now() }
let typingNode = null

function setStatus(text) { $('status').textContent = text || '' }
function setPresence(state) {
  document.body.dataset.presence = state
  const words = { idle: 'here', thinking: 'thinking', speaking: 'speaking', listening: 'listening' }
  $('presence').textContent = words[state] || state
}

/* ── tabs ─────────────────────────────────────────────── */
const TABS = ['Talk', 'Look', 'Outfit', 'Voice', 'Memory']
const NEXT = { Look: 'Next · Outfit', Outfit: 'Next · Voice', Voice: 'Talk to them' }
const nav = document.querySelector('nav.tabs')
let active = 0

/* Talk is the room. Everything else lives in the drawer, and the drawer opens
   only when you ask for it, so the first thing you see is the person. */
function activate(i) {
  if (i !== 0 && window.cancelMic) cancelMic()
  active = i
  const want = TABS[i]
  // Talk is the base layer: the drawer opens over the room, it does not replace it.
  document.querySelectorAll('section[data-tab]').forEach(s => {
    s.hidden = s.dataset.tab === 'Talk' ? false : s.dataset.tab !== want
  })
  ;[...nav.children].forEach((b, j) => b.setAttribute('aria-pressed', i === j))
  const label = NEXT[want] || ''
  $('next').hidden = !label
  $('next').textContent = label
  document.body.dataset.sheet = want === 'Talk' ? 'closed' : 'open'
  $('settingsBtn').setAttribute('aria-expanded', String(want !== 'Talk'))
  if (want === 'Talk') { armIdle(); scrollThread() }
  if (want === 'Memory') renderMemory()
}
TABS.forEach((t, i) => {
  const b = document.createElement('button')
  b.type = 'button'; b.textContent = t
  b.onclick = () => activate(i)
  nav.append(b)
})
$('next').onclick = () => activate(Math.min(4, active + 1))
$('settingsBtn').onclick = () => activate(active === 0 ? 1 : 0)
$('sheetClose').onclick = () => activate(0)
$('scrim').onclick = () => activate(0)
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && active !== 0) { activate(0); return }
  if (e.key === 'Escape') { clearSpeech(); if (window.cancelMic) cancelMic() }
})

/* The room takes its light from the clock: sodium at night, cooler at dawn. */
;(function hourLight() {
  const h = new Date().getHours()
  document.body.dataset.hour = h < 5 ? 'night' : h < 11 ? 'morning' : h < 17 ? 'afternoon' : h < 22 ? 'evening' : 'night'
})()

/* ── thread rendering ─────────────────────────────────── */
const thread = $('log')
const time = ts => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))

function gapText(ms) {
  const m = Math.round(ms / 60000)
  if (m < 60) return m + ' min later'
  const h = Math.round(m / 60)
  if (h < 24) return h + ' h later'
  const d = Math.round(h / 24)
  return d === 1 ? 'the next day' : d + ' days later'
}

const GROUP = 5 * 60 * 1000
const dayLabel = ts => new Date(ts).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' })

function turnNode(role, text, ts, cont = false) {
  const el = document.createElement('article')
  el.className = 'turn ' + (role === 'user' ? 'me' : 'them') + (cont ? ' cont' : '')
  el.innerHTML = `<div class="meta">${time(ts)}</div><p>${esc(text)}</p>`
  return el
}

function divider(text) {
  const d = document.createElement('div')
  d.className = 'divider'
  d.textContent = text
  return d
}

function addTurn(role, text, ts = Date.now()) {
  thread.querySelectorAll('.again').forEach(n => n.remove())
  const previous = log[log.length - 1]
  if (!previous) thread.append(divider(dayLabel(ts)))
  log.push({ role, text, ts })
  write(KEY.log, log)
  write(KEY.seen, ts)
  const el = turnNode(role, text, ts, previous && ts - previous.ts < GROUP)
  thread.append(el)
  scrollThread()
  return el
}

function scrollThread() { thread.scrollTop = thread.scrollHeight }

function paint(el, text, streaming) {
  const p = el.querySelector('p')
  p.textContent = text
  p.classList.toggle('caret', !!streaming)
  if (streaming) scrollThread()
}

function renderLog() {
  thread.replaceChildren()
  let prev = null
  log.forEach((t, i) => {
    const newDay = !prev || new Date(t.ts).toDateString() !== new Date(prev).toDateString()
    if (i === 0 || newDay) thread.append(divider(dayLabel(t.ts)))
    else if (t.ts - prev > RESUME_AFTER) thread.append(divider(gapText(t.ts - prev)))
    thread.append(turnNode(t.role, t.text, t.ts, !newDay && prev && t.ts - prev < GROUP))
    prev = t.ts
  })
  if (log.length) addRegenerate()
}

function addRegenerate() {
  const last = log[log.length - 1]
  if (!last || last.role !== 'them') return
  const b = document.createElement('button')
  b.type = 'button'; b.className = 'quiet again'; b.textContent = 'Again'
  b.onclick = () => regenerate()
  thread.append(b)
}

function typing() {
  const el = document.createElement('div')
  el.className = 'typing'
  el.innerHTML = '<i></i><i></i><i></i>'
  thread.append(el)
  scrollThread()
  return el
}

/* ── request payload ──────────────────────────────────── */
function affect(text) {
  if (/\b(tired|exhausted|sad|lonely|anxious|stressed|angry|upset|hurt|crying|awful|terrible|hate|نفسي|مش قادر|تعبان|زعلان|وحيد|قلقان|مكتئب|تعب)/i.test(text)) return 'low'
  if (/\b(great|happy|excited|proud|relieved|won|passed|celebrating|فرحان|مبسوط|نجحت|الحمد)/i.test(text)) return 'bright'
  return 'steady'
}

function payload(messages, extra = {}) {
  const now = new Date()
  const last = log.length ? log[log.length - 1].ts : null
  return {
    name: nameOf(), gender: v('gender'), mood: v('mood'), mode: mode(),
    memory: facts.slice(0, CAP),
    threads: threads.map(t => ({ what: t.what, when: t.when || '' })),
    messages,
    clock: now.toLocaleString([], { weekday: 'long', hour: '2-digit', minute: '2-digit', hour12: false }),
    hour: now.getHours(),
    gap_minutes: last ? Math.round((Date.now() - last) / 60000) : null,
    affect: messages.length ? affect(messages[messages.length - 1].content) : 'steady',
    ...extra
  }
}

const history = () => log.slice(-16).map(t => ({ role: t.role === 'user' ? 'user' : 'assistant', content: t.text }))

/* ── modes ────────────────────────────────────────────── */
const modes = $('modes')
;['Just listen', 'Give advice', 'Chat'].forEach(label => {
  const b = document.createElement('button')
  b.type = 'button'; b.textContent = label; b.setAttribute('aria-pressed', 'false')
  b.onclick = () => choose(b)
  modes.append(b)
})
function choose(button) {
  ;[...modes.children].forEach(b => b.setAttribute('aria-pressed', b === button))
}
function mode() {
  const b = [...modes.children].find(x => x.getAttribute('aria-pressed') === 'true')
  return b ? b.textContent : 'Chat'
}
choose(modes.lastElementChild)

/* ── sending ──────────────────────────────────────────── */
async function send(text, repeat = false) {
  const clean = String(text || '').trim()
  if (!clean || busy) return
  busy = true; $('send').disabled = true; $('pin').disabled = true
  $('msg').value = ''
  clearSpeech(); if (window.cancelMic) cancelMic()
  setStatus('')
  if (!repeat) addTurn('user', clean)
  session.lastInput = Date.now()
  setPresence('thinking')
  typingNode = typing()

  const id = epoch
  // A person reads before answering. The pause scales with what was said, so the
  // first word never lands in the same instant the message does.
  const reading = 420 + Math.min(1500, clean.length * 16) + Math.random() * 420
  await new Promise(done => setTimeout(done, reading))
  if (epoch !== id) return
  let reply = '', node = null, meta = null, scripted = false, brokeMode = false, failure = null
  const ensure = () => {
    if (!node) {
      typingNode && typingNode.remove()
      const prevTurn = log[log.length - 1]
      node = turnNode('them', '', Date.now(), prevTurn && Date.now() - prevTurn.ts < GROUP)
      thread.append(node)
      setPresence('speaking')
    }
    return node
  }

  try {
    const res = await fetch('/chat/stream', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload(history()))
    })
    if (!res.ok || !res.body) throw new Error('no runtime')
    const reader = res.body.getReader(), decoder = new TextDecoder()
    let buffer = ''
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let cut
      while ((cut = buffer.indexOf('\n\n')) >= 0) {
        const chunk = buffer.slice(0, cut); buffer = buffer.slice(cut + 2)
        const line = chunk.split('\n').find(l => l.startsWith('data: '))
        if (!line) continue
        let ev
        try { ev = JSON.parse(line.slice(6)) } catch { continue }
        if (ev.type === 'delta' && ev.text) {
          reply += ev.text
          paint(ensure(), reply, true)
          if ($('read').checked) enqueueSpeech(ev.text)
        } else if (ev.type === 'done') {
          reply = ev.text || reply; meta = ev.meta || null
          brokeMode = !!ev.fallback
        } else if (ev.type === 'error') {
          failure = ev.kind || 'runtime'
          throw new Error(ev.message || 'runtime error')
        }
      }
    }
    if (epoch !== id) return
  } catch {
    scripted = true
  }

  if (epoch !== id) return
  if (typingNode && typingNode.isConnected) typingNode.remove()

  if (!reply.trim()) {
    scripted = true
    reply = demo(clean)
  }
  const el = ensure()
  paint(el, reply, false)
  if ($('read').checked) { if (scripted) speak(reply); else flushSpeech() }
  setPresence('idle')

  log.push({ role: 'them', text: reply, ts: Date.now(), scripted })
  write(KEY.log, log); write(KEY.seen, Date.now())
  if (scripted) {
    const flag = document.createElement('div')
    flag.className = 'flag'
    // A provider failure is not a silent model and not a broken mode: naming it
    // wrong sends the player looking for a local runtime that was never running.
    flag.textContent = failure === 'rate_limited'
      ? 'provider rate limited · this is not the character speaking'
      : failure === 'key_rejected'
        ? 'provider rejected the key · this is not the character speaking'
        : failure === 'unreachable' || failure === 'provider_error'
          ? 'provider could not be reached · this is not the character speaking'
          : brokeMode
            ? 'scripted reply · the model could not hold this mode'
            : 'scripted reply · the local model is not running'
    el.append(flag)
  } else if (meta) {
    const flag = document.createElement('div')
    flag.className = 'flag'
    const who = meta.provider && meta.provider !== 'local' ? `${meta.provider} · ` : ''
    flag.textContent = `${who}${meta.tokens || '?'} tok · ${meta.tok_s || '?'} tok/s · ${(meta.ms / 1000).toFixed(1)} s`
    el.append(flag)
    showTelemetry(meta)
  }
  addRegenerate()
  busy = false; $('send').disabled = false; $('pin').disabled = false
  session.lastInput = Date.now()
  armIdle()
  maybeExtract()
  $('msg').focus()
}

async function regenerate() {
  if (busy) return
  const lastUser = [...log].reverse().find(t => t.role === 'user')
  if (!lastUser) return
  const lastReply = log[log.length - 1]
  if (lastReply && lastReply.role === 'them') {
    log.pop(); write(KEY.log, log)
    thread.replaceChildren(); renderLog()
  }
  await send(lastUser.text, true)
}

$('msg').addEventListener('input', () => { session.lastInput = Date.now(); armIdle() })
document.querySelector('form.composer').onsubmit = e => { e.preventDefault(); send(v('msg')) }

/* Hands-free: a spoken turn is sent the moment it is heard, and the answer is read
   back. Turning it on also turns on reading aloud, because that is the point. */
window.sayTurn = text => { if (String(text || '').trim()) send(String(text)) }
$('hands').onchange = () => { if ($('hands').checked) $('read').checked = true }
$('msg').addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(v('msg')) }
})

/* ── scripted fallback: keeps the room warm when the model is absent ── */
function demo(text) {
  const said = log.filter(t => t.role === 'user').map(t => t.text).join(' ') + ' ' + text
  const work = /work|boss|job|deadline|شغل|مدير/i.test(said)
  const friend = /friend|sister|brother|partner|mother|father|صحبي|أختي|أخويا|ماما|بابا/i.test(said)
  const turns = log.filter(t => t.role === 'them').length
  if (mode() === 'Give advice') {
    if (work) return 'Try listing what is actually due today. If two things compete, could you ask which one should win?'
    if (friend) return 'You could start with "when that happened, I felt…" and leave a beat for them. How would that sound in your words?'
    return 'Pick the piece you can move today. What would a five minute first step look like?'
  }
  if (mode() === 'Just listen') return ['I am listening. Take your time.', 'You can say the messy parts too.', 'I hear you. Go on when you are ready.'][turns % 3]
  if (/exhaust|stress|tired|sad|hurt|upset|rough|bad day|anxious|lonely|تعبان|زعلان|قلقان/i.test(text)) return 'That sounds heavy. Do you want to let it out, or think about what comes next?'
  if (/celebrat|got the job|passed|won\b|excited|فرحان|نجحت/i.test(text)) return 'That is good news. What was the moment it landed?'
  if (work) return 'What part of it has stayed with you today?'
  if (friend) return 'What do you wish they understood about your side?'
  return {
    Warm: ['What has been on your mind today?', 'What stood out most in your day?', 'How did that sit with you?'],
    Quiet: ['I am here.', 'Go on.', 'Take your time.'],
    Playful: ['If today had a soundtrack, what is playing?', 'What would you call this chapter?', 'And then what happened?'],
    Enthusiastic: ['Tell me more. What happened?', 'Which part would you replay?', 'And then?']
  }[v('mood')][turns % 3]
}

/* ── memory the player controls ───────────────────────── */
function norm(s) { return String(s).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean) }
function similar(a, b) {
  const A = new Set(norm(a)), B = new Set(norm(b))
  if (!A.size || !B.size) return 0
  let hit = 0
  A.forEach(w => { if (B.has(w)) hit++ })
  return hit / Math.min(A.size, B.size)
}

function renderMemory() {
  const box = $('facts')
  box.replaceChildren()
  if (!facts.length) {
    const p = document.createElement('p'); p.className = 'empty'
    p.textContent = 'Nothing kept yet. Anything you save here goes into every reply.'
    box.append(p)
  }
  facts.forEach((fact, i) => {
    const row = document.createElement('div'); row.className = 'fact'
    const n = document.createElement('span'); n.className = 'n'; n.textContent = String(i + 1).padStart(2, '0')
    const input = document.createElement('input')
    input.value = fact; input.maxLength = 200; input.setAttribute('aria-label', 'Saved fact ' + (i + 1))
    input.onchange = () => {
      const next = input.value.trim()
      if (!next) { input.value = fact; return }
      facts[i] = next; saveFacts()
    }
    const src = document.createElement('small'); src.className = 'src'
    src.textContent = sourceLine(factMeta[i])
    const del = document.createElement('button')
    del.type = 'button'; del.className = 'quiet'; del.textContent = 'Forget'
    del.onclick = () => { facts.splice(i, 1); factMeta.splice(i, 1); saveFacts() }
    // The fact and its source stack, so a long fact is not cut off by the label
    // sitting beside it.
    const said = document.createElement('div'); said.className = 'said'
    said.append(input, src)
    row.append(n, said, del)
    box.append(row)
  })
  $('remember').disabled = facts.length >= CAP

  const nbox = $('noticed'); nbox.replaceChildren()
  if (!noticed.length) {
    const p = document.createElement('p'); p.className = 'empty'
    p.textContent = 'Nothing new noticed yet. They read what you say and offer it here.'
    nbox.append(p)
  }
  noticed.forEach((item, i) => {
    const row = document.createElement('div'); row.className = 'fact'
    const body = document.createElement('div'); body.className = 'said'
    const p = document.createElement('p'); p.textContent = item.text
    body.append(p)
    if (item.meta) {
      const src = document.createElement('small'); src.className = 'src'
      src.textContent = sourceLine(item.meta)
      body.append(src)
    }
    const acts = document.createElement('div'); acts.className = 'acts'
    const keep = document.createElement('button')
    keep.type = 'button'; keep.className = 'quiet'; keep.textContent = 'Keep'
    keep.onclick = () => {
      if (facts.length >= CAP) { setStatus('Memory is full. Forget something first.'); return }
      facts.push(item.text); factMeta.push(item.meta || null); noticed.splice(i, 1)
      saveFacts(); write(KEY.noticed, noticed); renderMemory()
    }
    const no = document.createElement('button')
    no.type = 'button'; no.className = 'quiet'; no.textContent = 'No'
    no.onclick = () => { noticed.splice(i, 1); write(KEY.noticed, noticed); renderMemory() }
    acts.append(keep, no)
    row.append(body, acts)
    nbox.append(row)
  })

  const tbox = $('threads'); tbox.replaceChildren()
  if (!threads.length) {
    const p = document.createElement('p'); p.className = 'empty'
    p.textContent = 'No loose ends. Anything still unfinished lands here.'
    tbox.append(p)
  }
  threads.forEach((t, i) => {
    const row = document.createElement('div'); row.className = 'fact'
    const p = document.createElement('p'); p.textContent = t.when ? `${t.what} · ${t.when}` : t.what
    const done = document.createElement('button')
    done.type = 'button'; done.className = 'quiet'; done.textContent = 'Settled'
    done.onclick = () => { threads.splice(i, 1); write(KEY.threads, threads); renderMemory() }
    row.append(p, done)
    tbox.append(row)
  })
}

function saveFacts() {
  while (factMeta.length < facts.length) factMeta.push(null)
  factMeta.length = facts.length
  write(KEY.facts, facts)
  write(KEY.factMeta, factMeta)
  renderMemory()
}

const SOURCE = {
  you: 'you typed this',
  read: 'read from what you typed',
  model: 'summarised by the model',
}
function today() { return new Date().toISOString().slice(0, 10) }
function sourceLine(meta) {
  if (!meta || !meta.source) return 'source not recorded'
  const label = SOURCE[meta.source] || meta.source
  return meta.when ? `${label} · noted ${meta.when}` : label
}

$('remember').onclick = () => {
  const text = v('fact').trim()
  if (!text || facts.length >= CAP) return
  facts.push(text); factMeta.push({ source: 'you', when: today() }); $('fact').value = ''
  saveFacts(); setStatus('')
}
$('fact').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('remember').click() } })

$('pin').onclick = () => {
  const recent = [...log].reverse().find(t => t.role === 'user')
  if (!recent) return
  activate(4)
  $('fact').value = recent.text.slice(0, 200)
  $('fact').focus()
  setStatus(facts.length >= CAP ? 'Memory is full. Forget a fact to add one.' : 'Edit this draft, then Remember.')
}

/* ── automatic notes and open threads ─────────────────── */
async function maybeExtract() {
  const spoken = log.filter(t => t.role === 'user').length
  if (!spoken || (spoken > 1 && spoken - extractMark < 2)) return
  extractMark = spoken
  try {
    const res = await fetch('/extract', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: history().slice(-6), memory: facts })
    })
    if (!res.ok) return
    const data = await res.json()
    ingest(data.facts || [], data.threads || [])
  } catch { /* extraction is best effort */ }
}

function ingest(newFacts, newThreads, meta = []) {
  let changed = false
  newFacts.slice(0, 3).forEach((text, i) => {
    const clean = String(text || '').trim().slice(0, 200)
    if (!clean || clean.length < 4) return
    const seen = [...facts, ...noticed.map(n => n.text)].some(x => similar(x, clean) > .72)
    if (seen || noticed.length >= 6) return
    // The server says which kind of note this is; when it does not, the app
    // records that it does not rather than inventing a source.
    const source = (meta[i] && meta[i].source) || null
    const when = (meta[i] && meta[i].when) || null
    noticed.push({ text: clean, ts: Date.now(), meta: source ? { source, when } : null }); changed = true
  })
  newThreads.slice(0, 2).forEach(t => {
    const what = String((t && t.what) || '').trim().slice(0, 140)
    if (!what) return
    if (threads.some(x => similar(x.what, what) > .7) || threads.length >= 5) return
    threads.push({ what, when: String((t.when || '')).slice(0, 40), ts: Date.now() }); changed = true
  })
  if (changed) {
    write(KEY.noticed, noticed); write(KEY.threads, threads)
    if (active === 4) renderMemory()
  }
}

/* ── greeting and check-ins ───────────────────────────── */
/* Openings are written here, not by the model: instant, and never in the wrong voice.
   The model is for the conversation; the first line should not cost twenty seconds. */
const pick = list => list[Math.floor(Math.random() * list.length)]

function greeting() {
  const lastSeen = Number(localStorage.getItem(KEY.seen) || 0)
  const gap = lastSeen ? Date.now() - lastSeen : 0
  const h = new Date().getHours()
  const band = h < 5 ? 'late' : h < 12 ? 'morning' : h < 17 ? 'afternoon' : h < 22 ? 'evening' : 'late'
  const part = { late: 'Still up', morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening' }[band]
  const open = threads.find(t => !t.asked)
  if (open) {
    open.asked = true
    write(KEY.threads, threads)
    return `${part}. Did you get to ${open.what}?`
  }
  if (gap > 36 * 3600 * 1000) return `${part}. It has been a while. What has changed?`
  const lines = {
    morning: ['What is the day looking like?', 'What is first today?'],
    afternoon: ['How is it going so far?', 'What is left today?'],
    evening: ['How did the day land?', 'What is still on your mind?'],
    late: ['What is keeping you up?', 'Want to talk it through?']
  }[band]
  return `${part}. ${pick(lines)}`
}

async function open() {
  if (log.length) {
    renderLog()
    $('pin').disabled = !log.some(t => t.role === 'user')
    const gap = Date.now() - log[log.length - 1].ts
    if (gap > RESUME_AFTER) {
      const text = greeting()
      if (text) {
        addTurn('them', text)
        if ($('read').checked) speak(text)
      }
    }
  } else {
    const text = greeting()
    addTurn('them', text)
    if ($('read').checked) speak(text)
  }
  write(KEY.seen, Date.now())
  armIdle()
}

function armIdle() {
  clearTimeout(armIdle.timer)
  if (session.nudged || !$('checkin') || !$('checkin').checked) return
  if (log.filter(t => t.role === 'user').length < 1) return
  armIdle.timer = setTimeout(async () => {
    if (document.hidden || busy || document.body.dataset.presence === 'speaking') { armIdle(); return }
    if (Date.now() - session.lastInput < CHECKIN_MIN) { armIdle(); return }
    session.nudged = true
    const lastUser = [...log].reverse().find(t => t.role === 'user')
    const text = checkInLine({
      affect: lastUser ? affect(lastUser.text) : 'steady',
      mood: v('mood'),
      afterQuestion: !!(lastUser && /\?$/.test(lastUser.text.trim()))
    })
    addTurn('them', text)
    if ($('read').checked) speak(text)
  }, checkInGap())
}

/* ── telemetry ────────────────────────────────────────── */
function showTelemetry(meta) {
  if (!online) return
  const base = `${providerName || 'local'} · ${modelName || 'model'}`
  $('engine').textContent = meta && meta.tok_s
    ? `${base} · ${meta.tok_s} tok/s · ${(meta.ms / 1000).toFixed(1)}s`
    : base
}

async function probe() {
  if (location.protocol !== 'http:') { $('engine').textContent = 'scripted · open start.py for the local model'; return }
  try {
    const r = await fetch('/ready')
    const info = await r.json()
    loadVoices(info)
    online = !!info.ready
    modelName = info.model || ''
    providerName = info.provider || 'local'
    $('engine').textContent = online ? `${providerName} · ${modelName}` : 'scripted · model not loaded'
    // The privacy line has to match where the reply actually came from.
    const note = $('privacy')
    if (note) {
      note.textContent = providerName === 'local'
        ? 'Dictation fills a draft you can edit. Nothing leaves this computer.'
        : `Dictation fills a draft you can edit. Replies come from ${providerName}; nothing else leaves this computer.`
    }
  } catch {
    $('engine').textContent = 'scripted · runtime not reachable'
  }
}

/* ── start ────────────────────────────────────────────── */
$('clear').onclick = () => {
  epoch++
  log = []; write(KEY.log, log); write(KEY.seen, Date.now())
  thread.replaceChildren(); typingNode = null
  clearSpeech(); if (window.cancelMic) cancelMic()
  $('msg').value = ''; $('send').disabled = false; setStatus('')
  setPresence('idle'); session.nudged = false
  const text = greeting()
  addTurn('them', text)
  if ($('read').checked) speak(text)
}
$('silence').onclick = () => { clearSpeech(); setStatus('') }
$('checkin').onchange = () => { if ($('checkin').checked) { session.nudged = false; armIdle() } }

/* The line under the name is the presence: it follows the voice while they
   speak and rests when they do not, so nothing on screen moves for its own sake. */
const pulse = $('pulse')
function pulseLoop () {
  requestAnimationFrame(pulseLoop)
  if (!pulse) return
  if (document.body.dataset.presence !== 'speaking') {
    if (pulse.dataset.rest !== '1') { pulse.style.transform = 'scaleX(.42)'; pulse.dataset.rest = '1' }
    return
  }
  pulse.dataset.rest = '0'
  const m = window.mouth ? window.mouth() : [0]
  const open = Math.max(0, Math.min(1, (m && m[0]) || 0))
  pulse.style.transform = `scaleX(${(.3 + open * .7).toFixed(3)})`
}
requestAnimationFrame(pulseLoop)

document.addEventListener('visibilitychange', () => { if (!document.hidden) { session.lastInput = Date.now(); armIdle() } })
window.checkInLine = checkInLine
window.checkInGap = checkInGap

activate(0)
probe().then(open)
