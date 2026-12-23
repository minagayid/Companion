import * as T from './vendor/three.module.min.js'
import {GLTFLoader} from './vendor/GLTFLoader.js'
const el=id=>document.getElementById(id), val=id=>el(id).value
const canvas=el('viewport'), badge=el('badge')
let dirty=true,lastMouth=0
let scene,camera,renderer,model,head,baseRotation,full=false,angle=0,lastX,meshes=[],active=true
/* Three states for the stage: 'none' (the room and the conversation, which is
   the first screen), 'flat' (the drawn portrait) and 'rig' (the 3D mesh). */
let mode='none'
function switchView(next){
 mode=next;dirty=true;active=next==='rig'
 canvas.hidden=next!=='rig'
 const disc=document.getElementById('disc');if(disc)disc.style.display=next==='flat'?'':'none'
 document.body.dataset.face=next
 el('flat').setAttribute('aria-pressed',next==='flat')
 el('view3').setAttribute('aria-pressed',next==='rig')
 el('zoom').hidden=next!=='rig'
 badge.hidden=next!=='rig'
}
el('flat').onclick=()=>switchView(mode==='flat'?'none':'flat')
el('zoom').onclick=()=>{full=!full;el('zoom').textContent=full?'Portrait':'Full body';resize()}
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);lastX=e.clientX}
canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId)){dirty=true;angle+=.012*(e.clientX-lastX);lastX=e.clientX}}
canvas.ondblclick=()=>{angle=0;dirty=true}
function resize(){
 if(!renderer||!canvas.clientWidth)return
 const w=canvas.clientWidth,h=canvas.clientHeight
 renderer.setSize(w,h,false)
 camera.aspect=w/h
 // A portrait, not a product shot: the frame holds the head and shoulders and
 // lets the body fall out of the bottom. Full body steps back to the whole figure.
 const target=full?.98:1.50
 const narrow=Math.min(1,Math.max(.55,camera.aspect/.95))
 const dist=full?Math.max(3.5,1.55/Math.max(.5,camera.aspect)):1.2/narrow
 camera.position.set(0,target,dist)
 camera.lookAt(0,target,0);camera.updateProjectionMatrix()
}
function tint(color){return new T.Color(color)}
// Glasses and earrings follow the head bone, independent of body scale.
const eyewear=new T.Group(),hoops=new T.Group(),bun=new T.Group()
const leather=new T.MeshStandardMaterial({roughness:.62})
const fabric=new T.MeshStandardMaterial({side:T.DoubleSide})
const gold=new T.MeshStandardMaterial({color:0xf4bf68,metalness:.32})
const frameMat=new T.MeshStandardMaterial({color:0x39202a})
const trim=new T.MeshStandardMaterial({color:0xede9dc})
const locks=new T.MeshStandardMaterial()
const boots=[],shoes=[],rims=[]
function part(parent,geo,mat,x,y,z){
 const o=new T.Mesh(geo,mat);o.position.set(x,y,z);parent.add(o);return o
}
const skirt=new T.Group()
function makeWear(){
 const geo=new T.CylinderGeometry(.17,.254,.412,80,16,true)
 const pos=geo.attributes.position
 for(let i=0;i<pos.count;i++){
  const y=pos.getY(i),x=pos.getX(i),z=pos.getZ(i)
  const pleat=1+Math.cos(16*Math.atan2(z,x))*.025*(.206-y)/.412
  pos.setXYZ(i,x*pleat,y,z*.8*pleat)
 }
 geo.computeVertexNormals()
 part(skirt,geo,fabric,0,.82,.025)
 model.add(skirt,eyewear,hoops,bun)
 part(bun,new T.SphereGeometry(.057,28,20),locks,0,1.748,-.072)
 part(eyewear,new T.BoxGeometry(.022,.003,.003),frameMat,0,1.654,.173)
 for(const sign of [-1,1]){
  const shoe=new T.Group();model.add(shoe);shoes.push({sign,shoe})
  const ball=()=>new T.SphereGeometry(1,32,20)
  part(shoe,ball(),leather,0,.041,.087).scale.set(.065,.055,.15)
  part(shoe,ball(),trim,0,.006,.087).scale.set(.067,.021,.151)
  part(shoe,ball(),leather,0,.072,.025).scale.set(.056,.065,.08)
  boots.push(part(shoe,new T.CylinderGeometry(.061,.059,.19,32),leather,0,.155,.019))
  for(const style of ['Square','Round']){
   const pts=[]
   for(let i=0;i<72;i++){
    const a=i*Math.PI/36,edge=t=>Math.sign(t)*Math.abs(t)**(style==='Round'?1:.48)
    pts.push(new T.Vector3(.029*edge(Math.cos(a)),.023*edge(Math.sin(a)),0))
   }
   const rim=part(eyewear,new T.TubeGeometry(new T.CatmullRomCurve3(pts,true),80,.00175,8,true),frameMat,sign*.036,1.65,.172)
   rims.push({rim,style})
  }
  const arm=part(eyewear,new T.BoxGeometry(.003,.003,.135),frameMat,sign*.074,1.658,.106)
  arm.rotation.y=-sign*.15
  part(hoops,new T.TorusGeometry(.016,.0022,12,32),gold,sign*.087,1.589,.046)
 }
 head.attach(eyewear);head.attach(hoops);head.attach(bun)
}
function fitWear(build,male){
 const w=1+(build-1)*.57+(male?.065:0),d=1+(build-1)*.46
 for(const {shoe,sign} of shoes){shoe.position.x=sign*.197*w;shoe.scale.set(w,1,d)}
 boots.forEach(boot=>boot.visible=val('shoe')==='Boots')
 leather.color.set(val('sole'));fabric.color.set(val('pants')).multiplyScalar(.81)
 skirt.visible=val('bottom')==='Skirt';skirt.scale.set(w*(male?1.14:1.045),1,d*1.06)
 eyewear.visible=val('specs')!=='None'
 for(const {style,rim} of rims)rim.visible=val('specs')===style
 hoops.visible=val('extra')==='Gold hoops'
 bun.visible=val('hair')==='Bun'
 locks.color.set(val('styleDye')==='Natural'?val('base'):val('dye'))
}

