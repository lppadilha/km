async function resolveMapPin(value){
   try{
    if(location.hostname==='appassets.androidplatform.net'){
     value=storeLocation(await androidDiary.resolvePin(value.short))
     if(value?.short)value=null
    }else{
     const response=await fetch('/api/store-pin',{method:'POST',headers:{'Content-Type':'application/json','X-Store-Pin':'1'},body:JSON.stringify({link:value.short})})
     value=response.ok?await response.json():null
    }
   }catch{value=null}
 return value
}
let leafletReady
function loadLeaflet(){
 if(typeof L!=='undefined')return Promise.resolve()
 return leafletReady??=new Promise((resolve,reject)=>{
  const script=document.createElement('script')
  script.src='leaflet.js'
  script.onload=()=>resolve()
  script.onerror=()=>{script.remove();leafletReady=null;reject()}
  document.head.append(script)
 })
}
function locationMap(box,hint){
 let map
   map=L.map(box,{attributionControl:false,scrollWheelZoom:false,maxZoom:20}).setView([-14,-51],3)
   L.control.attribution({prefix:false}).addTo(map)
   L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxNativeZoom:19,maxZoom:20,attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'}).addTo(map)
    .on('tileerror',()=>hint.textContent='Mapa indisponível. Confira sua conexão.')
 return map
}
function locationMarker(map,selected,title){
return L.marker(selected,{draggable:true,title:title,icon:L.divIcon({html:'<div class="storePin"></div>',className:'',iconSize:[28,34],iconAnchor:[14,34]})}).addTo(map)
}
const storeFence=(()=>{
 const el=id=>document.getElementById(id)
 const toggle=el('storeEnabled'),editor=el('storeEditor'),coords=el('storeCoords')
 const hint=el('storeHint'),state=el('storeState'),save=el('storeSave'),box=el('storeMap')
 const permissions=el('storePermissions')
 function valid(p){
  return Number.isFinite(p?.lat)&&Math.abs(p.lat)<=90&&Number.isFinite(p?.lng)&&Math.abs(p.lng)<=180
 }
 let point,dirty=false,locked=false
 try{point=JSON.parse(localStorage.getItem('storePoint'))}catch{}
 if(!valid(point))point=null
 function refreshSave(){
  save.disabled=locked||!dirty||!valid(selected)
 }
 let start=0,send,map,pin,circle,revision=0,selected,sequence=0
 const radius=el('storeRadius')
 const snapRadius=value=>Number.isFinite(value)?Math.min(200,Math.max(50,Math.round(value/50)*50)):150
 if(point)point.radius=snapRadius(point.radius)
 radius.value=point?.radius??150
 function showRadius(){
  el('radiusValue').textContent=radius.value+' m'
  el('radiusHelp').hidden=+radius.value>=100
 }
 function frame(){
  map.fitBounds(circle.getBounds(),{padding:[12,12],animate:false,maxZoom:19})
 }
 function releaseCoords(){
  if(document.activeElement===coords)coords.blur()
 }
 radius.onpointerdown=releaseCoords
 radius.oninput=()=>{
  releaseCoords()
  radius.value=snapRadius(+radius.value)
  showRadius()
  if(circle){
   circle.setRadius(+radius.value)
   frame()
  }
  if(selected){
   dirty=true;refreshSave()
   hint.textContent='Salve para aplicar o novo raio.'
  }
 }
 showRadius()
 toggle.checked=localStorage.returnAlerts==='1'
 const clientAlerts=el('clientAlerts')
 clientAlerts.checked=localStorage.clientAlerts==='1'
 clientAlerts.onchange=()=>{
  localStorage.clientAlerts=clientAlerts.checked?'1':'0'
  androidDiary.refreshClientAlerts()
  sync()
 }
 async function sync(){
  const n=++sequence
  const enabled=toggle.checked||clientAlerts.checked
  state.hidden=!enabled
  permissions.hidden=!enabled||!send
  el('storePermissionHelp').hidden=permissions.hidden
  if(!send){state.textContent='Os avisos de chegada funcionam no aplicativo Android.';return}
  const active=toggle.checked&&point?start:0
  try{
   const result=await send('fence',{start:active,lat:point?.lat,lng:point?.lng,radius:point?.radius??150})
   if(n!==sequence)return
   state.textContent=!toggle.checked?'':!point?'Salve um ponto em Localização da loja para ativar o retorno.':({idle:'Cerca desligada. Só será usada com uma rota aberta.',active:'Cerca ativa nesta rota.',permissions:'Autorize localização precisa o tempo todo e notificações nas permissões do app.',off:'Ative a localização do aparelho para receber o aviso.',done:'Retorno já avisado nesta rota.'})[result]||'Não foi possível confirmar a cerca no Android.'
  }catch{if(n===sequence)state.textContent='Sem confirmação do Android. Reabra o app para sincronizar.'}
 }
 permissions.onclick=()=>send('locationSettings').catch(()=>state.textContent='Abra as permissões do app no Android.')

 localStorage.removeItem?.('mapsBrowserKey')
 const format=p=>p.lat+', '+p.lng
 refreshSave()
 if(point)coords.value=format(point)
 function choose(p,move=true){
  if(!valid(p)){
   selected=null
   refreshSave()
   hint.textContent='Selecione um ponto válido no mapa.'
   return
  }
  ++revision
  selected={lat:+p.lat.toFixed(7),lng:+p.lng.toFixed(7)}
  coords.value=format(selected)
  dirty=true;refreshSave()
  hint.textContent=p.approx?'O link indica o centro do mapa. Ajuste o pin antes de salvar.':'Arraste o pin ou toque no mapa para ajustar a entrada da loja.'
  if(!map)return
  if(!pin){
   circle=L.circle(selected,{radius:+radius.value,color:'#3973e8',weight:2,fillOpacity:.11,interactive:false}).addTo(map)
   pin=locationMarker(map,selected,'Entrada da loja')
   pin.on('drag',()=>circle.setLatLng(pin.getLatLng()))
   pin.on('dragend',()=>choose(pin.getLatLng(),false))
  }
  pin.setLatLng(selected)
  circle.setLatLng(selected)
  if(move)frame()
 }
 coords.oninput=async()=>{
  selected=null
  const id=++revision
  dirty=false;refreshSave()
  let value=storeLocation(coords.value)
  if(value?.short){
   hint.textContent='Abrindo link do Google Maps…'
   value=await resolveMapPin(value)
   if(id!==revision)return
  }
  if(value){
   const raw=coords.value
   choose(value)
   if(!raw.trim().startsWith('https:'))coords.value=raw
  }
  else hint.textContent='Cole latitude e longitude ou um link de pin do Google Maps. Se o link não abrir, copie as coordenadas.'
 }
 let loading=false
 async function loadMap(){
  if(loading)return
  loading=true
  try{await loadLeaflet()}
  catch{hint.textContent='Mapa indisponível. Confira sua conexão.';return}
  finally{loading=false}
  if(el('prefsPage').open)display()
 }
 function display(){
  if(editor.hidden)return
  if(typeof L==='undefined'){
   if(el('prefsPage').open)loadMap()
   return
  }
  if(!map){
   map=locationMap(box,hint)
   map.on('click',e=>choose(e.latlng,false))
   if(selected)choose(selected)
   else if(point&&coords.value.trim()===format(point)){choose(point);dirty=false;refreshSave();hint.textContent='Localização salva. Arraste o pin para ajustar.'}
   else hint.textContent='Cole um ponto do Google Maps ou toque no mapa.'
  }
  requestAnimationFrame(()=>map.invalidateSize())
 }
 toggle.onchange=()=>{
  localStorage.returnAlerts=toggle.checked?'1':'0'
  sync()
 }
 save.onclick=()=>{
  if(locked||!dirty||!valid(selected))return
  point={...selected,radius:+radius.value}
  localStorage.storePoint=JSON.stringify(point)
  dirty=false;refreshSave()
  hint.textContent='Localização salva com raio de '+point.radius+' m.'
  sync()
  el('prefsPage').close()
 }
 new MutationObserver(()=>{if(el('prefsPage').open)display()}).observe(el('prefsPage'),{attributes:true,attributeFilter:['open']})
 sync()
 return {sync,lock(value){locked=value;refreshSave()},route(value,call,supported){
  start=value
  if(supported)send=call
  sync()
 }}
})()
