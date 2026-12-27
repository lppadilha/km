const $=s=>document.querySelector(s),app=$('#app'),badge=$('#status')
let db,data,urls=[],limit=15
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const date=p=>new Date(p.t).toLocaleString('pt-BR'),km=v=>Number(v).toLocaleString('pt-BR')+' km'
const draft=()=>({route:'',a:{},b:{}})
const places=r=>r.route.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
const count=r=>places(r).length
const deliveries=n=>n+' entrega'+(n===1?'':'s')
const bars=n=>n+' barra'+(n===1?'':'s')+(n===1?' · reserva':'')
const level=p=>p.bars==null?p.f+'%':bars(p.bars)
const info=p=>km(p.k)+' · '+level(p)
const gap=r=>r.gap==null?'':km(r.gap)+' desde o retorno anterior'
function fuel({a,b}){
 if(a.bars==null&&b.bars==null)return 'Variação do marcador: '+(b.f-a.f)+' pontos percentuais'
 if(a.bars==null||b.bars==null)return 'Combustível: '+level(a)+' → '+level(b)
 const d=b.bars-a.bars
 return 'Variação: '+(d>0?'+':'')+d+(Math.abs(d)===1?' barra':' barras')
}
const monthKey=t=>{const d=new Date(t);return d.getFullYear()*12+d.getMonth()}
let month=monthKey(Date.now())
function monthly(history){
 const months=[...new Set([monthKey(Date.now()),...history.map(r=>monthKey(r.b.t))])].sort((a,b)=>b-a)
 const rows=history.filter(r=>monthKey(r.b.t)===month)
 const total=rows.reduce((n,r)=>n+count(r),0)
 return `<div class="monthHead"><label for="month">Entregas do mês</label><select id="month" onchange="month=+this.value;$('#monthly').innerHTML=monthly(data.history)">${months.map(m=>`<option value="${m}" ${m===month?'selected':''}>${new Date(Math.floor(m/12),m%12,1).toLocaleDateString('pt-BR',{month:'long',year:'numeric'})}</option>`).join('')}</select></div>
 <div class="metrics"><div><strong>${total}</strong> Entregas</div><div><strong>${rows.length}</strong> Rotas</div><div><strong>${rows.reduce((s,r)=>s+(r.b.k-r.a.k),0).toLocaleString('pt-BR')}</strong> Km em rota</div></div><small>Rotas concluídas no mês do retorno</small>`
}
function gauge(p){
 const n=p.bars
 return `<div class="meter" role="group" aria-label="Nível do tanque">
 <div class="tank">${['F','','1/2',''].map((mark,i)=>`<div class="quarter" data-mark="${mark}">${Array.from({length:4},(_,j)=>{
 const v=Math.max(1,15-i*4-j)
 return `<button aria-label="${bars(v)}" aria-pressed="${n===v}" type="button" class="segment ${n>=v?'lit':''}" data-bar="${v}"></button>`
 }).join('')}</div>`).join('')}
 <button type="button" class="empty-tank" data-bar="0" aria-pressed="${n===0}" aria-label="Tanque vazio">E</button>
 <svg aria-hidden="true" viewBox="0 0 32 32" width="32" height="32"><path d="M2 28h19v-3h-2V5q0-3-3-3H7Q4 2 4 5v20H2z"/><path fill="white" d="M7 5h9v9H7z"/><path d="M18 15h2q3 0 3 3v5a3 3 0 0 0 6 0V11l-6-6" fill="none" stroke="black" stroke-width="2"/><circle cx="27" cy="11" r="3"/></svg>
 </div></div>`
}
function summary(r){
 const s=Math.floor((r.b.t-r.a.t)/1000)
 return km(r.b.k-r.a.k)+' · '+(s>=3600?Math.floor(s/3600)+' h ':'')+(s<60?s+' s':Math.floor(s/60)%60+' min')
}
function save(){
 const tx=db.transaction('routes','readwrite')
 tx.objectStore('routes').put(data,'diary')
 return new Promise(ok=>{
 tx.oncomplete=()=>ok(true)
 tx.onabort=()=>{alert('Falha ao salvar. Verifique o espaço no aparelho.');ok(false)}
 })
}
const req=indexedDB.open('fiorino',1)
req.onupgradeneeded=()=>req.result.createObjectStore('routes')
req.onerror=()=>app.textContent='Armazenamento indisponível. Use uma janela normal do navegador.'
req.onsuccess=()=>{
 db=req.result
 const read=db.transaction('routes').objectStore('routes').get('diary')
 read.onsuccess=()=>{data=read.result||{current:draft(),history:[]};render()}
}
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{
 badge.textContent='✓ Pronto offline';badge.className='ready'
}).catch(()=>badge.textContent='Offline indisponível')
else badge.textContent='Sem modo offline'
function photo(p){
 if(!p.file)return ''
 const url=URL.createObjectURL(p.file);urls.push(url)
 return `<img class="preview" alt="Painel" src="${url}"><small>Registro em ${date(p)}</small>`
}
function stops(r){return `<section><div class="monthHead"><label for="route">${r.active?'Destinos da rota':'Destinos'}</label><b id="counter">${deliveries(count(r))}</b></div><textarea id="route">${esc(r.route)}</textarea><small>Uma entrega por linha. ${r.active?'Retire os locais que não visitou.':'A lista é salva automaticamente.'}</small></section>`}
const back='<button class="plain" onclick="render()">← Voltar ao diário</button>'
function home(r,h,last){
 return `<div class="hero ${r.active?'returning':''}"><div><div class="tag">${r.active?'Em andamento':'Diário de bordo'}</div>
 <h1>${r.active?'Rota atual':'Minhas entregas'}</h1>
 <p>${r.active?info(r.a)+'<br>Saída em '+date(r.a)+'<br>'+gap(r):last?'Último retorno · '+km(last.b.k)+'<br>'+date(last.b):'Registre a saída, os destinos e o retorno da sua Fiorino.'}</p>
 <button class="primary" onclick="render('form')">${r.active?'↩ Registrar retorno':r.a.t||r.a.k?'Continuar saída →':'＋ Registrar saída'}</button></div></div>
 ${r.active?stops(r)+'<section><b>Painel na saída</b>'+photo(r.a)+'</section>':''}
 <section id="monthly">${monthly(h)}</section>
 <div class="line"><h2>Histórico</h2>${h.length?'<button id="export" onclick="exportZip()">↓ Exportar ZIP</button>':''}</div>
 ${h.length?h.slice(0,limit).map((item,i)=>`<section><div class="tag">${date(item.a)} · ${deliveries(count(item))}</div><h2>${summary(item)}</h2><p>${esc(places(item).join(' • '))}</p><small>${gap(item)}</small><div><button class="plain" onclick="render(${i})">Ver registros e fotos →</button></div></section>`).join(''):`<section class="empty"><svg width="42" height="42" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="10" cy="10" r="4"/><circle cx="30" cy="30" r="4"/><path d="M14 10H27A5 5 0 0 1 27 20H13A5 5 0 0 0 13 30H26"/></svg><b>Nenhuma rota concluída</b><p>Suas entregas vão aparecer aqui após o primeiro retorno.</p></section>`}
 ${h.length>limit?'<button onclick="limit+=15;render()">Mostrar mais</button>':''}`
}
function form(r,p,last){
 return back+`<form id="record" class="${r.active?'arrival':'departure'}"><div class="stage"><div class="tag">${r.active?'02 / 02   ·   Fim da rota':'01 / 02   ·   Início da rota'}</div><h1>${r.active?'↩ Registrar retorno':'↗ Registrar saída'}</h1><div>${r.active?'Saiu com '+info(r.a)+' · '+deliveries(count(r)):last?'Último retorno com '+info(last.b):'Fotografe o painel antes de sair.'}</div></div>
 <section><h2>Painel ${r.active?'na chegada':'na saída'}</h2><div id="picture">${photo(p)}</div>
 <div><label class="camera">Abrir câmera<input type="file" accept="image/*" capture="environment" id="camera" style="display:none"></label>
 <label class="camera">Escolher foto<input type="file" accept="image/*" id="file" style="display:none"></label></div>
 <small>O horário é o do registro no app, mesmo ao escolher uma foto antiga.</small></section>
 <section><label>Hodômetro ${r.active?'final':'inicial'} (km)<input id="k" required inputmode="numeric" pattern="[0-9]{1,7}" maxlength="7" value="${esc(p.k||'')}" placeholder="125430"></label>
 <div id="distance"></div></section>
 <section><h2>Combustível ${r.active?'no retorno':'na saída'}</h2><div id="gauge">${gauge(p)}</div></section>
 ${stops(r)}<button class="action" id="submit">${r.active?'Concluir rota e salvar entregas':'Iniciar rota →'}</button></form>`
}
function detail(item){
 return back+`<h1>${summary(item)}</h1><section><div class="tag">Rota concluída · ${deliveries(count(item))}</div><p>${fuel(item)}<br>${gap(item)}</p><b>Destinos</b><div class="note">${esc(item.route)}</div></section><div class="grid">${['a','b'].map(s=>`<section><h2>${s==='a'?'Saída':'Retorno'}</h2>${info(item[s])}${photo(item[s])}</section>`).join('')}</div>`
}
function render(page='home'){
 urls.forEach(u=>URL.revokeObjectURL(u));urls=[]
 const {current:r,history:h}=data,last=h[0],p=r.active?r.b:r.a
 app.innerHTML=(page==='home'?home(r,h,last):page==='form'?form(r,p,last):detail(h[page]))+'<footer><small>Dados salvos só neste navegador. Exporte antes de limpar os dados do site.</small></footer>'
 scrollTo(0,0)
 if($('#route'))$('#route').oninput=e=>{r.route=e.target.value;$('#counter').textContent=deliveries(count(r));save()}
 if(page!=='form')return
 function distance(){
 const prev=r.active?r.a:last?.b
 $('#distance').textContent=p.k&&prev&&+p.k>=+prev.k?km(p.k-prev.k)+(r.active?' nesta rota':' desde o retorno anterior'):''
 }
 distance()
 $('#k').oninput=e=>{p.k=e.target.value;distance();save()}
 $('#gauge').onclick=e=>{
 const key=e.target.closest('[data-bar]')
 if(!key)return
 p.bars=+key.dataset.bar
 delete p.f
 $('#gauge').innerHTML=gauge(p)
 if(e.detail===0)$('#gauge [aria-pressed=true]').focus({preventScroll:true})
 save()
 }
 for(const id of ['camera','file'])$('#'+id).onchange=async e=>{
 const file=e.target.files[0];if(!file)return
 const t=Date.now(),old={...p}
 lock(true)
 try{
 const image=await createImageBitmap(file);image.close()
 Object.assign(p,{t,file})
 if(!await save())Object.assign(p,{t:null,file:null},old)
 $('#picture').innerHTML=photo(p)
 }catch{alert('Não foi possível abrir a foto. Tente outra imagem.')}
 finally{e.target.value='';lock(false)}
 }
 $('#record').onsubmit=async e=>{
 e.preventDefault()
 const prev=r.active?r.a:last?.b
 if(!p.file)return alert('Registre a foto do painel.')
 if(p.bars==null)return alert('Selecione as barras de combustível.')
 if(!count(r))return alert('Informe pelo menos um destino.')
 if(prev&&+p.k<+prev.k)return alert('Hodômetro abaixo da leitura anterior.')
 if(prev&&p.t<prev.t)return alert('Verifique o relógio e refaça a foto.')
 if(!r.active&&last)r.gap=p.k-last.b.k
 if(!confirm([r.active?'Concluir rota?':'Iniciar rota?',date(p),info(p),r.active?summary(r)+'\n'+fuel(r):gap(r),deliveries(count(r)),places(r).join("\n")].join('\n')))return
 lock(true)
 const old=structuredClone(data),finish=r.active
 if(finish){r.active=false;r.deliveries=count(r);r.route=places(r).join('\n');month=monthKey(r.b.t);h.unshift(r);data.current=draft()}else r.active=true
 if(await save()){render(finish?0:'home');navigator.storage?.persist?.().catch(()=>{})}
 else{data=old;render('form')}
 }
}
function lock(flag){document.querySelectorAll('button,input,textarea').forEach(el=>el.disabled=flag)}
app.onclick=e=>{if(e.target.matches('.preview')){$('dialog img').src=e.target.src;$('dialog').showModal()}}
async function exportZip(){
 const btn=$('#export')
 btn.disabled=true;btn.textContent='Preparando…'
 try{
 const enc=new TextEncoder(),parts=[],central=[]
 let offset=0
 const u16=x=>[x&255,x>>>8&255],u32=x=>[...u16(x),...u16(x>>>16)],bytes=a=>new Uint8Array(a)
 const table=Array.from({length:256},(_,i)=>{for(let j=0;j<8;j++)i=(i>>>1)^((i&1)?0xedb88320:0);return i})
 async function add(path,blob){
 const name=enc.encode(path),size=blob.size
 let crc=-1
 for(const b of new Uint8Array(await blob.arrayBuffer()))crc=(crc>>>8)^table[(crc^b)&255]
 const common=[20,0,0,8,0,0,0,0,33,0,...u32(~crc),...u32(size),...u32(size),...u16(name.length),0,0]
 const head=bytes([80,75,3,4,...common,...name])
 parts.push(head,blob)
 central.push(bytes([80,75,1,2,20,0,...common,...Array(10).fill(0),...u32(offset),...name]))
 offset+=head.length+size
 if(offset>4290000000||central.length>65535)throw Error()
 }
 const rows=data.history.slice()
 for(const [i,r] of rows.entries()){
 const folder='Rota-'+(rows.length-i)+'/'
 for(const [key,label] of [['a','Saida'],['b','Retorno']]){
 const f=r[key].file,ext=({'image/png':'png','image/jpeg':'jpg','image/webp':'webp','image/heic':'heic'})[f.type]||'img'
 await add(folder+label+'.'+ext,f)
 }
 await add(folder+'Resumo.txt',new Blob([[summary(r),gap(r),fuel(r),deliveries(count(r)),'Saída '+date(r.a)+' '+info(r.a),'Retorno '+date(r.b)+' '+info(r.b),'Destinos',r.route].join('\r\n')]))
 }
 const entries=u16(central.length),end=bytes([80,75,5,6,0,0,0,0,...entries,...entries,...u32(central.reduce((n,b)=>n+b.length,0)),...u32(offset),0,0])
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([...parts,...central,end],{type:'application/zip'}));a.download='Fiorino-'+rows.length+'-rotas.zip';a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 }catch{alert('Não foi possível exportar. Confira o espaço e o limite de 4 GB.')}
 finally{btn.disabled=false;btn.textContent='↓ Exportar ZIP'}
}
