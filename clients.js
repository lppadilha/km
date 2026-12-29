const clientNameKey=s=>s.normalize('NFC').trim().replace(/ +/g,' ').toLocaleLowerCase('pt-BR')
const clientSearchKey=s=>clientNameKey(s).normalize('NFD').replace(/\p{M}/gu,'')
// Uma troca, inserção ou remoção de letra. Apenas sugere, sem unir cadastros.
function similarClientName(a,b){
 if(Math.min(a.length,b.length)<3||Math.abs(a.length-b.length)>1)return false
 let i=0
 while(i<a.length&&a[i]===b[i])i++
 return a.slice(i+Number(a.length>=b.length))===b.slice(i+Number(b.length>=a.length))
}
function deliveryPins(diary){
 const route=diary.current
 if(!route.active||diary.testMode)return []
 const destinations=new Set(places(route).map(clientNameKey))
 const pins=[]
 for(const {name,point,visitOnly} of diary.clientProfiles||[]){
  if(visitOnly||!Number.isFinite(point?.lat)||!Number.isFinite(point?.lng)||
     Math.abs(point.lat)>90||Math.abs(point.lng)>180)continue
  if(destinations.delete(clientNameKey(name)))pins.push({name,lat:point.lat,lng:point.lng})
 }
 return pins
}
function clientDirectory(includeCurrent=false){
 const clients=new Map()
 function add(raw,current,visit){
  const name=raw.trim().replace(/ +/g,' '),key=clientNameKey(name)
  if(!key)return
  if(!clients.has(key))clients.set(key,{key,name,search:clientSearchKey(name),n:0})
  const client=clients.get(key)
  if(current)client.current=true
  else if(!visit)client.n++
 }
 for(const profile of data.clientProfiles||[]){
  const key=clientNameKey(profile.name)
  clients.set(key,{key,name:profile.name,search:clientSearchKey(profile.name),n:0,point:profile.point,visitOnly:profile.visitOnly})
 }
 for(const item of data.history)places(item).forEach((name,i)=>add(name,false,item.visits?.[i]))
 if(includeCurrent)for(const name of places(data.current))add(name,true)
 for(const key of data.excludedClients||[])clients.delete(key)
 return clients
}
function clientsPage(){
 return `<section class="client-list"><div class="line"><h1>Clientes</h1><button class="primary" id="newClient">+ Novo cliente</button></div><div class="line client-filters"><small id="clientTotal"></small><button type="button" id="visitFilter" aria-pressed="false">Só visitas</button></div>
 <div class="client-search">${icon('search')}<input id="findClient" type="search" placeholder="Buscar cliente" aria-label="Buscar cliente" spellcheck="false" autocomplete="off" autocorrect="off"></div>
 <div id="clientRows"></div></section>`
}
function bindClients(){
 const field=$('#findClient'),list=$('#clientRows')
 const visits=$('#visitFilter')
 visits.onclick=()=>{
  visits.setAttribute('aria-pressed',visits.getAttribute('aria-pressed')!=='true')
  filter()
 }
 let directory,sorted
 function refresh(){
  directory=clientDirectory(true)
  sorted=[...directory.values()].sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'))
  filter()
 }
 function filter(){
  const query=clientSearchKey(field.value)
  const onlyVisits=visits.getAttribute('aria-pressed')==='true'
  const rows=sorted.filter(c=>(!onlyVisits||c.visitOnly)&&c.search.includes(query))
  $('#clientTotal').textContent=rows.length+(rows.length===1?' cliente':' clientes')
  list.replaceChildren()
  if(!rows.length)list.innerHTML='<div class="empty"><i>'+icon('clients')+'</i><b>'+(query||onlyVisits?'Nenhum cliente encontrado':'Sua lista está vazia')+'</b><small>'+(query||onlyVisits?'Revise a busca ou o filtro.':'Os destinos das suas rotas aparecerão aqui.')+'</small></div>'
  for(const c of rows){
   const row=document.createElement('button')
   row.className=c.visitOnly?'client-row visit-stop':'client-row'
   row.setAttribute('aria-label','Editar '+c.name+' · '+(c.visitOnly?'Só visita':deliveries(c.n)))
   const initials=c.name.split(' ').slice(0,2).map(word=>word[0]).join('').toLocaleUpperCase('pt-BR')
   row.innerHTML='<i>'+esc(initials)+'</i><span>'+esc(c.name)+'<small>'+deliveries(c.n)+(c.visitOnly?' · Só visita':'')+(c.point?' · Endereço salvo':'')+(c.current?(data.current.active?' · Em rota':' · Na saída'):'')+'</small></span>'+icon('pencil')
   row.onclick=()=>editClient(c,directory,afterEdit)
   row.dataset.key=c.key
   list.append(row)
  }
 }
 const afterEdit=name=>{
    if(name&&!clientSearchKey(name).includes(clientSearchKey(field.value)))field.value=''
    refresh()
    if(!name)return
    const target=[...list.children].find(el=>el.dataset.key===clientNameKey(name))
    target?.focus({preventScroll:true})
    target?.scrollIntoView({block:'nearest'})
   }
 $('#newClient').onclick=()=>editClient(null,directory,afterEdit)
 field.oninput=filter
 refresh()
}
function editClient(client,directory,refresh){
 const dialog=$('#editClient'),creating=!client
 dialog.innerHTML=`<form><div class="line"><h2 id="clientTitle">${creating?'Novo cliente':'Editar cliente'}</h2><button class="plain" type="button" aria-label="Fechar">✕</button></div>
 <label for="clientName">Nome do cliente</label>
 <input id="clientName" autocomplete="off" autocorrect="off" spellcheck="false" required autofocus>
 <p id="clientConflict" role="status"></p>
 <div class="line"><label class="delivery-label" for="clientCoords">Endereço de entrega</label><button class="plain" type="button" id="pasteCoords">Colar</button></div>
 <input id="clientCoords" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="-23.55052, -46.63331 ou link do Maps">
 <div id="clientMap" aria-label="Mapa do endereço de entrega"></div>
 <small id="clientHint" role="status"></small>
 <label class="setting" for="clientDelivery"><span>Contar como entrega<small>Desative para registrar apenas a visita e os quilômetros da rota.</small></span><input type="checkbox" role="switch" id="clientDelivery"></label>
 <div class="actions"><button type="button">Cancelar</button><button class="primary">Salvar</button></div>
 <button type="button" id="deleteClient" class="plain">Excluir cliente</button></form>`
 const input=$('#clientName'),submit=dialog.querySelector('.primary'),warning=$('#clientConflict')
 const coords=$('#clientCoords'),box=$('#clientMap'),hint=$('#clientHint')
 const clean=s=>formatStops(s).trim().replace(/ +/g,' ')
 const format=p=>p?p.lat+', '+p.lng:''
 let point=client?.point||null,map,pin,revision=0
 const delivery=$('#clientDelivery')
 delivery.checked=!client?.visitOnly
 delivery.onchange=validate
 input.value=client?.name||''
 coords.value=format(point)
 const conflict=name=>directory.get(clientNameKey(name))
 const duplicates=new Set([...directory.values()].filter(c=>c!==client).map(c=>c.search))
 function validate(){
  const name=clean(input.value),target=conflict(name)
  const duplicate=duplicates.has(clientSearchKey(name))&&name!==client?.name
  const merge=duplicate&&!creating&&target&&target!==client
  submit.disabled=!name||(duplicate&&!merge)||(!point&&!!coords.value.trim())||
   (name===client?.name&&delivery.checked===!client.visitOnly&&format(point)===format(client.point))
  warning.textContent=merge?'Unir os clientes mantém todas as entregas.':duplicate?'Cliente já cadastrado. Abra o cadastro existente.':
   !creating&&name!==client.name?'A alteração do nome vale também para o histórico.':''
  submit.textContent=merge?'Unir clientes':creating?'Cadastrar':'Salvar'
 }
 function draw(){
  if(!map||!point)return
  if(!pin){
   pin=locationMarker(map,point,'Entrega')
   pin.on('dragend',()=>choose(pin.getLatLng(),false))
  }
  pin.setLatLng(point)
 }
 function choose(p,center){
  ++revision
  point={lat:+p.lat.toFixed(7),lng:+p.lng.toFixed(7)}
  coords.value=format(point)
  draw()
  if(center&&map)map.setView(point,18,{animate:false})
  hint.textContent=p.approx?'O link indica o centro do mapa. Confira o pin.':'Arraste o pin ou toque no mapa para ajustar a entrega.'
  validate()
 }
 const help='Cole as coordenadas ou um link do Google Maps, ou toque no mapa.'
 hint.textContent=point?'Endereço salvo. Arraste o pin para ajustar.':help
 function pastePoint(text){
  coords.value=text.trim().replace(/[\r\n]+/g,' ')
  return coords.oninput()
 }
 coords.onpaste=e=>{
  const text=e.clipboardData?.getData('text/plain')
  if(!text)return
  e.preventDefault()
  pastePoint(text)
 }
 coords.oninput=async event=>{
  // Algumas teclas da área de transferência do Android inserem o texto sem disparar paste.
  if(event?.data?.length>5&&storeLocation(event.data))coords.value=event.data
  const id=++revision
  point=null
  if(pin){pin.remove();pin=null}
  validate()
  const raw=coords.value
  let p=storeLocation(raw)
  if(p?.short){
   hint.textContent='Abrindo link do Google Maps…'
   p=await resolveMapPin(p)
   if(id!==revision)return
   if(!p){
    hint.textContent='Não consegui abrir o link curto. Confira a internet ou cole as coordenadas do pin.'
    return
   }
  }
  if(!Number.isFinite(p?.lat)||!Number.isFinite(p.lng)||Math.abs(p.lat)>90||Math.abs(p.lng)>180){
   hint.textContent=!raw.trim()?help:/https?:/i.test(raw)?'Não encontrei coordenadas no link. Marque o ponto no mapa ou cole a latitude e a longitude.':'Use latitude e longitude, por exemplo -23.55052, -46.63331.'
   return
  }
  choose(p,true)
  if(event&&coords===document.activeElement&&!/https:/i.test(raw))coords.value=raw
 }
 bindFilteredInput(input,formatStops,validate)
 function dispose(){
  ++revision
  map?.remove()
  map=null
 }
 dialog.onclose=()=>{dispose();dialog.replaceChildren()}
 dialog.querySelectorAll('[type=button]').forEach(b=>b.onclick=()=>dialog.close())
 $('#pasteCoords').onclick=async()=>{
  const id=revision
  try{
   const text=await navigator.clipboard.readText()
   if(id!==revision||!coords.isConnected)return
   if(text.trim())return pastePoint(text)
  }catch{}
  coords.focus()
  coords.select()
  hint.textContent='Toque e segure no campo e escolha Colar.'
 }
 if(creating)suggestStops(input,directory,c=>{
  dispose()
  editClient(c,directory,refresh)
 })
 async function commit(updated,name){
  dialog.inert=true
  dialog.oncancel=event=>event.preventDefault()
  const ok=await save(updated)
  dialog.inert=false
  dialog.oncancel=null
  if(!ok)return
  data=updated
  dialog.close()
  refresh(name)
  if(client&&name&&name!==client.name)window.syncDrive?.()
  notice(!name?'Cliente excluído da lista.':creating?'Cliente cadastrado.':'Cliente atualizado.')
 }
 const profiles=data.clientProfiles||[]
 const withoutClient=profiles.filter(p=>clientNameKey(p.name)!==client?.key)
 $('#deleteClient').hidden=creating
 $('#deleteClient').onclick=()=>{
  if(!client||!confirm('Excluir “'+client.name+'” e seu endereço da lista neste aparelho? As entregas serão mantidas.'))return
  return commit({...data,clientProfiles:withoutClient,excludedClients:[...(data.excludedClients||[]),client.key]})
 }
 dialog.querySelector('form').onsubmit=async e=>{
  e.preventDefault()
  validate()
  if(submit.disabled||dialog.inert)return
  const name=clean(input.value),key=clientNameKey(name),target=conflict(name)
  const updated={...data}
  let location=point
  if(client&&name!==client.name){
   if(target&&target!==client){
    if(!confirm('Unir “'+client.name+'” e “'+target.name+'” em todo o histórico?'+(target.point?' O endereço de '+target.name+' será mantido.':'')))return
    location=target.point||point
   }
   const replace=line=>clientNameKey(line)===client.key?name:line
   const rename=r=>{
    const route=r.route.split(/\r?\n/).map(replace).join('\n')
    const initialStops=r.initialStops?.map(replace)
    if(route===r.route&&!initialStops?.some((s,i)=>s!==r.initialStops[i]))return r
    const changed={...r,route,editedAt:Math.max(Date.now(),(r.editedAt||0)+1)}
    if(initialStops)changed.initialStops=initialStops
    return changed
   }
   updated.current=rename(data.current)
   updated.history=data.history.map(rename)
  }
  updated.clientProfiles=withoutClient.filter(p=>clientNameKey(p.name)!==key)
  updated.clientProfiles.push({name,point:location,visitOnly:target&&target!==client?!!target.visitOnly:!delivery.checked})
  updated.excludedClients=data.excludedClients?.filter(k=>k!==key)
  await commit(updated,name)
 }
 validate()
 dialog.showModal()
 input.focus({preventScroll:true})
 input.setSelectionRange(input.value.length,input.value.length)
 dialog.scrollTop=0
 loadLeaflet().then(()=>{
  if(!dialog.open||!box.isConnected)return
  map=locationMap(box,hint)
  map.on('click',e=>choose(e.latlng,false))
  if(point){map.setView(point,18);draw()}
 }).catch(()=>hint.textContent='Mapa indisponível. Confira sua conexão.')
}
