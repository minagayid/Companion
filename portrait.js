/* The 2D presence: one drawn portrait, built from the Look settings.
   Screen-print logic, not rendered logic: flat inks, one shadow side, no
   gradients, no outline round the whole figure. It is a drawing of a person,
   so it can be beautiful at any size, and it always works without a download. */
const $ = id => document.getElementById(id), v = id => $(id).value
const nameOf = () => v('nick').trim() || 'Alex'
const fields = [...document.querySelectorAll('section input, section select')]
  .filter(e => !['msg', 'voice', 'read', 'checkin', 'fact', 'lang'].includes(e.id))
try { const saved = JSON.parse(localStorage.companion); fields.forEach(e => { if (saved[e.id] != null) e.value = saved[e.id] }) } catch {}

/* ── ink maths ──────────────────────────────────────────── */
const hex = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255] }
const rgb = a => '#' + a.map(x => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('')
const mix = (a, b, t) => { const A = hex(a), B = hex(b); return rgb(A.map((x, i) => x + (B[i] - x) * t)) }
const dark = (c, t) => mix(c, '#140e0a', t)
const lift = (c, t) => mix(c, '#fff6ea', t)
const INK = '#141110'

function draw () {
  const male = v('gender') === 'Male', hair = v('hair'), dye = v('styleDye')
  const skin = v('skin'), eye = v('eye'), shirt = v('shirt'), top = v('topwear'), extra = v('extra')
  const base = v('base'), dyeColor = v('dye')
  const build = v('build') / 100, mood = v('mood')
  const hairInk = dye === 'Full color' ? dyeColor : base
  const hairDark = dark(hairInk, .55), hairLift = lift(hairInk, dye === 'Natural' ? .3 : .18)
  const skinShade = dark(skin, .38), skinDeep = dark(skin, .62), skinLift = lift(skin, .16)
  const lip = mix(skin, '#7d3535', .5), lipDark = mix(skin, '#5c2226', .62)
  const cloth = shirt, clothDark = dark(shirt, .42), clothLift = lift(shirt, .1)
  const jaw = male ? 1.1 : 1                       // a wider jaw reads as male before any beard
  const w = .94 + build * .08

  const tag = $('tag'); if (tag) tag.textContent = nameOf() + ' · ' + mood
  const chatname = $('chatname'); if (chatname) chatname.textContent = nameOf()
  $('facialLabel').hidden = !male
  const cm = $('cm'); if (cm) cm.value = v('height') + ' cm'

  /* head: an egg, narrower at the chin, wider at the temples */
  const head = `M180 46C216 46 246 76 246 124C246 150 243 172 ${male ? 238 : 236} 190C226 212 204 226 180 226C156 226 134 212 ${male ? 122 : 124} 190C117 172 114 150 114 124C114 76 144 46 180 46Z`

  /* hair behind the head: one mass, wide enough that it reads as hair and not
     as two straps hanging beside the face */
  const back = {
    Waves: `<path fill="${hairInk}" d="M180 38C116 38 90 92 97 152C104 214 88 280 76 340C74 348 92 352 98 344C124 300 136 250 138 200C140 168 152 146 180 146C208 146 220 168 222 200C224 250 236 300 262 344C268 352 286 348 284 340C272 280 256 214 263 152C270 92 244 38 180 38Z"/>`,
    Bob: `<path fill="${hairInk}" d="M180 38C116 38 90 92 97 152C101 186 100 220 96 250C95 262 114 264 118 252C126 220 130 186 132 168C136 150 152 142 180 142C208 142 224 150 228 168C230 186 234 220 242 252C246 264 265 262 264 250C260 220 259 186 263 152C270 92 244 38 180 38Z"/>`,
    Bun: `<circle cx="180" cy="34" r="27" fill="${hairInk}"/><path fill="${hairInk}" d="M180 40C120 40 94 94 100 152C105 190 102 220 98 246C97 258 116 260 120 248C128 214 132 184 134 166C138 150 152 142 180 142C208 142 222 150 226 166C228 184 232 214 240 248C244 260 263 258 262 246C258 220 255 190 260 152C266 94 240 40 180 40Z"/>`,
    Crop: `<path fill="${hairInk}" d="M114 130C114 78 144 46 180 46C216 46 246 78 246 130C232 106 210 94 180 94C150 94 128 106 114 130Z"/>`,
    Shaved: `<path fill="${hairDark}" opacity=".45" d="M114 130C114 78 144 46 180 46C216 46 246 78 246 130C242 100 218 78 180 78C142 78 118 100 114 130Z"/>`
  }[hair] || ''

  /* hair in front: the fringe, which is where a hairstyle actually reads */
  const fringe = {
    Waves: `<path fill="${hairInk}" d="M112 132C110 76 144 44 182 44C218 44 246 74 246 116C236 96 218 86 200 88C186 112 160 126 132 128C124 129 117 130 112 132Z"/>`,
    Bob: `<path fill="${hairInk}" d="M114 128C114 78 144 46 181 46C216 46 244 72 246 112C230 88 206 80 180 80C154 80 130 88 114 112Z"/>`,
    Bun: `<path fill="${hairInk}" d="M114 128C114 78 144 46 181 46C216 46 244 72 246 112C230 88 206 80 180 80C154 80 130 88 114 112Z"/>`,
    Crop: `<path fill="${hairInk}" d="M115 128C115 80 144 48 180 48C216 48 245 80 245 128C236 106 210 96 180 96C150 96 124 106 115 128Z"/>`,
    Shaved: `<path fill="${hairDark}" opacity=".35" d="M116 126C116 82 146 50 180 50C214 50 244 82 244 126C240 102 214 82 180 82C146 82 120 102 116 126Z"/>`
  }[hair] || ''

  const beard = male && v('facial') !== 'Clean'
    ? `<path fill="${hairInk}" opacity="${v('facial') === 'Stubble' ? .38 : .9}" d="M124 178C128 208 150 228 180 228C210 228 232 208 236 178C230 206 208 220 180 220C152 220 130 206 124 178Z"/>`
    : ''

  const specs = v('specs') === 'None' ? '' :
    `<g fill="none" stroke="${INK}" stroke-width="2.1" opacity=".8">
      <rect x="132" y="140" width="36" height="${v('specs') === 'Round' ? 28 : 24}" rx="${v('specs') === 'Round' ? 14 : 4}"/>
      <rect x="192" y="140" width="36" height="${v('specs') === 'Round' ? 28 : 24}" rx="${v('specs') === 'Round' ? 14 : 4}"/>
      <path d="M168 150H192"/>
    </g>`

  const hoops = extra === 'Gold hoops'
    ? `<circle cx="112" cy="172" r="9" fill="none" stroke="#e6b667" stroke-width="3"/><circle cx="248" cy="172" r="9" fill="none" stroke="#e6b667" stroke-width="3"/>` : ''

  const freckles = extra === 'Freckles'
    ? [[152, 172], [160, 179], [148, 180], [206, 172], [214, 179], [200, 180]]
      .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.6" fill="${mix(skin, '#8a4a2a', .45)}" opacity=".5"/>`).join('') : ''

  /* eyes: an almond, a dark iris, one highlight. The far eye is quieter. */
  const eyeShape = (x, quiet) => `
    <path fill="#f4ece0" d="M${x - 14} 150C${x - 8} 143 ${x + 8} 143 ${x + 14} 150C${x + 8} 157 ${x - 8} 157 ${x - 14} 150Z"/>
    <circle cx="${x + .5}" cy="150" r="5.4" fill="${mix(eye, '#1a1410', .6)}"/>
    <circle cx="${x + .5}" cy="150" r="2.3" fill="${INK}"/>
    <circle cx="${x - 1.3}" cy="148.2" r="1.3" fill="#fff8ec" opacity=".9"/>
    <path fill="none" stroke="${INK}" stroke-width="${quiet ? 1.3 : 1.8}" stroke-linecap="round" opacity="${quiet ? .5 : .8}"
      d="M${x - 14} 150C${x - 8} 144 ${x + 8} 144 ${x + 14} 150"/>`

  const brows = (x, l) => `<path fill="none" stroke="${hairDark}" stroke-width="2.6" stroke-linecap="round"
      d="M${x - 15} ${134 + l}C${x - 7} ${129 + l} ${x + 7} ${129 + l} ${x + 15} ${135 + l}"/>`

  const smile = mood === 'Quiet' ? -1 : mood === 'Playful' ? 2.4 : mood === 'Enthusiastic' ? 3.2 : 1.2
  const mouth = `
    <path fill="${lip}" d="M164 194C170 187 175 187 180 191C185 187 190 187 196 194C188 198 172 198 164 194Z"/>
    <path fill="${lipDark}" opacity=".5" d="M164 194C172 198 188 198 196 194C188 200 172 200 164 194Z"/>
    <path fill="none" stroke="${INK}" stroke-width="1.2" opacity=".4" stroke-linecap="round"
      d="M166 194C173 19${3 + smile} 187 19${3 + smile} 194 194"/>`

  const nose = `<path fill="none" stroke="${skinDeep}" stroke-width="2" stroke-linecap="round" opacity=".32"
      d="M176 160C172 172 174 180 181 180"/>
      <circle cx="172" cy="181" r="1.4" fill="${skinDeep}" opacity=".4"/><circle cx="189" cy="181" r="1.4" fill="${skinDeep}" opacity=".4"/>`

  $('portrait').innerHTML = `<defs>
    <clipPath id="headClip"><path d="${head}"/></clipPath>
    <linearGradient id="bodyFade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${cloth}"/><stop offset="1" stop-color="${clothDark}"/>
    </linearGradient>
  </defs>
  <g transform="translate(180 0) scale(${w} 1) translate(-180 0)">
    <path fill="url(#bodyFade)" d="M-70 440V340C-70 322-40 300 30 288C84 279 130 272 180 272C230 272 276 279 330 288C400 300 430 322 430 340V440Z"/>
    <path fill="${clothLift}" opacity=".12" d="M30 288C84 279 130 272 180 272C230 272 276 279 330 288C300 300 250 308 180 308C110 308 60 300 30 288Z"/>
    ${top === 'Cardigan' ? `<path fill="${lift(cloth, .34)}" opacity=".88" d="M180 322L162 332L170 440H190L198 332Z"/>` : ''}
    ${top === 'Striped' ? `<g opacity=".24" stroke="${lift(cloth, .5)}" stroke-width="7"><path d="M30 380H330M16 412H344"/></g>` : ''}
    <path fill="${skinShade}" d="M150 184H210V286C210 294 150 294 150 286Z"/>
    <path fill="${skin}" d="M154 188H206V282C206 288 154 288 154 282Z"/>
    <path fill="none" stroke="${clothLift}" stroke-width="3" opacity=".5" d="M150 276C166 288 194 288 210 276"/>
    <ellipse cx="113" cy="152" rx="10" ry="16" fill="${skin}"/>
    <ellipse cx="247" cy="152" rx="10" ry="16" fill="${skinShade}"/>
    ${back}
    <path fill="${skin}" d="${head}"/>
    <g clip-path="url(#headClip)">


      <path fill="${skinDeep}" opacity=".22" d="M156 196H204C200 208 192 214 180 214C168 214 160 208 156 196Z"/>
    </g>
    ${freckles}
    ${brows(180 - 30, 0)}${brows(180 + 30, 1)}
    ${eyeShape(180 - 30, false)}${eyeShape(180 + 30, true)}
    ${nose}
    ${mouth}
    ${beard}
    ${fringe}
    ${specs}
    ${hoops}
  </g>`

  window.refreshAvatar?.()
  try { localStorage.companion = JSON.stringify(Object.fromEntries(fields.map(e => [e.id, e.value]))) }
  catch { const s = $('status'); if (s) s.textContent = 'Preferences could not be saved.' }
}
fields.forEach(e => e.oninput = draw)
draw()
window.drawPortrait = draw