function update(){
 dirty=true
 if(!model)return
 const male=val('gender')==='Male',build=Number(val('build'))/100,height=Number(val('height'))/178
 fitWear(build,male)
 model.scale.set((.78+.22*build)*(male?1.04:1),height,1)
 model.position.y=full?0:1.65*(1-height)
 for(const obj of meshes){
  const {type,rest,original}=obj.userData
  const mat=obj.material,attr=obj.geometry.attributes.position
  mat.color.copy(original)
  if(type==='body'){mat.color.copy(tint(val('skin'))).multiplyScalar(.97);mat.roughness=.74;mat.metalness=0}
  if(type==='high-poly')mat.color.set(0xffffff)
  if(type==='ponytail01'){
   obj.visible=val('hair')!=='Shaved'
   mat.color.copy(tint(val('styleDye')==='Full color'?val('dye'):val('base'))).multiplyScalar(1.12)
   mat.roughness=.72;mat.metalness=0
  }
  const suit=type.includes('suit')
  if(suit){
   mat.map=null;mat.color.set(0xffffff);mat.roughness=.89
   mat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 garment;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n garment=position;')
    shader.fragmentShader='varying vec3 garment;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
     if(garment.y>1.035){
       // An open front over a light top: narrow, soft-edged, with a shaded seam,
       // not a flat rectangle painted down the chest.
       float x=abs(garment.x);
       float open=1.0-smoothstep(0.028,0.048,x);
       float seam=smoothstep(0.026,0.034,x)*(1.0-smoothstep(0.040,0.052,x));
       float depth=mix(0.88,1.0,smoothstep(1.03,1.46,garment.y));
       if(${val('topwear')==='Cardigan'?'true':'false'})diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.93,0.87,0.77)*depth,open);
       if(${val('topwear')==='Cardigan'?'true':'false'})diffuseColor.rgb*=1.0-0.22*seam;
       if(${val('topwear')==='Striped'?'true':'false'})diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.93,.8,.71),smoothstep(-.06,.06,sin(garment.y*112.0)));
     }`)
   }
   mat.customProgramCacheKey=()=>val('topwear')
  }
  if(!suit&&type!=='high-poly'&&type!=='body'&&type!=='ponytail01')continue
  const colors=new Float32Array(attr.count*3)
  const shirt=tint(val('shirt')),pants=tint(val('pants')),shoe=tint(val('sole'))
  for(let i=0;i<attr.count;i++){
   const x=rest[i*3],y=rest[i*3+1],z=rest[i*3+2]
   let X=x,Y=y,Z=z,c=new T.Color(1,1,1)
   if(type==='high-poly'){
    const iris=Math.hypot(Math.abs(x)-.032,y-1.651)
    if(iris<.008&&z>.139)c.copy(tint(val('eye'))).multiplyScalar(5)
   }else if(type==='ponytail01'){
    if(['Crop','Bob','Bun'].includes(val('hair'))&&y<1.66&&z<0){
      Y=1.66-(1.66-y)*(val('hair')==='Bob'?.54:.12);Z=Math.max(z,-.1)
    }
    if(val('styleDye')==='Dip dye')c.lerp(tint(val('dye')).multiplyScalar(5),Math.max(0,Math.min(1,(1.7-y)*7)))
   }else{
    const body=T.MathUtils.smoothstep(1.55-y,0,.16),shoulder=Math.exp(-Math.pow((y-1.4)/.18,2))
    X*=1+body*((build-1)*.57+(male?.20*shoulder+.065+.14*Math.exp(-Math.pow((y-1.14)/.14,2)):0))
    Z*=1+body*(build-1)*.46
    if(male){
      const jaw=Math.exp(-Math.pow((y-1.56)/.045,2))
      X*=1+.19*jaw
      if(val('facial')!=='Clean'&&type==='body'&&y>1.50&&y<1.63&&z>.058){
       const edge=1.556+Math.abs(x)*.92
       const beard=T.MathUtils.smoothstep(edge-y,-.012,.014)*T.MathUtils.smoothstep(y,1.50,1.54)
       c.lerp(new T.Color(.20,.24,.27),beard*(val('facial')==='Stubble'?.55:.93))
      }
      if(z>.05&&Math.abs(x)<.21)Z-=.041*Math.exp(-Math.pow((y-1.31)/.087,2))
    }
    if(suit){
      c.copy(y>1.02?shirt:pants).multiplyScalar(.81)
      if(val('bottom')==='Shorts'&&y<.64)c.set(0x292c37)
      if(val('bottom')==='Skirt'&&y<.635)c.set(0x34313d)
    }else if(y<.088)c.copy(shoe)
   }
   attr.setXYZ(i,X,Y,Z);c.toArray(colors,3*i)
  }
  attr.needsUpdate=true
  obj.geometry.setAttribute('color',new T.BufferAttribute(colors,3))
  mat.vertexColors=true;mat.needsUpdate=true
 }
}
window.refreshAvatar=update
function frame(time){
 requestAnimationFrame(frame)
 if(!model||!active||document.hidden||time-(frame.last||0)<32)return
 frame.last=time
 const t=time*.001,reduce=matchMedia('(prefers-reduced-motion: reduce)').matches
 const [open,rounded,spread]=window.mouth()
 if(reduce&&!dirty&&!open&&!lastMouth)return
 dirty=false;lastMouth=open
 const mood=val('mood')
 const blink=reduce?0:Math.max(0,1-Math.abs((t%4.7)-.24)*11)
 const smile={Warm:.23,Enthusiastic:.52,Quiet:.04,Playful:.39}[mood]
 const values={eyeBlinkLeft:blink,eyeBlinkRight:blink,mouthSmileLeft:smile,mouthSmileRight:smile,
  browInnerUp:mood==='Quiet'?.2:.06,viseme_aa:open*.65,viseme_O:rounded*.6,viseme_E:spread*.52,mouthPucker:rounded*.29}
 for(const mesh of meshes)if(mesh.morphTargetDictionary){
  for(const [key,value] of Object.entries(values)){
   const i=mesh.morphTargetDictionary[key]
   if(i!==undefined)mesh.morphTargetInfluences[i]=value
  }
 }
 const presence=document.body.dataset.presence||'idle'
 if(head&&!reduce){
  head.quaternion.copy(baseRotation)
  head.rotateY(Math.sin(t*.69)*.048+(presence==='thinking'?.055:0))
  head.rotateX(Math.sin(t*1.4)*.018+.035*open+(presence==='thinking'?-.045:0))
  head.rotateZ((mood==='Playful'?.11:.025)*Math.sin(t*.7)+(presence==='listening'?.06:0))
 }
 // Breathing: small enough to feel alive, not enough to notice as animation.
 model.position.y=(full?0:1.65*(1-Number(val('height'))/178))+(reduce?0:Math.sin(t*.9)*.006)
 model.rotation.y=angle
 renderer.render(scene,camera)
}
// The drawn portrait is the default surface. The rig is a click away, and its
// 16 MB mesh is only fetched when someone actually asks for 3D.
let rigReady=false
async function ensureRig(){
 if(rigReady)return true
 renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.8))
 renderer.toneMapping=T.ACESFilmicToneMapping
 renderer.toneMappingExposure=1.1
 scene=new T.Scene();camera=new T.PerspectiveCamera(30,1,.02,10)
 new ResizeObserver(()=>{resize();if(model)update()}).observe(canvas)
 el('zoom').addEventListener('click',update)
 // One lamp at the shoulder, one cool edge behind: the unlit side falls into the
 // room, which is what makes a portrait read as a person and not a mannequin.
 const key=new T.DirectionalLight(0xffd0a0,4.2);key.position.set(-2.6,2.0,1.6)
 const rim=new T.DirectionalLight(0x8fb0d8,2.6);rim.position.set(2.2,1.4,-2.0)
 const back=new T.DirectionalLight(0xffc99a,.6);back.position.set(.4,2.1,-2.6)
 const fill=new T.HemisphereLight(0x1b1813,0x000000,.12)
 scene.add(key,rim,back,fill)
 model=(await new GLTFLoader().loadAsync('./mpfb.glb')).scene
 model.traverse(obj=>{
  if(obj.name==='Head'){head=obj;baseRotation=obj.quaternion.clone()}
  if(!obj.isMesh)return
  meshes.push(obj)
  obj.frustumCulled=false
  const type=obj.material.name.split('.').pop()
  Object.assign(obj.userData,{type,rest:Float32Array.from({length:obj.geometry.attributes.position.count*3},(_,i)=>obj.geometry.attributes.position.getComponent(Math.floor(i/3),i%3)),original:obj.material.color.clone()})
 })
 scene.add(model);model.updateMatrixWorld(true)
 for(const [side,turn] of [['LeftArm',-.60],['RightArm',.60]]){
  const bone=model.getObjectByName(side)
  if(!bone)continue
  const parent=bone.parent.getWorldQuaternion(new T.Quaternion())
  const spin=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),turn)
  bone.quaternion.premultiply(parent.clone().invert().multiply(spin).multiply(parent))
 }
 document.body.dataset.rig='present'
 rigReady=true
 makeWear();update();resize()
 renderer.render(scene,camera);badge.textContent=''
 requestAnimationFrame(frame)
 return true
}
el('view3').onclick=async()=>{
 if(!rigReady){
  el('view3').textContent='Loading'
  try{ await ensureRig() }catch(err){
   console.error(err)
   // No rig in the folder: the drawn presence is the product, not an error screen.
   document.body.dataset.rig='absent'
   el('view3').hidden=true
   el('view3').textContent='3D'
   switchView('none')
   return
  }
  el('view3').textContent='3D'
 }
 switchView(mode==='rig'?'none':'rig')
}
// Start with no figure at all: the room, the name and the talk.
switchView('none')