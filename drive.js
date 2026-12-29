const driveBackup=(()=>{
 const el=id=>document.getElementById(id)
 const api='https://www.googleapis.com/drive/v3/files'
 let config=JSON.parse(localStorage.getItem('driveConfig')||'{}')
 let busy=false,again=false,working=false
 const result=new URLSearchParams(location.search).get('drive')
 function indicator(state,label){
  const button=el('cloud')
  if(button.dataset.state===state&&button.title===label)return
  button.dataset.state=state
  button.title=label
  el('drivePanelOpen').title=label
  button.setAttribute('aria-label',label)
  el('cloudMark').setAttribute('d',({ok:'M8.5 13l2.5 2.5 5-5',error:'M12 9v4m0 3h.01',pending:'M12 9v4l3 1',sending:'M12 16V9m-3 3 3-3 3 3'})[state]||'')
 }
 function show(text,state){
  el('driveStatus').textContent=text
  if(state)indicator(state,text)
 }
 function store(value){
  localStorage.setItem('driveConfig',JSON.stringify(value))
  config=value
 }
 function paint(){
  el('driveLogin').hidden=!!config.connected
  el('driveActions').hidden=!config.connected
  el('driveFolder').textContent=config.folder?'Pasta · '+config.name:'Escolha uma pasta privada para ativar o backup.'
  el('driveFolder').hidden=!config.connected
  el('drivePick').textContent=config.folder?'Alterar pasta':'Selecionar pasta de backup'
  el('driveRestore').hidden=!config.folder
  show(!config.connected?'Conecte sua conta para salvar rotas e fotos automaticamente.':!config.folder?'Conta conectada':config.last?'Último envio · '+date({t:config.last}):'Backup automático ativado')
  if(data?.testMode)indicator('off','Modo teste · sem backup')
  else if(!config.folder)indicator('off','Configurar backup no Drive')
  else if(data&&routes().some(r=>config.sent?.[routeId(r)]!==revision(r)))indicator('pending','Backup pendente')
  else indicator('ok','Drive sincronizado')
 }
 function failure(e){
  if(e.status===401){
   store({})
   paint()
   show('Conecte novamente o Google Drive e selecione a pasta.')
  }else if(e.status===503||e.status===405)show('Configure o acesso ao Google na Vercel para ativar o Drive.')
  else show(e.messagePT||'Falha de conexão com o Drive. Os registros locais estão preservados.')
  indicator('error',el('driveStatus').textContent)
 }
 function problem(messagePT){return Object.assign(new Error(),{messagePT})}
 async function request(url,options={}){
  const res=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(120000),...options})
  if(!res.ok)throw Object.assign(new Error(),{status:res.status})
  return res
 }
 async function auth(action){
  const res=await request('/api/drive?action='+action,{method:'POST',headers:{'X-KM':'drive'}})
  return res.json()
 }
 const bearer=t=>({Authorization:'Bearer '+t})
 async function pick({token,key,appId}){
  if(!window.gapi)await new Promise((resolve,reject)=>{
   const s=document.createElement('script')
   s.src='https://apis.google.com/js/api.js'
   s.onload=resolve
   s.onerror=reject
   document.head.append(s)
  })
  await new Promise((resolve,reject)=>gapi.load('picker',{callback:resolve,onerror:reject,timeout:20000,ontimeout:reject}))
  const p=google.picker
  const view=new p.DocsView(p.ViewId.FOLDERS).setIncludeFolders(true).setSelectFolderEnabled(true).setMimeTypes('application/vnd.google-apps.folder')
  const returnTop=pageOrigin?prefsTop:null
  const picker=await new Promise(resolve=>{
   const ui=new p.PickerBuilder().setTitle('Escolha a pasta do app Rotas').setLocale('pt-BR').setAppId(appId)
    .setDeveloperKey(key).setOAuthToken(token).addView(view).setCallback(event=>{
     if(event.action===p.Action.PICKED)resolve(event.docs[0])
     if(event.action===p.Action.CANCEL)resolve(null)
    }).build()
   document.documentElement.classList.add('picking')
   closePreferences()
   ui.setVisible(true)
  })
  document.documentElement.classList.remove('picking')
  if(returnTop!==null){
   prefs.showModal()
   prefs.scrollTop=returnTop
  }
  openPrefsPage('drivePanel')
  return picker
 }
 async function files(token,folder){
  if(!/^[\w-]+$/.test(folder))throw problem('Pasta inválida.')
  const params=new URLSearchParams({q:"'"+folder+"' in parents and trashed=false and (appProperties has { key='diario' and value='v1' } or appProperties has { key='diario' and value='v2' })",fields:'nextPageToken,files(id,appProperties)',pageSize:1000})
  const list=[]
  do{
   const page=await (await request(api+'?'+params,{headers:bearer(token)})).json()
   for(const f of page.files){
    list.push({id:f.id,...f.appProperties})
   }
   if(!page.nextPageToken)break
   params.set('pageToken',page.nextPageToken)
  }while(true)
  return list
 }
 const routeId=r=>String(r.a.t)+'-'+Number(r.originalKm??r.a.k)
 const revision=r=>stage(r)+(r.editedAt?'-'+r.editedAt:'')
 function dayKey(r){
  const d=new Date(r.a.t)
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
 }
 async function download(token,file){
  const response=await request(api+'/'+encodeURIComponent(file.id)+'?alt=media',{headers:bearer(token)})
  const payload=await response.json()
  if(file.diario==='v1'&&payload.version===1&&routeId(payload.record)===file.route&&stage(payload.record)===file.stage)return [payload.record]
  if(file.diario==='v2'&&payload.version===2&&payload.day===file.day&&Array.isArray(payload.records)&&payload.records.length)return payload.records
  throw problem('Formato de backup inválido.')
 }
 const stage=r=>r.purged?'purged':r.deleted?'trash':r.active?'start':'done'
 const routes=()=>[...(data.current.active?[data.current]:[]),...data.history,...(data.trash||[]),...(data.purged||[])]
 function encodePhoto(file){
  return new Promise((resolve,reject)=>{
   const reader=new FileReader()
   reader.onload=()=>resolve(reader.result)
   reader.onerror=reject
   reader.readAsDataURL(file)
  })
 }
 async function encodeRecord(r){
  if(r.purged)return r
  const copy=structuredClone(r)
  if(copy.active)copy.b={}
  for(const p of [copy.a,copy.b])if(p.file)p.file=await encodePhoto(p.file)
  return copy
 }
 async function upload(token,folder,day,records,id){
  const meta={name:'Rotas-'+day+'.json',mimeType:'application/json',appProperties:{diario:'v2',day}}
  if(!id)meta.parents=[folder]
  const endpoint='https://www.googleapis.com/upload/drive/v3/files'+(id?'/'+encodeURIComponent(id):'')+'?uploadType=resumable'
  const start=await request(endpoint,{method:id?'PATCH':'POST',headers:{...bearer(token),'Content-Type':'application/json','X-Upload-Content-Type':'application/json'},body:JSON.stringify(meta)})
  const url=new URL(start.headers.get('Location'))
  if(url.origin!=='https://www.googleapis.com')throw problem('Destino do envio inválido.')
  const response=await request(url,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({version:2,day,records})})
  if(!(await response.json()).id)throw problem('O Drive não confirmou o envio.')
 }
 // O próprio diário persistido é a fila. Só registramos o envio após confirmação.
 async function sync(){
  if(!data)return
  if(data.testMode)return indicator('off','Modo teste · sem backup')
  if(!config.folder){
   if(el('cloud').dataset.state!=='error')indicator('off','Configurar backup no Drive')
   return
  }
  if(busy||working){again=true;return}
  const folder=config.folder
  const pending=routes().filter(r=>config.sent?.[routeId(r)]!==revision(r))
  if(!pending.length)return indicator('ok','Drive sincronizado')
  if(!navigator.onLine){show('Backup pendente · aguardando internet','pending');return}
  busy=true
  try{
   show('Verificando backups…','sending')
   const {token}=await auth('token')
   const remote=await files(token,folder)
   const days=[...new Set(pending.map(dayKey))]
   for(const [i,day] of days.entries()){
    if(config.folder!==folder||data.testMode)return
    const items=structuredClone(routes().filter(r=>dayKey(r)===day))
    if(!items.length)continue
    show('Salvando dias no Drive · '+(i+1)+' de '+days.length)
    const existing=remote.filter(f=>f.diario==='v2'&&f.day===day)
    const merged=new Map()
    for(const file of existing){
     for(const record of await download(token,file)){
      const key=routeId(record)
      const prior=merged.get(key)
      if(!prior||(record.editedAt||0)>(prior.editedAt||0)||record.editedAt===prior.editedAt&&!record.active&&prior.active)merged.set(key,record)
     }
    }
    let changed=false
    for(const item of items){
     const key=routeId(item),prior=merged.get(key)
     if(prior){
      if((prior.editedAt||0)>(item.editedAt||0))throw problem('O Drive tem uma versão mais recente dessa rota.')
      if(!prior.active&&item.active&&!item.editedAt&&!item.deleted)continue
      if(revision(prior)===revision(item))continue
     }
     merged.set(key,await encodeRecord(item))
     changed=true
    }
    if(changed)await upload(token,folder,day,[...merged.values()].sort((a,b)=>a.a.t-b.a.t),existing[0]?.id)
    if(config.folder!==folder)return
    const sent={...config.sent}
    for(const item of items)sent[routeId(item)]=revision(item)
    store({...config,last:Date.now(),sent})
   }
   paint()
  }catch(e){
   failure(e)
   if(config.folder)show(e.messagePT||'Backup pendente. Verifique a conexão, o espaço e o acesso à pasta. O app tentará novamente.',navigator.onLine?'error':'pending')
  }finally{
   busy=false
   if(again){again=false;sync()}
  }
 }
 async function decode(r){
  const invalid=()=>problem('Backup inválido. Nenhum registro foi importado.')
  if(!r?.a||!r.b||typeof r.route!=='string')throw invalid()
  if(r.visits!=null&&(!Array.isArray(r.visits)||r.visits.length!==places(r).length||r.visits.some(v=>typeof v!=='boolean')))throw invalid()
  if(r.initialStops&&(!Array.isArray(r.initialStops)||r.initialStops.some(s=>typeof s!=='string')))throw invalid()
  if(r.gap!=null&&!Number.isFinite(r.gap))throw invalid()
  if(r.originalKm!=null&&!/^\d{1,7}$/.test(r.originalKm)||r.editedAt!=null&&!Number.isSafeInteger(r.editedAt))throw invalid()
  if(r.active)r.b={}
  for(const p of r.active?[r.a]:[r.a,r.b]){
   if(!Number.isSafeInteger(p.t)||!Number.isFinite(+new Date(p.t))||!/^\d{1,7}$/.test(p.k))throw invalid()
   if(p.bars==null?!Number.isFinite(p.f):!Number.isInteger(p.bars)||p.bars<0||p.bars>15)throw invalid()
   if(p.file){
    if(typeof p.file!=='string'||!/^data:(image\/[\w.+-]+|application\/octet-stream)?;base64,/i.test(p.file))throw invalid()
    p.file=await (await fetch(p.file)).blob()
    const image=await createImageBitmap(p.file)
    image.close()
   }
  }
  if(!r.active)r.deliveries=count(r)
  return r
 }
 async function restore(){
  if(data.current.active||data.current.route||Object.keys(data.current.a).length)throw problem('Conclua a rota ou o rascunho antes de restaurar.')
  const {token}=await auth('token')
  const list=await files(token,config.folder)
  const local=new Set([...data.history,...(data.trash||[]),...(data.purged||[])].map(routeId))
  const missing=list.filter(f=>f.diario==='v2'||!local.has(f.route)).sort((a,b)=>b.diario.localeCompare(a.diario))
  if(!missing.length)return show('Nenhuma rota nova para importar nesta pasta.')
  if(!confirm('Verificar '+missing.length+' arquivo(s) e importar as rotas ausentes com fotos? Os registros existentes serão mantidos.'))return paint()
  const next=structuredClone(data)
  const active=new Map()
  const sent={...config.sent}
  let imported=0
  for(const [i,file] of missing.entries()){
   show('Restaurando · '+(i+1)+' de '+missing.length)
   for(const record of await download(token,file)){
    const key=routeId(record)
    if(local.has(key))continue
    if(record.deleted&&trashExpired(record)){
     active.delete(key)
     local.add(key)
     continue
    }
    const r=await decode(record)
    sent[key]=revision(r)
    if(r.deleted){
     next.trash??=[]
     next.trash.push(r)
     local.add(key)
     active.delete(key)
     imported++
    }else if(r.active)active.set(key,r)
    else{
     active.delete(key)
     local.add(key)
     next.history.push(r)
     imported++
    }
   }
  }
  if(active.size>1)throw problem('Há mais de uma rota aberta na pasta. Nenhuma alteração foi feita.')
  if(active.size){next.current=active.values().next().value;imported++}
  if(!imported)return show('Nenhuma rota nova para importar nesta pasta.')
  next.history.sort((a,b)=>b.b.t-a.b.t)
  const old=data
  data=next
  if(!await save()){data=old;throw problem('Espaço insuficiente para restaurar.')}
  refreshTrash()
  store({...config,sent})
  render('home')
  show('Restauração concluída · '+imported+' rota(s)')
  again=true
 }
 function action(id,fn){
  el(id).onclick=async()=>{
   if(working||busy)return notice('Aguarde a operação atual do Drive.')
   if(data.testMode)return show('Saia do modo teste para usar o Drive.')
   working=true
   const block=e=>e.preventDefault()
   prefsPage.addEventListener('cancel',block)
   prefsPage.inert=true
   show('Conectando ao Drive…')
   try{await fn()}catch(e){failure(e)}
   finally{
    prefsPage.inert=false
    prefsPage.removeEventListener('cancel',block)
    working=false
    if(again){again=false;sync()}
   }
  }
 }
 action('driveLogin',async()=>{
  const {url}=await auth('login')
  localStorage.setItem('driveLoginPending','1')
  location.assign(url)
 })
 action('drivePick',async()=>{
  const credentials=await auth('token')
  const folder=await pick(credentials)
  if(!folder)return paint()
  if(!confirm('Ativar backup em “'+folder.name+'”? Todo o histórico real e as fotos serão enviados. Quem tiver acesso à pasta poderá vê-los.'))return paint()
  store({connected:true,folder:folder.id,name:folder.name})
  paint()
  again=true
 })
 action('driveRestore',restore)
 action('driveLogout',async()=>{
  await auth('logout')
  store({})
  paint()
 })
 paint()
 async function finishLogin(){
  history.replaceState(null,'',location.pathname)
  const pending=localStorage.getItem('driveLoginPending')
  localStorage.removeItem('driveLoginPending')
  openPrefsPage('drivePanel')
  if(result!=='ok'||!pending)return show('Login cancelado ou não autorizado.')
  working=true
  show('Confirmando a conexão com o Drive…','sending')
  try{
   await auth('session')
   store({connected:true})
   paint()
   el('drivePick').scrollIntoView({block:'nearest'})
  }catch(e){failure(e)}
  finally{working=false}
 }
 if(result)finishLogin()
 addEventListener('online',sync)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()})
 whileVisible(()=>{if(config.folder)sync()},120000)
 return {sync}
})()
window.syncDrive=driveBackup.sync
driveBackup.sync()
