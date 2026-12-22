let audio,source,serial=0,recorder,recordId=0
window.mouth=()=>[0,0,0]
function loadVoices(info){
 const names={lessac:'Lessac · English',ryan:'Ryan · English',kareem:'Kareem · Arabic'}
 $('voice').replaceChildren(...info.voices.map(key=>new Option(names[key.split('-')[1]]||key,key)))
 try{$('voice').value=localStorage.companionVoice||info.voices.find(x=>x.includes('lessac'))||info.voices[0]}catch{}
 if($('voice').selectedIndex<0)$('voice').selectedIndex=0
 $('voice').onchange=()=>{localStorage.companionVoice=v('voice')}
 $('mic').disabled=!info.mic
 if(!info.voices.length)$('status').textContent='Run setup.py to add local voices.'
}
function stopAudio(){
 serial++
 if(source){source.onended=null;source.stop();source=null}
 window.mouth=()=>[0,0,0]
}
async function speak(text){
 stopAudio()
 if(!v('voice')){$('status').textContent='No local voices installed.';return}
 const ticket=serial
 try{
 audio??=new AudioContext()
 await audio.resume()
 $('status').textContent='Preparing local speech…'
 const prefix=/[ء-ي]/.test(text)?'ar':'en'
 const voice=v('voice').startsWith(prefix)?v('voice'):Array.from($('voice').options).find(o=>o.value.startsWith(prefix))?.value||v('voice')
 const response=await fetch('/speak',{method:'POST',body:JSON.stringify({voice,tone:v('tone'),mood:v('mood'),text})})
 if(!response.ok)throw Error()
 const wave=await audio.decodeAudioData(await response.arrayBuffer())
 if(ticket!==serial)return
 source=audio.createBufferSource()
 source.buffer=wave
 source.playbackRate.value={Deep:.87,Bright:1.09,Soft:.97,Natural:1}[v('tone')]
 const analyser=audio.createAnalyser()
 analyser.fftSize=1024;analyser.smoothingTimeConstant=.45
 source.connect(analyser);analyser.connect(audio.destination)
 const bins=new Uint8Array(analyser.frequencyBinCount),bytes=new Float32Array(1024)
 // Estimate open, rounded and spread shapes directly from the playing sample.
 window.mouth=()=>{
   analyser.getFloatTimeDomainData(bytes);analyser.getByteFrequencyData(bins)
   const rms=Math.sqrt(bytes.reduce((n,b)=>n+b*b,0)/bytes.length)
   const band=(a,b)=>Math.max(...bins.slice(Math.floor(a*1024/audio.sampleRate),Math.ceil(b*1024/audio.sampleRate)))
   const open=Math.min(.95,Math.max(0,(rms-.006)*8))
   const round=Math.min(1,Math.max(0,(band(200,850)-band(1400,3300))/85))
   return [open,open*round,open*(1-round)]
 }
 source.onended=()=>{source=null;window.mouth=()=>[0,0,0]}
 source.start();$('status').textContent=''
 }catch{if(serial===ticket)$('status').textContent='Audio unavailable. Check local voice files and browser playback.'}
}
$('preview').onclick=()=>speak(v('voice').startsWith('ar')?'أهلا بك، كيف كان يومك؟':'Hi, I’m '+nameOf()+'. What was the best part of your day?')
$('stop').onclick=$('silence').onclick=()=>{stopAudio();$('status').textContent=''}
function cancelMic(){recordId++;if(recorder?.state==='recording')recorder.stop()}
$('mic').onclick=async()=>{
 if(recorder?.state==='recording'){recorder.stop();return}
 stopAudio()
 const id=++recordId
 let stream
 try{
 stream=await navigator.mediaDevices.getUserMedia({audio:true})
 if(id!==recordId){stream.getTracks().forEach(t=>t.stop());return}
 const chunks=[],r=recorder=new MediaRecorder(stream)
 const timeout=setTimeout(()=>{if(r.state==='recording')r.stop()},30000)
 r.ondataavailable=e=>chunks.push(e.data)
 r.onstop=async()=>{
  clearTimeout(timeout);stream.getTracks().forEach(t=>t.stop());$('mic').textContent='Mic'
  if(id!==recordId)return
  $('status').textContent='Transcribing on this computer…'
  try{
   const response=await fetch('/listen/'+v('lang').slice(0,2),{method:'POST',body:new Blob(chunks)})
   if(!response.ok)throw Error()
   const draft=await response.json()
   if(id===recordId){$('msg').value=draft.text.slice(0,1400);$('status').textContent='Review your draft before sending.'}
  }catch{if(id===recordId)$('status').textContent='Local transcription failed.'}
 }
 r.start();$('mic').textContent='Stop';$('status').textContent='Recording for up to 30 seconds. Tap Stop when done.'
 }catch{stream?.getTracks().forEach(t=>t.stop());$('status').textContent='Microphone unavailable. Check browser permissions.'}
}

window.addEventListener('pagehide',()=>{cancelMic();stopAudio()})
