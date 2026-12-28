const clientNameKey=s=>s.normalize('NFC').trim().replace(/ +/g,' ').toLocaleLowerCase('pt-BR')
const clientSearchKey=s=>clientNameKey(s).normalize('NFD').replace(/\p{M}/gu,'')
function clientDirectory(includeCurrent=false){
 const clients=new Map()
 function add(raw,current){
  const name=raw.trim().replace(/ +/g,' '),key=clientNameKey(name)
  if(!key)return
  if(!clients.has(key))clients.set(key,{key,name,search:clientSearchKey(name),n:0})
  const client=clients.get(key)
  if(current)client.current=true
  else client.n++
 }
 for(const item of data.history)for(const name of places(item))add(name,false)
 if(includeCurrent)for(const name of places(data.current))add(name,true)
 for(const key of data.excludedClients||[])clients.delete(key)
 return clients
}
function clientsPage(){
 return `<section class="client-list"><div class="line"><h1>Clientes</h1><small id="clientTotal"></small></div>
 <div class="client-search">${icon('search')}<input id="findClient" type="search" placeholder="Buscar cliente" aria-label="Buscar cliente" spellcheck="false" autocomplete="off" autocorrect="off"></div>
 <div id="clientRows"></div></section>`
}
function bindClients(){
 const field=$('#findClient'),list=$('#clientRows')
 let directory,sorted
 function refresh(){
  directory=clientDirectory(true)
  sorted=[...directory.values()].sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'))
  filter()
 }
 function filter(){
  const query=clientSearchKey(field.value)
  const rows=query?sorted.filter(c=>c.search.includes(query)):sorted
  $('#clientTotal').textContent=rows.length+(rows.length===1?' cliente':' clientes')
  list.replaceChildren()
  if(!rows.length)list.innerHTML='<div class="empty"><i>'+icon('clients')+'</i><b>'+(query?'Nenhum cliente encontrado':'Sua lista está vazia')+'</b><small>'+(query?'Tente outro nome.':'Os destinos das suas rotas aparecerão aqui.')+'</small></div>'
  for(const c of rows){
   const row=document.createElement('button')
   row.className='client-row'
   row.setAttribute('aria-label','Editar '+c.name+' · '+deliveries(c.n))
   const initials=c.name.split(' ').slice(0,2).map(word=>word[0]).join('').toLocaleUpperCase('pt-BR')
   row.innerHTML='<i>'+esc(initials)+'</i><span>'+esc(c.name)+'<small>'+deliveries(c.n)+(c.current?(data.current.active?' · Em rota':' · Na saída'):'')+'</small></span>'+icon('pencil')
   row.onclick=()=>editClient(c,directory,name=>{
    if(name&&!clientSearchKey(name).includes(clientSearchKey(field.value)))field.value=''
    refresh()
    if(!name)return
    const target=[...list.children].find(el=>el.dataset.key===clientNameKey(name))
    target?.focus({preventScroll:true})
    target?.scrollIntoView({block:'nearest'})
   })
   row.dataset.key=c.key
   list.append(row)
  }
 }
 field.oninput=filter
 refresh()
}
function editClient(client,directory,refresh){
 const dialog=$('#editClient')
 dialog.onclose=()=>{if(!dialog.open)dialog.replaceChildren()}
 dialog.innerHTML=`<form><div class="line"><h2 id="clientTitle">Editar cliente</h2><button class="plain" type="button" autofocus aria-label="Fechar">✕</button></div>
 <label for="clientName">Nome do cliente</label>
 <input id="clientName" autocomplete="off" autocorrect="off" spellcheck="false" required>
 <small>A alteração vale para todas as ocorrências deste nome, inclusive no histórico e nas sugestões.</small>
 <p id="clientConflict" role="status"></p>
 <div class="actions"><button type="button">Cancelar</button><button class="primary">Salvar nome</button></div>
 <button type="button" id="deleteClient" class="plain">Excluir cliente</button></form>`
 const input=$('#clientName'),submit=dialog.querySelector('.primary'),warning=$('#clientConflict')
 const clean=s=>formatStops(s).trim().replace(/ +/g,' ')
 input.value=client.name
 const conflict=value=>clientNameKey(value)!==client.key&&directory.has(clientNameKey(value))
 function validate(){
  const name=clean(input.value)
  submit.disabled=!name||name===client.name
  warning.textContent=conflict(name)?'Esse nome já existe. Unir os clientes mantém todas as entregas.':''
  submit.textContent=conflict(name)?'Unir clientes':'Salvar nome'
 }
 bindFilteredInput(input,formatStops,validate)
 dialog.querySelectorAll('[type=button]').forEach(b=>b.onclick=()=>dialog.close())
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
  if(name)window.syncDrive?.()
  notice(name?'Nome atualizado.':'Cliente excluído da lista.')
 }
 $('#deleteClient').onclick=()=>{
  if(!confirm('Excluir “'+client.name+'” da lista e das sugestões neste aparelho? As rotas e entregas serão mantidas.'))return
  return commit({...data,excludedClients:[...(data.excludedClients||[]),client.key]})
 }
 dialog.querySelector('form').onsubmit=async e=>{
  e.preventDefault()
  const name=clean(input.value)
  if(!name||name===client.name||submit.disabled)return
  if(conflict(name)&&!confirm('Unir “'+client.name+'” e “'+name+'” em todo o histórico?'))return
  const replace=line=>clientNameKey(line)===client.key?name:line
  const rename=r=>{
   const route=r.route.split(/\r?\n/).map(replace).join('\n')
   const initialStops=r.initialStops?.map(replace)
   if(route===r.route&&!initialStops?.some((s,i)=>s!==r.initialStops[i]))return r
   const changed={...r,route,editedAt:Math.max(Date.now(),(r.editedAt||0)+1)}
   if(initialStops)changed.initialStops=initialStops
   return changed
  }
  const updated={...data,current:rename(data.current),history:data.history.map(rename)}
  updated.excludedClients=data.excludedClients?.filter(key=>key!==clientNameKey(name))
  await commit(updated,name)
 }
 validate()
 dialog.showModal()
}
