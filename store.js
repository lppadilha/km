;(()=>{
 const el=id=>document.getElementById(id)
 const dialog=el('storeDialog'), address=el('shopAddress'), radius=el('shopRadius')
 const toggle=el('shopEnabled'), hint=el('shopHint'), test=el('shopTest')
 const fromShortcut=new URLSearchParams(location.hash.slice(1)).get('shortcut')==='1'
 const position=new URLSearchParams(location.hash.slice(1)).get('position')
 const token=new URLSearchParams(location.hash.slice(1)).get('fence')
 if(token && /^[a-f0-9-]{36}$/.test(token)){
  sessionStorage.setItem('storeKey',token)
  history.replaceState(history.state,'',location.pathname+location.search)
 }
 const key=sessionStorage.apkLaunch==='1' && sessionStorage.storeKey
 const read=()=>JSON.parse(localStorage.getItem('fiorinoStore')||'null')
 function summary(){
  const shop=read()
  el('storeSummary').textContent=shop ? [shop.address||'Ponto marcado',shop.radius+' m',shop.enabled?'Aviso solicitado':'Aviso desligado'].join(' · ') : 'Marque no mapa e configure o aviso de retorno'
 }
 summary()
 function native(action,point){
  if(!key)return notice('Abra o aplicativo Android atualizado para usar a cerca.')
  const params=new URLSearchParams({action,key})
  if(action==='start')for(const field of ['lat','lng','radius'])params.set(field,point[field])
  const link=document.createElement('a')
  link.href='intent://cerca?'+params+'#Intent;scheme=fiorinokm;package=br.local.fiorino.hibrido;end'
  const attempt=request
  let left=false
  function hide(){if(document.hidden)left=true}
  document.addEventListener('visibilitychange',hide)
  link.click()
  setTimeout(()=>{
   document.removeEventListener('visibilitychange',hide)
   if(!left && !document.hidden){
    if(action==='locate'){
     if(dialog.open && attempt===request)status.textContent='Sem confirmação de abertura do GPS. '+shortcutHelp()
     return
    }
    const msg='Se o Android não abriu, toque em Configurações → Localização da loja para tentar novamente.'
    if(dialog.open)hint.textContent=msg
    else notice(msg)
   }
  },2500)
 }
 window.routeFence=diary=>{
  if(diary.testMode)return
  const shop=read()
  if(shop?.enabled)native(diary.current.active?'start':'stop',shop)
 }
 let map,circle,selected,request=0
 function update(){
  circle.setLatLng(map.getCenter()).setRadius(+radius.value)
  const p=map.getCenter()
  hint.textContent=selected ? 'Arraste o mapa ou toque no ponto da loja. '+p.lat.toFixed(5)+', '+p.lng.toFixed(5) : 'Aproxime o mapa e toque na loja ou use sua localização.'
 }
 function setPoint(point,zoom){
  selected=true
  map.setView(point,zoom,{animate:false})
  update()
 }
 el('storeOpen').onclick=()=>{
  const shop=read()
  address.value=shop?.address||''
  radius.value=shop?.radius||150
  toggle.checked=!!shop?.enabled
  toggle.disabled=!key || data.testMode
  test.hidden=!key || data.testMode
  el('shopInfo').textContent=data.testMode?'Saia do modo teste para configurar a cerca.':key?'Após sair da cerca, receba um aviso ao voltar. Permita notificações e localização precisa o tempo todo. O Android usa a localização em segundo plano durante a rota, por até 24 h. O diário não grava o caminho.':'Abra pelo APK 1.2.0 ou superior para ativar a cerca em segundo plano.'
  showSource()
  dialog.showModal()
  dialog.scrollTop=0
  if(!map){
   map=L.map('shopMap',{attributionControl:false,zoomAnimation:false})
   L.control.attribution({prefix:false}).addTo(map)
   L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
    maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'
   }).on('tileerror',()=>{hint.textContent='Mapa indisponível. Verifique a conexão antes de ajustar o ponto.'}).addTo(map)
   circle=L.circle([0,0],{radius:150,color:'#3641f5',fillOpacity:.12,weight:2,interactive:false}).addTo(map)
   map.on('click',e=>{request++;resetLocation();setPoint(e.latlng,Math.max(16,map.getZoom()))})
   map.on('move',()=>circle.setLatLng(map.getCenter()))
   map.on('dragstart',()=>{request++;resetLocation()})
   map.on('moveend',()=>{if(map.getZoom()>=15)selected=true;update()})
  }
  map.invalidateSize()
  selected=!!shop
  map.setView(shop?[shop.lat,shop.lng]:[-14.2,-51.9],shop?16:4,{animate:false})
  update()
  if(data.current.active&&!data.testMode&&shop?.enabled&&key)test.textContent='Reativar cerca desta rota'
  else test.textContent='Testar notificação'
 }
 radius.onchange=update
 let lastSearch=0
 const searches=new Map()
 el('shopSearch').onclick=async()=>{
  resetLocation()
  const q=address.value.trim()
  if(!q){hint.textContent='Digite rua, número e cidade.';address.focus();return}
  if(Date.now()-lastSearch<1200)return
  lastSearch=Date.now()
  const id=++request
  hint.textContent='Buscando endereço…'
  try{
   if(!searches.has(q)){
    const url=new URL('https://nominatim.openstreetmap.org/search')
    url.search=new URLSearchParams({q,format:'jsonv2',limit:1})
    const res=await fetch(url,{signal:AbortSignal.timeout(10000)})
    if(!res.ok)throw Error()
    searches.set(q,(await res.json())[0])
   }
   if(id!==request)return
   const hit=searches.get(q)
   if(!hit){hint.textContent='Endereço não encontrado. Tente outra descrição ou toque no mapa.';return}
   setPoint([+hit.lat,+hit.lon],17)
   hint.textContent='Confira o pino antes de salvar. '+hit.display_name
  }catch{if(id===request)hint.textContent='Busca indisponível. Tente sua posição ou escolha no mapa.'}
 }
 address.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();address.blur();el('shopSearch').click()}}
 const locate=el('shopLocate')
 const status=document.createElement('small')
 status.setAttribute('role','status')
 locate.parentNode.after(status)
 const version=sessionStorage.installedVersion
 const source=document.createElement('small')
 source.setAttribute('role','status')
 status.after(source)
 let port=null,waiting=0
 function shortcutHelp(){
  return version==='1.3.0'?'Na tela inicial, segure o ícone do Diário da Fiorino e toque em Localizar loja.':'Instale o APK 1.3.0 e abra pelo ícone do Diário da Fiorino.'
 }
 function showSource(){
  source.textContent=sessionStorage.apkLaunch==='1'?'Android '+version+' · '+(port?'Conexão direta':key?'Abertura pelo aplicativo':'Sessão sem conexão com o aplicativo'):'Navegador · '+location.hostname
 }
 window.addEventListener('message',event=>{
  if(!key || event.origin!==location.origin || event.data!=='fiorino-ready' || !event.ports[0])return
  port?.close()
  port=event.ports[0]
  port.onmessage=({data})=>{
   if(data==='locating' && waiting===request){
    waiting=0
    status.textContent='Android recebeu o pedido. Buscando a posição…'
   }
  }
  showSource()
 })

 function resetLocation(){
  locate.textContent='Minha posição'
  status.textContent=''
 }
 locate.onclick=()=>{
  if(key && sessionStorage.installedVersion!=='1.2.0'){
   localStorage.setItem('shopDraft',JSON.stringify({time:Date.now(),address:address.value,radius:radius.value,enabled:toggle.checked}))
   request++
   const attempt=request
   status.textContent='Aguardando o Android…'
   setTimeout(()=>{
    if(dialog.open && attempt===request)status.textContent='O Android não devolveu a posição. '+shortcutHelp()
   },35000)
   if(port){
    waiting=attempt
    port.postMessage('locate:'+key)
    setTimeout(()=>{
     if(waiting!==attempt || attempt!==request || !dialog.open)return
     waiting=0
     port.close()
     port=null
     showSource()
     status.textContent='Canal sem resposta. Toque novamente em Minha posição. '+shortcutHelp()
    },3000)
   }else native('locate')
   return
  }
  if(sessionStorage.apkLaunch==='1'){status.textContent=shortcutHelp();return}
  browserPosition()
 }
 function browserPosition(){
  const id=++request
  if(!navigator.geolocation){status.textContent='Localização indisponível neste navegador.';return}
  locate.textContent='Localizando…'
  status.textContent='Aguardando a posição do celular. Se solicitado, permita a localização.'
  let best=Infinity, pending=2
  const timer=setTimeout(()=>{
   if(id!==request)return
   request++
   locate.textContent='Minha posição'
   if(best===Infinity)status.textContent='Sem resposta da localização. Tente novamente em um local aberto ou marque a loja no mapa.'
  },27000)
  function failed(error){
   if(id!==request)return
   if(--pending===0)clearTimeout(timer)
   if(error.code===1 && best===Infinity){
    clearTimeout(timer)
    request++
    resetLocation()
    status.textContent='Este navegador negou o acesso à localização do site. No APK 1.3.0, segure o ícone do app e toque em Localizar loja.'
   }else if(!pending){
    locate.textContent='Minha posição'
    if(best===Infinity)status.textContent=error.code===3?'Tempo esgotado. Ative a localização do celular e tente novamente perto de uma janela.':'Posição indisponível. Confira se a localização do celular está ligada e tente novamente.'
   }
  }
  function found({coords}){
   if(id!==request)return
   if(--pending===0)clearTimeout(timer)
   locate.textContent='Minha posição'
   if(coords.accuracy>=best)return
   best=coords.accuracy
   map.invalidateSize()
   setPoint([coords.latitude,coords.longitude],best>500?14:17)
   status.textContent='Posição encontrada · precisão de '+Math.ceil(best)+' m. '+(best>100?'Posição aproximada. Ajuste o pino antes de salvar.':'Confira o pino antes de salvar.')
  }
  for(const precise of [false,true]){
   try{
    navigator.geolocation.getCurrentPosition(found,failed,{enableHighAccuracy:precise,maximumAge:precise?0:30000,timeout:precise?25000:8000})
   }catch(error){failed(error)}
  }
 }
 function receivePosition(value,shortcut=false){
  if(!key || !value)return
  // APK 1.2.1 encodes the separators before Uri.Builder.fragment encodes them again.
  const parts=value.replace(/%2c/gi,',').split(',')
  const [lat,lng,accuracy]=parts.map(Number)
  const draft=JSON.parse(localStorage.getItem('shopDraft')||'null')
  localStorage.removeItem('shopDraft')
  if(shortcut || (draft && Date.now()-draft.time<180000)){
   const valid=parts.length===3 && parts.every(n=>n.trim()!=='') && Math.abs(lat)<=90 && Math.abs(lng)<=180 && Number.isFinite(accuracy) && accuracy>=0
   const reopen=()=>{
    if(!data)return setTimeout(reopen,100)
    if(!el('preferences').open)el('preferences').showModal()
    if(!dialog.open)el('storeOpen').click()
    request++
    if(!shortcut){
     address.value=draft.address
     radius.value=draft.radius
     toggle.checked=draft.enabled
    }
    if(!valid){status.textContent='Posição inválida recebida do Android.';return}
    map.invalidateSize()
    setPoint([lat,lng],accuracy>500?14:17)
    status.textContent='Posição do Android · precisão de '+Math.ceil(accuracy)+' m. Confira o pino antes de salvar.'
   }
   setTimeout(reopen,100)
  }
 }
 receivePosition(position,fromShortcut)
 window.addEventListener('hashchange',()=>{
  const params=new URLSearchParams(location.hash.slice(1))
  if(!key || params.get('fence')!==key || !params.has('position'))return
  history.replaceState(history.state,'',location.pathname+location.search)
  receivePosition(params.get('position'),params.get('shortcut')==='1')
 })
 el('shopClose').onclick=()=>dialog.close()
 dialog.onclose=()=>{request++;resetLocation()}
 test.onclick=()=>{
  if(data.current.active&&!data.testMode&&read()?.enabled)window.routeFence(data)
  else native('test')
 }
 el('shopSave').onclick=()=>{
  if(data.testMode)return hint.textContent='Saia do modo teste para salvar.'
  const old=read()
  if(!selected || map.getZoom()<14){hint.textContent='Aproxime o mapa até ver a rua e posicione o pino.';return}
  const {lat,lng}=map.getCenter()
  const shop={address:address.value.trim(),lat,lng,radius:+radius.value,enabled:toggle.checked}
  localStorage.setItem('fiorinoStore',JSON.stringify(shop))
  summary()
  dialog.close()
  el('preferences').close()
  if(key && (!data.testMode || !shop.enabled)){
   if(shop.enabled)native(data.current.active?'start':'test',shop)
   else if(old?.enabled)native('stop')
  }
  notice('Localização salva neste aparelho.')
 }
})()
