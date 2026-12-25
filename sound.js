/* Speech: local Piper, sentence by sentence as the reply streams, interruptible. */
let audio, source, serial = 0, recorder, recordId = 0
let queue = [], pumping = false, buffer = '', resolveActive = null
window.mouth = () => [0, 0, 0]
// Small hook so the browser test can see what is still waiting to be spoken.
window.speechQueue = () => queue.length

function loadVoices(info) {
  const names = { lessac: 'Lessac · English', ryan: 'Ryan · English', kareem: 'Kareem · Arabic' }
  $('voice').replaceChildren(...info.voices.map(key => new Option(names[key.split('-')[1]] || key, key)))
  try { $('voice').value = localStorage.companionVoice || info.voices.find(x => x.includes('lessac')) || info.voices[0] } catch {}
  if ($('voice').selectedIndex < 0) $('voice').selectedIndex = 0
  $('voice').onchange = () => { localStorage.companionVoice = v('voice') }
  $('mic').disabled = !info.mic
  if (!info.voices.length) $('status').textContent = 'Run setup.py to add local voices.'
}

function stopSource() {
  serial++
  if (resolveActive) { const done = resolveActive; resolveActive = null; done() }
  if (source) { source.onended = null; try { source.stop() } catch {} source = null }
  window.mouth = () => [0, 0, 0]
}

/* Hard stop: drop the queue too. This is what the Stop button and a new turn do. */
function stopAudio() {
  queue = []; buffer = ''; pumping = false
  stopSource()
  if (document.body.dataset.presence === 'speaking') document.body.dataset.presence = 'idle'
}
const clearSpeech = stopAudio

function speak(text) {
  return new Promise(resolve => {
    if (!text || !v('voice')) return resolve()
    const ticket = ++serial
    let settled = false
    const finish = () => { if (!settled) { settled = true; if (resolveActive === finish) resolveActive = null; resolve() } }
    resolveActive = finish
    ;(async () => {
      try {
        audio = audio || new (window.AudioContext || window.webkitAudioContext)()
        await audio.resume()
        if (ticket !== serial) return finish()
        const prefix = /[ء-ي]/.test(text) ? 'ar' : 'en'
        const options = Array.from($('voice').options)
        const voice = v('voice').startsWith(prefix) ? v('voice')
          : (options.find(o => o.value.startsWith(prefix)) || {}).value || v('voice')
        const response = await fetch('/speak', {
          method: 'POST',
          body: JSON.stringify({ voice, tone: v('tone'), mood: v('mood'), text })
        })
        if (!response.ok) throw Error('no local voice')
        const wave = await audio.decodeAudioData(await response.arrayBuffer())
        if (ticket !== serial) return finish()
        source = audio.createBufferSource()
        source.buffer = wave
        source.playbackRate.value = { Deep: .87, Bright: 1.09, Soft: .97, Natural: 1 }[v('tone')]
        const analyser = audio.createAnalyser()
        analyser.fftSize = 1024
        analyser.smoothingTimeConstant = .45
        source.connect(analyser)
        analyser.connect(audio.destination)
        const bins = new Uint8Array(analyser.frequencyBinCount), bytes = new Float32Array(1024)
        // Mouth shapes estimated from the sample itself, not from phoneme timing.
        window.mouth = () => {
          analyser.getFloatTimeDomainData(bytes)
          analyser.getByteFrequencyData(bins)
          const rms = Math.sqrt(bytes.reduce((n, b) => n + b * b, 0) / bytes.length)
          const band = (a, b) => Math.max(...bins.slice(Math.floor(a * 1024 / audio.sampleRate), Math.ceil(b * 1024 / audio.sampleRate)))
          const open = Math.min(.95, Math.max(0, (rms - .006) * 8))
          const round = Math.min(1, Math.max(0, (band(200, 850) - band(1400, 3300)) / 85))
          return [open, open * round, open * (1 - round)]
        }
        source.onended = () => { if (ticket === serial) { source = null; window.mouth = () => [0, 0, 0] } finish() }
        source.start()
      } catch {
        // No local voice (Piper not installed, or the app is on the hosted path):
        // speak with the browser's own voice and say so, instead of going silent.
        if ('speechSynthesis' in window && ticket === serial) {
          const utter = new SpeechSynthesisUtterance(text)
          utter.lang = v('lang') || 'en-US'
          utter.rate = { Deep: .92, Bright: 1.06 }[v('tone')] || 1
          utter.onend = finish
          utter.onerror = finish
          speechSynthesis.cancel()
          speechSynthesis.speak(utter)
          const status = document.getElementById('status')
          if (status) status.textContent = 'Spoken by the browser voice (no local voice installed).'
        } else {
          finish()
        }
      }
    })()
  })
}

