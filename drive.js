const driveBackup=(()=>{
 const el=id=>document.getElementById(id)
 const api='https://www.googleapis.com/drive/v3/files'
 let config=JSON.parse(localStorage.getItem('driveConfig')||'{}')
 let busy=false,again=false,working=false
 const result=new URLSearchParams(location.search).get('drive')
 const show=text=>el('driveStatus').textContent=text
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
 }
 function failure(e){
  if(e.status===401){
   store({})
   paint()
   show('Conecte novamente o Google Drive e selecione a pasta.')
  }else if(e.status===503||e.status===405)show('Configure o acesso ao Google na Vercel para ativar o Drive.')
  else show(e.messagePT||'Falha de conexão com o Drive. Os registros locais estão preservados.')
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
  const picker=await new Promise(resolve=>{
   const ui=new p.PickerBuilder().setTitle('Escolha a pasta do Diário da Fiorino').setLocale('pt-BR').setAppId(appId)
    .setDeveloperKey(key).setOAuthToken(token).addView(view).setCallback(event=>{
     if(event.action===p.Action.PICKED)resolve(event.docs[0])
     if(event.action===p.Action.CANCEL)resolve(null)
    }).build()
   document.documentElement.classList.add('picking')
   prefs.close()
   ui.setVisible(true)
  })
  document.documentElement.classList.remove('picking')
  prefs.showModal()
  return picker
 }
 async function files(token,folder){
  if(!/^[\w-]+$/.test(folder))throw problem('Pasta inválida.')
  const params=new URLSearchParams({q:"'"+folder+"' in parents and trashed=false and appProperties has { key='diario' and value='v1' }",fields:'nextPageToken,files(id,appProperties)',pageSize:1000})
  const list=new Map()
  do{
   const page=await (await request(api+'?'+params,{headers:bearer(token)})).json()
   for(const f of page.files){
    const {route,stage}=f.appProperties
    if(!list.has(route)||stage==='done')list.set(route,{id:f.id,stage})
   }
   if(!page.nextPageToken)break
   params.set('pageToken',page.nextPageToken)
  }while(true)
  return list
 }
 const routeId=r=>String(r.a.t)+'-'+Number(r.a.k)
 const stage=r=>r.active?'start':'done'
 const routes=()=>data.current.active?[data.current,...data.history]:data.history
 function encodePhoto(file){
  return new Promise((resolve,reject)=>{
   const reader=new FileReader()
   reader.onload=()=>resolve(reader.result)
   reader.onerror=reject
   reader.readAsDataURL(file)
  })
 }
 async function upload(token,folder,r,id){
  const copy=structuredClone(r)
  if(copy.active){copy.b={};copy.route=copy.initialStops?.join('\n')||copy.route}
  for(const p of [copy.a,copy.b])if(p.file)p.file=await encodePhoto(p.file)
  const meta={name:'Fiorino-'+routeId(r)+'.json',mimeType:'application/json',appProperties:{diario:'v1',route:routeId(r),stage:stage(r)}}
  if(!id)meta.parents=[folder]
  const endpoint='https://www.googleapis.com/upload/drive/v3/files'+(id?'/'+encodeURIComponent(id):'')+'?uploadType=resumable'
  const start=await request(endpoint,{method:id?'PATCH':'POST',headers:{...bearer(token),'Content-Type':'application/json','X-Upload-Content-Type':'application/json'},body:JSON.stringify(meta)})
  const url=new URL(start.headers.get('Location'))
  if(url.origin!=='https://www.googleapis.com')throw problem('Destino do envio inválido.')
  const response=await request(url,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({version:1,record:copy})})
  if(!(await response.json()).id)throw problem('O Drive não confirmou o envio.')
 }
 // O próprio diário persistido é a fila. Só registramos o envio após confirmação.
 async function sync(){
  if(!data||data.testMode||!config.folder)return
  if(busy||working){again=true;return}
  const folder=config.folder
  const pending=routes().filter(r=>config.sent?.[routeId(r)]!==stage(r))
  if(!pending.length)return
  if(!navigator.onLine){show('Backup pendente · aguardando internet');return}
  busy=true
  try{
   show('Verificando backups…')
   const {token}=await auth('token')
   const remote=await files(token,folder)
   for(const [i,r] of pending.entries()){
    if(config.folder!==folder||data.testMode)return
    const item=structuredClone(r),key=routeId(item),existing=remote.get(key)
    show('Salvando no Drive · '+(i+1)+' de '+pending.length)
    if(!existing||existing.stage==='start'&&!item.active)await upload(token,folder,item,existing?.id)
    if(config.folder!==folder)return
    store({...config,last:Date.now(),sent:{...config.sent,[key]:stage(item)}})
   }
   paint()
  }catch(e){
   failure(e)
   if(config.folder)show('Backup pendente. Verifique a conexão, o espaço e o acesso à pasta. O app tentará novamente.')
  }finally{
   busy=false
   if(again){again=false;sync()}
  }
 }
 async function decode(payload,key,stageName){
  const r=payload.record
  const invalid=()=>problem('Backup inválido. Nenhum registro foi importado.')
  if(payload.version!==1||!r?.a||!r.b||typeof r.route!=='string'||routeId(r)!==key||stage(r)!==stageName)throw invalid()
  if(r.initialStops&&(!Array.isArray(r.initialStops)||r.initialStops.some(s=>typeof s!=='string')))throw invalid()
  if(r.gap!=null&&!Number.isFinite(r.gap))throw invalid()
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
  const local=new Set(data.history.map(routeId))
  const missing=[...list].filter(([id])=>!local.has(id))
  if(!missing.length)return show('Nenhuma rota nova para importar nesta pasta.')
  if(!confirm('Importar '+missing.length+' rota(s) com fotos? Os registros existentes serão mantidos.'))return paint()
  const next=structuredClone(data)
  for(const [i,[key,file]] of missing.entries()){
   show('Restaurando · '+(i+1)+' de '+missing.length)
   const response=await request(api+'/'+encodeURIComponent(file.id)+'?alt=media',{headers:bearer(token)})
   const r=await decode(await response.json(),key,file.stage)
   if(r.active){
    if(next.current.active)throw problem('Há mais de uma rota aberta na pasta. Nenhuma alteração foi feita.')
    next.current=r
   }else next.history.push(r)
  }
  next.history.sort((a,b)=>b.b.t-a.b.t)
  const old=data
  data=next
  if(!await save()){data=old;throw problem('Espaço insuficiente para restaurar.')}
  render('home')
  show('Restauração concluída · '+missing.length+' rota(s)')
  again=true
 }
 function action(id,fn){
  el(id).onclick=async()=>{
   if(working||busy)return notice('Aguarde a operação atual do Drive.')
   if(data.testMode)return show('Saia do modo teste para usar o Drive.')
   working=true
   const block=e=>e.preventDefault()
   prefs.addEventListener('cancel',block)
   prefs.inert=true
   show('Conectando ao Drive…')
   try{await fn()}catch(e){failure(e)}
   finally{
    prefs.inert=false
    prefs.removeEventListener('cancel',block)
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
 if(result){
  history.replaceState(null,'',location.pathname)
  if(result==='ok'&&localStorage.getItem('driveLoginPending')){store({connected:true});paint()}
  else show('Login cancelado ou não autorizado.')
  localStorage.removeItem('driveLoginPending')
  prefs.showModal()
 }
 addEventListener('online',sync)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()})
 setInterval(()=>{if(!document.hidden)sync()},120000)
 return {sync}
})()
window.syncDrive=driveBackup.sync
driveBackup.sync()
