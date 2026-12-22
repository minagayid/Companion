/* The 2D presence: a portrait drawn from the Look settings.
   Always available, so the stage never depends on a downloaded rig. */
const $=id=>document.getElementById(id),v=id=>$(id).value,nameOf=()=>v('nick').trim()||'Alex'
const fields=[...document.querySelectorAll('section input, section select')]
  .filter(e=>!['msg','voice','read','checkin','fact','lang'].includes(e.id))
try{const saved=JSON.parse(localStorage.companion);fields.forEach(e=>{if(saved[e.id]!=null)e.value=saved[e.id]})}catch{}

$('flora').innerHTML=Array.from({length:44},(_,i)=>
  '<g transform="translate('+(i%2?430-i*3:i*3)+' '+(529+i*37%128)+') rotate('+(i*53%70-35)+')">'+
  '<ellipse rx="9" ry="40" fill="'+['#18251f','#1d2c22','#243026'][i%3]+'"/>'+
  '<circle cy="-36" r="5" fill="'+(i%3?'#3a3222':'#4a3324')+'"/></g>').join('')

function draw(){
  const male=v('gender')==='Male',skin=v('skin'),base=v('base'),hair=v('hair'),dye=v('styleDye'),
    shirt=v('shirt'),pants=v('pants'),extra=v('extra'),top=v('topwear'),legs=v('bottom'),
    width=v('build')/100
  const tag=$('tag');if(tag)tag.textContent=nameOf()+' · '+v('mood')
  const chatname=$('chatname');if(chatname)chatname.textContent=nameOf()
  $('facialLabel').hidden=!male
  const cm=$('cm');if(cm)cm.value=v('height')+' cm'
  const pair=f=>[1,-1].map(i=>`<g transform="scale(${i} 1)">${f}</g>`).join('')
  $('portrait').innerHTML=`<defs>
    <linearGradient id="haircolor" x2="0" y2="1"><stop offset="45%" stop-color="${dye==='Full color'?v('dye'):base}"/><stop offset="100%" stop-color="${dye==='Natural'?base:v('dye')}"/></linearGradient>
    <radialGradient id="floorglow" cx=".5" cy=".5"><stop offset="0" stop-color="#f0a35e" stop-opacity=".18"/><stop offset="1" stop-color="#f0a35e" stop-opacity="0"/></radialGradient></defs>
  <ellipse cx="215" cy="566" rx="150" ry="26" fill="url(#floorglow)"/>
  <ellipse cx="215" cy="565" rx="104" ry="13" fill="#000" opacity=".5"/>
  <g transform="translate(215 565) scale(${.87+width*.13} ${v('height')/210}) translate(0 -560)" fill="${skin}">
  ${['Waves','Bob'].includes(hair)?`<rect x="-66" y="34" width="132" height="${hair==='Bob'?138:212}" rx="60" fill="url(#haircolor)"/>`:''}
  <g transform="scale(${width} 1)">
  ${pair(`<path d="M0 310H62L45 535H17L7 382Z"/><path fill="${pants}" d="M-1 302H63L${legs==='Trousers'?'52 514H12L4 361':'63 399H6L2 368'}Z"/>
  <path fill="${v('sole')}" d="M13 ${v('shoe')==='Boots'?476:523}H49V534Q77 538 71 558H12Z"/><path stroke="#253036" stroke-width="5" d="M12 557H72"/>
  <rect x="77" y="290" width="23" height="65" rx="12"/>
  <path fill="${shirt}" d="M43 179Q79 177 89 213L105 316L73 322L51 233Z"/>`)}
  ${legs==='Skirt'?`<path fill="${pants}" d="M-55 305H55L87 452H-87Z"/>`:''}
  <path fill="${shirt}" d="M-66 329L-58 248L-${male?78:65} 192Q0 145 ${male?78:65} 192L58 248L66 329Z"/>
  ${top==='Cardigan'?'<path fill="#ffeed6" d="M-35 175L-19 329H19L35 175Z"/><path fill="none" stroke="#0002" stroke-width="8" d="M-39 179L-23 327M39 179L23 327"/>':top==='Striped'?'<path stroke="#fff9" stroke-width="13" d="M-60 219H60M-59 250H59M-60 281H60M-63 312H63"/>':''}
  <path d="M-21 135H21V177Q0 207 -21 177Z"/><path fill="#52202844" d="M-21 142H21V163L-21 176Z"/></g>
  <g transform="scale(${male?1.07:1} 1)">
  ${pair('<ellipse cx="51" cy="111" rx="11" ry="16"/>')}
  <path d="M-53 96Q-56 37 0 36Q56 37 53 96L48 130Q${male?'42 155 15 161H-15Q-42 155':'0 193 -48 130'} ${male?'-48 130':''}Z"/>
  ${extra==='Beard'?`<path fill="${base}" d="M-51 108Q0 166 51 108Q45 169 0 166Q-45 169 -51 108Z"/>`:''}
  <g class="eyes">${pair(`<ellipse cx="23" cy="102" rx="13" ry="10" fill="white"/><circle cx="22" cy="102" r="9" fill="${v('eye')}"/><circle cx="22" cy="102" r="5" fill="#201f2e"/><circle cx="19" cy="99" r="2.5" fill="white"/><path d="M10 101Q20 85 38 98" stroke="#322230" stroke-width="3" fill="none"/>`)}</g>
  ${pair(`<path stroke="${base}" stroke-linecap="round" stroke-width="${male?6:4}" fill="none" d="M11 83Q24 76 36 83"/><ellipse fill="#df524c44" cx="34" cy="119" rx="11" ry="6"/>
  ${extra==='Freckles'?'<circle cx="26" cy="117" r="2" fill="#873a27"/><circle cx="34" cy="122" r="2" fill="#873a27"/>':extra==='Gold hoops'?'<circle cx="56" cy="133" r="10" fill="none" stroke="#ffdc72" stroke-width="4"/>':''}`)}
  <path fill="none" stroke="#63273988" stroke-width="3" d="M0 108L-4 119L2 120"/>
  <path fill="${v('mood')==='Enthusiastic'?'#fff':'none'}" stroke="#722f39" stroke-width="3" stroke-linecap="round" d="M-13 133Q0 ${v('mood')==='Quiet'?137:146} 14 ${v('mood')==='Playful'?127:133}"/>
  ${v('specs')==='None'?'':`<g stroke="#32273a" stroke-width="3" fill="none">${pair(`<rect x="4" y="86" width="40" height="33" rx="${v('specs')==='Round'?18:5}"/>`)}<path d="M-4 99H4"/></g>`}
  <g fill="url(#haircolor)">${hair==='Bun'?'<circle cy="38" r="34"/>':''}
  ${hair==='Shaved'?'':`<path d="M-54 107C-85 5 73 -13 56 104Q34 89 28 57Q-5 85 -45 77Z"/>`}
  ${hair==='Waves'?pair('<path d="M44 58Q85 82 64 146T84 232Q30 222 46 152T44 58"/>'):''}</g></g></g>`
  window.refreshAvatar?.()
  try{localStorage.companion=JSON.stringify(Object.fromEntries(fields.map(e=>[e.id,e.value])))}
  catch{const s=$('status');if(s)s.textContent='Preferences could not be saved.'}
}
fields.forEach(e=>e.oninput=draw)
draw()
window.drawPortrait=draw