/* Streamed text arrives in fragments; speak whole sentences as they close. */
function enqueueSpeech(fragment) {
  if (!v('voice')) return
  buffer += fragment
  const parts = buffer.split(/(?<=[.!?؟。…])\s+|\n+/)
  buffer = parts.pop() || ''
  parts.forEach(p => { if (p.trim()) queue.push(p.trim()) })
  pump()
}

function flushSpeech() {
  if (buffer.trim()) queue.push(buffer.trim())
  buffer = ''
  pump()
}

async function pump() {
  if (pumping) return
  pumping = true
  while (queue.length) {
    const next = queue.shift()
    await speak(next)
    if (!queue.length) break
  }
  pumping = false
}

$('preview').onclick = () => speak(v('voice').startsWith('ar') ? 'أهلا بك، كيف كان يومك؟' : 'Hi, I’m ' + nameOf() + '. What was the best part of your day?')
$('stop').onclick = () => { stopAudio(); $('status').textContent = '' }
document.addEventListener('keydown', e => { if (e.key === 'Escape') stopAudio() })

function cancelMic() {
  recordId++
  if (recorder && recorder.state === 'recording') recorder.stop()
}

/* Recording while they speak interrupts them: barge-in, the way a person would. */
$('mic').onclick = async () => {
  if (recorder && recorder.state === 'recording') { recorder.stop(); return }
  stopAudio()
  const id = ++recordId
  let stream
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    if (id !== recordId) { stream.getTracks().forEach(t => t.stop()); return }
    const chunks = [], r = recorder = new MediaRecorder(stream)
    const timeout = setTimeout(() => { if (r.state === 'recording') r.stop() }, 30000)
    r.ondataavailable = e => chunks.push(e.data)
    r.onstop = async () => {
      clearTimeout(timeout)
      stream.getTracks().forEach(t => t.stop())
      $('mic').textContent = ''
      $('mic').classList.remove('rec')
      $('mic').setAttribute('aria-pressed', 'false')
      if (id !== recordId) return
      $('status').textContent = 'Listening…'
      try {
        const started = performance.now()
        const response = await fetch('/listen/' + v('lang').slice(0, 2), { method: 'POST', body: new Blob(chunks) })
        if (!response.ok) throw Error()
        const heard = await response.json()
        if (id !== recordId) return
        const round = Math.round(performance.now() - started)
        const heardBy = `heard by ${heard.engine || 'speech to text'} in ${heard.ms || round} ms`
        if (!heard.text) { $('status').textContent = 'Nothing was heard. Try again.'; return }
        // Hands-free is a spoken turn: what you said is sent, and the answer is read
        // back. Otherwise the transcript is a draft you edit, as before.
        if ($('hands') && $('hands').checked) {
          $('status').textContent = heardBy + ' · sent'
          window.sayTurn(heard.text)
        } else {
          $('msg').value = heard.text.slice(0, 1400)
          $('status').textContent = heardBy + ' · review your draft before sending.'
          $('msg').focus()
        }
      } catch { if (id === recordId) $('status').textContent = 'Transcription failed.' }
    }
    r.start()
    $('mic').classList.add('rec')
    $('mic').setAttribute('aria-pressed', 'true')
    $('status').textContent = 'Recording, up to 30 seconds. Tap the mic again to stop.'
  } catch {
    if (stream) stream.getTracks().forEach(t => t.stop())
    $('status').textContent = 'Microphone unavailable. Check browser permissions.'
  }
}

window.addEventListener('pagehide', () => { cancelMic(); stopAudio() })
