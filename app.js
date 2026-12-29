const $=s=>document.querySelector(s),app=$('#app'),badge=$('#status')
let db,data,urls=[],limit=15
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const clockFormat=new Intl.DateTimeFormat('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
const date=p=>clockFormat.format(p.t),km=v=>Number(v).toLocaleString('pt-BR')+' km'
const fiorino={name:'Fiat Fiorino',plate:'RUH0E83'}
const draft=()=>({route:'',a:{},b:{},vehicle:{...fiorino}})
function vehicleLabel(r){
 const {name,plate}=r.vehicle||fiorino
 return esc(name)+' · '+esc(plate)
}
const places=r=>r.route.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
// Preserve the original classification of completed stops, even after a client changes.
function visitFlags(names,original){
 const visits=new Set((data.clientProfiles||[]).filter(c=>c.visitOnly).map(c=>clientNameKey(c.name)))
 const previous=new Map()
 if(original)places(original).forEach((name,i)=>{
  const key=clientNameKey(name)
  if(!previous.has(key))previous.set(key,[])
  previous.get(key).push(!!original.visits?.[i])
 })
 return names.map(name=>{
  const key=clientNameKey(name)
  return previous.get(key)?.shift()??visits.has(key)
 })
}
function count(r){
 const names=places(r)
 const flags=r===data?.current?visitFlags(names):r.visits
 return flags?names.reduce((n,_,i)=>n+Number(!flags[i]),0):names.length
}
const deliveries=n=>n+' entrega'+(n===1?'':'s')
const bars=n=>n+' barra'+(n===1?'':'s')+(n===1?' · reserva':'')
const level=p=>p.bars==null?p.f+'%':bars(p.bars)
const info=p=>km(p.k)+' · '+level(p)
const gap=r=>r.gap==null?'':km(r.gap)+' de outros desde o retorno anterior'
function fuel({a,b}){
 if(a.bars==null&&b.bars==null)return 'Variação do marcador: '+(b.f-a.f)+' pontos percentuais'
 if(a.bars==null||b.bars==null)return 'Combustível: '+level(a)+' → '+level(b)
 const d=b.bars-a.bars
 return 'Variação: '+(d>0?'+':'')+d+(Math.abs(d)===1?' barra':' barras')
}
// TailAdmin Free HTML dashboard, adapted for offline routes. See LICENSE-TailAdmin.txt.
const paths={
 clients:'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12.5 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M16 4a4 4 0 0 1 0 7m1 3a5 5 0 0 1 5 5v2',
 pencil:'m4 16 12-12a2.8 2.8 0 0 1 4 4L8 20l-5 1 1-5Zm10-10 4 4',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
 home:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 road:'M8 3 3 21M16 3l5 18M12 4v3m0 4v3m0 4v3',
 route:'M8 5h8a3.5 3.5 0 0 1 0 7H8a3.5 3.5 0 0 0 0 7h8M8 5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M21 19a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
 history:'M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v6l3 2',
 plus:'M12 5v14M5 12h14',back:'M20 12H4m7-7-7 7 7 7',right:'M9 6l6 6-6 6',
 go:'M4 12h16m-7-7 7 7-7 7',return:'M9 4 3 10l6 6M3 10h12q6 0 6 6v4',
 download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
 calendar:'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18',
 camera:'M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 photo:'M3 3h18v18H3zM3 17l6-6 5 5 3-3 4 4M16 7v1',
 van:'M2 17V5h12v12H8m-6 0h2m10-9h4l4 5v4h-2m-6 0h2M8 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0m12 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 pin:'M19 10q0 5-7 12Q5 15 5 10a7 7 0 1 1 14 0M14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
 fuel:'M3 21h12M5 21V3h8v18M5 10h8m0 3h2a2 2 0 0 1 2 2v2a2 2 0 0 0 4 0V9l-4-4',
 moon:'M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z',
 sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
 clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2'
}
function icon(key){
 if(key==='box')return `<svg
        class="size-6 text-gray-800 dark:text-white/90"
        xmlns="http://www.w3.org/2000/svg"
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
      >
        <path
          d="M12 21.072V11.029m0 0c-.23 0-.46-.053-.67-.159m.67.159c.23 0 .46-.053.671-.159m0 0a1.5 1.5 0 01-1.341 0m1.341 0l7.55-3.774M11.33 10.87L3.78 7.096m16.441 0a1.499 1.499 0 00-.592-.533L12.67 3.084a1.5 1.5 0 00-1.341 0L4.372 6.563c-.247.123-.45.309-.592.533m16.441 0a1.5 1.5 0 01.237.808v8.19a1.5 1.5 0 01-.83 1.341l-6.957 3.479a1.5 1.5 0 01-1.341 0l-6.958-3.479a1.5 1.5 0 01-.829-1.342V7.904c0-.292.085-.571.237-.808"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>`
 return `<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[key]}"/></svg>`
}
const brand='<div class="brand"><i>'+icon('van')+'</i>Rotas</div>'
$('#logo').innerHTML=brand
$('#mobile').innerHTML=brand
function theme(dark){
 document.querySelector('meta[name="theme-color"]').content=dark?'#182230':'#ffffff'
 document.body.classList.toggle('dark',dark)
 $('#darkMode').checked=dark
 localStorage.setItem('theme',dark?'dark':'light')
}
theme(localStorage.getItem('theme')==='dark')
$('#darkMode').onchange=e=>theme(e.target.checked)
function nav(page,active){
 const name=typeof page==='number'?'history':page
 $('nav').innerHTML=[['home','home','Painel'],['form',active?'return':'plus',active?'Retorno':'Saída'],['clients','clients','Clientes'],['history','history','Histórico']].map(([id,key,label])=>`<button class="menu-item ${name===id?'menu-item-active':''}" onclick="render('${id}')">${icon(key)}${label}</button>`).join('')
 $('#heading').textContent=({home:'Painel',history:'Histórico',clients:'Clientes',form:active?'Retorno':'Saída'})[name]
}
let period='month',anchor=Date.now()
function startOf(t,unit){
 const d=new Date(t)
 d.setHours(0,0,0,0)
 if(unit==='month')d.setDate(1)
 if(unit==='week')d.setDate(d.getDate()-(d.getDay()+6)%7)
 return +d
}
const monthFormat=new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric'})
const shortMonth=new Intl.DateTimeFormat('pt-BR',{month:'short'})
const shortDate=new Intl.DateTimeFormat('pt-BR',{day:'2-digit',month:'2-digit'})
function periodLabel(t,unit){
 const d=new Date(t)
 if(unit==='month')return monthFormat.format(d)
 if(unit==='day')return d.toLocaleDateString('pt-BR')
 const end=new Date(t);end.setDate(end.getDate()+6)
 return d.toLocaleDateString('pt-BR')+' – '+end.toLocaleDateString('pt-BR')
}
function intervals(history,current){
 const list=[]
 function compare(r,prev){
 if(!prev||!r.a.t)return
 const distance=r.a.k-prev.b.k
 if(distance>=0)list.push({from:prev.b,to:r.a,distance})
 }
 if(current.active)compare(current,history[0])
 history.forEach((r,i)=>compare(r,history[i+1]))
 return list
}
function totals(history,other,unit,t){
 const key=startOf(t,unit)
 const rows=history.filter(r=>startOf(r.b.t,unit)===key)
 const gaps=other.filter(x=>startOf(x.to.t,unit)===key)
 return {rows,gaps,stops:rows.reduce((n,r)=>n+count(r),0),mine:rows.reduce((n,r)=>n+(r.b.k-r.a.k),0),others:gaps.reduce((n,x)=>n+x.distance,0)}
}
let chartKey=null
const chartLabels={box:'Entregas',route:'Rotas',road:'Meus km',van:'Km de outros'}
function series(key,unit,at){
 const dates=[]
 const d=new Date(startOf(at,unit))
 const length=unit==='day'?7:6
 for(let i=0;i<length&&d.getFullYear()>0;i++){
  dates.unshift(+d)
  if(unit==='month')d.setMonth(d.getMonth()-1)
  else d.setDate(d.getDate()-(unit==='week'?7:1))
 }
 const sums=new Map(dates.map(t=>[t,0]))
 function add(time,value){
  const t=startOf(time,unit)
  if(sums.has(t))sums.set(t,sums.get(t)+value)
 }
 if(key==='van')intervals(data.history,data.current).forEach(x=>add(x.to.t,x.distance))
 else data.history.forEach(r=>add(r.b.t,key==='box'?count(r):key==='road'?r.b.k-r.a.k:1))
 return {dates,values:[...sums.values()]}
}
function chartView(key,unit,at){
 if(!key)return ''
 const {dates,values}=series(key,unit,at)
 const top=Math.max(2,Math.ceil(Math.max(...values)/2)*2)
 const initial=values.length-1
 const fmt=n=>n.toLocaleString('pt-BR')
 const title=chartLabels[key]+' por '+{day:'dia',week:'semana',month:'mês'}[unit]
 const end=new Date(dates[initial])
 if(unit==='week')end.setDate(end.getDate()+6)
 const rangeUnit=unit==='week'?'day':unit
 const bars=values.map((v,i)=>{
  const d=new Date(dates[i])
  const label=unit==='month'?shortMonth.format(d).replace('.',''):shortDate.format(d)
  const when=periodLabel(dates[i],unit)
  const value=key==='box'?deliveries(v):key==='route'?fmt(v)+(v===1?' rota':' rotas'):km(v)
  const text=when+' · '+value
  return `<button type="button" class="bucket" aria-label="${text}" aria-pressed="${i===initial}" data-value="${v}" onclick="inspectBar(this)" onfocus="inspectBar(this)" onpointerenter="if(event.pointerType==='mouse')inspectBar(this)"><span style="height:${v/top*100}%"></span><small>${label}</small></button>`
 }).join('')
 return `<section class="history-chart" data-series="${key}">
 <div class="line"><h2>${title}</h2><button class="plain" aria-label="Fechar gráfico" onclick="toggleChart(null)">✕</button></div>
 <small>${periodLabel(dates[0],rangeUnit)} a ${periodLabel(+end,rangeUnit)}</small>
 <output aria-live="polite"></output>
 <div class="plot"><div class="scale"><span>${fmt(top)}</span><span>${fmt(top/2)}</span><span>0</span></div><div class="bars">${bars}</div></div>
 </section>`
}
function inspectBar(el){
 const chart=el.closest('.history-chart')
 if(el.getAttribute('aria-pressed')==='true'&&chart.querySelector('output').textContent===el.getAttribute('aria-label'))return
 chart.querySelector('.bucket[aria-pressed=true]')?.setAttribute('aria-pressed','false')
 el.setAttribute('aria-pressed','true')
 chart.querySelector('output').textContent=el.getAttribute('aria-label')
}
function toggleChart(key){
 const previous=chartKey
 chartKey=chartKey===key?null:key
 const area=$('#historyChart')
 document.querySelectorAll('[data-metric]').forEach(b=>b.setAttribute('aria-expanded',String(chartKey===b.dataset.metric)))
 if(!chartKey){
  area.innerHTML=''
  document.querySelector('[data-metric="'+previous+'"]')?.focus({preventScroll:true})
  return
 }
 area.innerHTML=chartView(key,period,anchor)
 inspectBar(area.querySelector('[aria-pressed=true]'))
 area.scrollIntoView({block:'nearest'})
}
function periodWarning(){
 if(startOf(anchor,period)===startOf(Date.now(),period))return ''
 const message={day:'A data selecionada não é hoje.',week:'A semana selecionada não é a atual.',month:'O mês selecionado não é o atual.'}[period]
 return `<button id="periodWarning" class="plain" aria-label="${message}" aria-expanded="false" aria-controls="periodTip" onclick="this.setAttribute('aria-expanded',this.getAttribute('aria-expanded')!=='true')">
 <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M10.3 4a2 2 0 0 1 3.4 0l8 14a2 2 0 0 1-1.7 3H4a2 2 0 0 1-1.7-3zM12 9v5m0 3h.01"/></svg></button>
 <span id="periodTip">${message}
 <button type="button" class="primary" onclick="applyCurrentPeriod()">${{day:'Voltar para hoje',week:'Voltar à semana atual',month:'Voltar ao mês atual'}[period]}</button></span>`
}
function hidePeriodTip(){
 $('#periodWarning[aria-expanded=true]')?.setAttribute('aria-expanded','false')
}
document.addEventListener('scroll',hidePeriodTip,true)
document.addEventListener('touchmove',hidePeriodTip,{passive:true})
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#periodNotice'))hidePeriodTip()})
document.addEventListener('keydown',e=>{if(e.key==='Escape')hidePeriodTip()})
function report(full){
 const unit=full?period:'day',at=full?anchor:Date.now()
 const h=data.history,other=full?intervals(h,data.current):[]
 const current=startOf(at,unit)
 const {rows,gaps,stops,mine,others}=totals(h,other,unit,at)
 const metrics=[['box','Entregas',stops],['route','Rotas',rows.length],['road','Meus km',mine]]
 if(full)metrics.push(['van','Km de outros',others])
 return `<div class="report">
 ${full?`<div class="periods">${[['day','Diário'],['week','Semanal'],['month','Mensal']].map(([key,name])=>`<button aria-pressed="${unit===key}" onclick="period='${key}';limit=15;render('history')">${name}</button>`).join('')}</div>`:''}
 ${full?`<div class="line"><h2>Resumo</h2><div class="period-picker"><span id="periodNotice">${periodWarning()}</span><button id="pickPeriod" aria-haspopup="dialog" onclick="openCalendar()">${icon('calendar')}<span>${periodLabel(current,unit)}</span>${icon('right')}</button></div></div>`:'<h2>Resumo de hoje</h2>'}
 <div class="metrics">${metrics.map(([key,label,value])=>{
 const content=`<i>${icon(key)}</i><span>${label}</span><strong>${value.toLocaleString('pt-BR')}</strong>`
 return full?`<button class="metric" data-metric="${key}" aria-expanded="${chartKey===key}" aria-controls="historyChart" onclick="toggleChart('${key}')">${content}<svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 13V9M8 13V3M13 13V6"/></svg></button>`:`<section class="metric">${content}</section>`
 }).join('')}</div>
 ${full?`<div id="historyChart">${chartView(chartKey,unit,at)}</div>`:''}
 ${unit==='month'?`<button class="primary excel" onclick="exportMonth(this,${current})">${icon('download')}Exportar mês em Excel</button>`:''}
 ${full?'<small>As rotas e entregas contam na data do retorno. Os km de outros contam na próxima saída.</small>':''}
 </div>${routes(rows,full)}`
}
function gauge(p,hint){
 const n=p.bars
 return `<div class="meter" role="group" aria-label="Nível do tanque">
 <div class="tank">${['F','','1/2',''].map((mark,i)=>`<div class="quarter" data-mark="${mark}">${Array.from({length:4},(_,j)=>{
 const v=Math.max(1,15-i*4-j)
 return `<button aria-label="${bars(v)}" aria-pressed="${n===v}" type="button" class="segment ${n>=v?'lit':hint>=v?'hint':''} ${hint===v&&i*4+j<15?'initial-level':''}" data-bar="${v}"></button>`
 }).join('')}</div>`).join('')}
 <button type="button" class="empty-tank ${hint===0?'hint':''}" data-bar="0" aria-pressed="${n===0}" aria-label="Tanque vazio">E</button>
 <svg aria-hidden="true" viewBox="0 0 32 32" width="32" height="32"><path d="M2 28h19v-3h-2V5q0-3-3-3H7Q4 2 4 5v20H2z"/><path fill="white" d="M7 5h9v9H7z"/><path d="M18 15h2q3 0 3 3v5a3 3 0 0 0 6 0V11l-6-6" fill="none" stroke="black" stroke-width="2"/><circle cx="27" cy="11" r="3"/></svg>
 </div></div>`
}
function routeDuration(r){
 const minutes=Math.floor((r.b.t-r.a.t)/60000)
 if(minutes<1)return '< 1 min'
 if(minutes<60)return minutes+' min'
 const rest=minutes%60
 return Math.floor(minutes/60)+'h'+(rest?String(rest).padStart(2,'0'):'')
}
function save(snapshot=data){
 const tx=db.transaction('routes','readwrite')
 const entry=snapshot.testMode?snapshot:{...snapshot,nativeRevision:androidDiary.stamp()}
 // A drag can change the draft again before IndexedDB acknowledges this write.
 const staged=androidDiary.linked&&!entry.testMode?androidDiary.freezeEntry(entry):entry
 tx.objectStore('routes').put(entry,snapshot.testMode===true?'demo':'diary')
 return new Promise(ok=>{
 tx.oncomplete=()=>{ok(true);androidDiary.saved(staged)}
 tx.onabort=()=>{alert('Falha ao salvar. Verifique o espaço no aparelho.');ok(false)}
 })
}
const req=indexedDB.open('fiorino',1)
req.onupgradeneeded=()=>req.result.createObjectStore('routes')
req.onerror=()=>app.textContent='Armazenamento indisponível. Use uma janela normal do navegador.'
req.onsuccess=async()=>{
 db=req.result
 await androidDiary.boot()
 loadReminders()
 openDiary(launchParams.get('arrival')!=='1'&&sessionStorage.getItem('testMode')==='1',true)
}
if(location.hostname==='appassets.androidplatform.net'){
 badge.textContent='✓ Pronto offline';badge.className='ready'
}else if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(reg=>{watchUpdates(reg);return navigator.serviceWorker.ready}).then(()=>{
 badge.textContent='✓ Pronto offline';badge.className='ready'
}).catch(()=>badge.textContent='Offline indisponível')
else badge.textContent='Sem modo offline'
function releasePhotos(){
 for(const url of urls)URL.revokeObjectURL(url)
 urls=[]
}
function replacePhoto(p){
 releasePhotos()
 $('#picture').innerHTML=photo(p)
}
function photo(p){
 if(!p.file)return p.t?`<div><small>${date(p)} · Sem foto</small></div>`:''
 const url=URL.createObjectURL(p.file);urls.push(url)
 return `<img class="preview" alt="Painel" src="${url}"><small>Registro em ${date(p)}</small>`
}
function formatStops(text){
 return text.normalize('NFC').replace(/[^\p{L}0-9() \n]/gu,'').toLocaleLowerCase('pt-BR')
  .replace(/(^|[\s(])\p{L}/gu,initial=>initial.toLocaleUpperCase('pt-BR'))
}
function bindFilteredInput(field,format,commit){
 function update(){
  const raw=field.value
  const formatted=format(raw)
  if(formatted!==raw){
   const {selectionStart,selectionEnd,selectionDirection,scrollTop}=field
   const offset=i=>formatted.length===raw.length?i:format(raw.slice(0,i)).length
   field.value=formatted
   field.setSelectionRange(offset(selectionStart),offset(selectionEnd),selectionDirection)
   field.scrollTop=scrollTop
  }
  commit(formatted)
 }
 field.oninput=update
 field.oncompositionend=update
 field.onblur=update
}
function bindKm(odometer,commit){
 odometer.onkeydown=e=>{
  if(!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.key.length===1&&/\D/.test(e.key))e.preventDefault()
 }
 odometer.onbeforeinput=e=>{
  if(!e.cancelable||!e.data||!e.inputType.startsWith('insert')||!(/\D/.test(e.data)))return
  e.preventDefault()
  const digits=e.data.replace(/\D/g,'')
  if(!digits)return
  odometer.setRangeText(digits,odometer.selectionStart,odometer.selectionEnd,'end')
  odometer.dispatchEvent(new Event('input',{bubbles:true}))
 }
 bindFilteredInput(odometer,text=>text.replace(/\D/g,'').slice(0,7),commit,false)
}

function suggestStops(field,directory,onSelect,preview){
 let rankedClients
 const list=document.createElement('div')
 list.className='suggestions'
 list.setAttribute('aria-label','Clientes frequentes')
 field.after(list)
 let completion
 function clear(){
  list.replaceChildren()
  if(completion)preview(null)
  completion=null
 }
 function accept(e){
  if(!completion||e.isComposing||!e.cancelable||field.selectionStart!==completion.end||
     field.selectionEnd!==completion.end||field.value!==completion.value)return
  e.preventDefault()
  completion.option.click()
 }
 if(preview)field.addEventListener('selectionchange',()=>{
  if(completion&&(field.selectionStart!==completion.end||field.selectionEnd!==completion.end))clear()
 })
 if(preview)field.addEventListener('beforeinput',e=>{
  if(e.inputType==='insertLineBreak'||e.inputType==='insertParagraph')accept(e)
 })
 function update(){
  clear()
  const pos=field.selectionStart
  if(field.selectionEnd!==pos)return
  const start=field.value.slice(0,pos).lastIndexOf('\n')+1
  const end=field.value.indexOf('\n',pos)
  const lineEnd=end<0?field.value.length:end
  const query=clientSearchKey(field.value.slice(start,lineEnd))
  if(!query)return
  rankedClients??=[...(directory||clientDirectory()).values()].sort((a,b)=>b.n-a.n||a.name.localeCompare(b.name,'pt-BR'))
  const inline=preview&&pos===lineEnd&&document.activeElement===field&&
   !rankedClients.some(c=>c.search===query)
  let candidates=rankedClients
  if(onSelect){
   const exact=[],prefix=[],similar=[],other=[]
   for(const c of rankedClients){
    if(c.search===query)exact.push(c)
    else if(c.search.startsWith(query))prefix.push(c)
    else if(similarClientName(c.search,query))similar.push(c)
    else if(c.search.includes(query))other.push(c)
   }
   candidates=exact.concat(prefix,similar,other)
  }
  for(const c of candidates){
   if(!onSelect&&(c.search===query||!c.search.startsWith(query)))continue
   const option=document.createElement('button')
   option.type='button'
   if(c.visitOnly)option.classList.add('visit-stop')
   option.textContent=c.name
   const info=document.createElement('small')
   info.textContent=c.visitOnly?'Só visita':deliveries(c.n)
   option.append(info)
   option.onpointerdown=e=>e.preventDefault()
   option.onclick=()=>{
    if(onSelect)return onSelect(c)
    // Reuse the existing line break when editing an earlier stop.
    field.setRangeText(c.name+'\n',start,lineEnd+(end>=0?1:0),'end')
    field.focus({preventScroll:true})
    field.dispatchEvent(new Event('input',{bubbles:true}))
    clear()
   }
   if(inline&&!list.childElementCount){
    const typed=field.value.slice(start,lineEnd).trimStart()
    if(c.search.startsWith(clientSearchKey(typed))&&typed===typed.trimEnd()){
     completion={option,end:lineEnd,value:field.value}
     preview({line:field.value.slice(0,start).split('\n').length-1,suffix:c.name.slice(query.length)})
    }
   }
   list.append(option)
   if(list.childElementCount===4)break
  }
 }
 for(const event of ['input','click','focus'])field.addEventListener(event,update)
 field.addEventListener('keydown',e=>{
  if(e.key==='Enter'&&!e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.altKey)accept(e)
  if(e.key==='Escape')clear()
  if(e.key==='ArrowDown'&&list.firstChild){e.preventDefault();list.firstChild.focus()}
 })
 field.addEventListener('keyup',e=>{if(e.key.startsWith('Arrow')&&document.activeElement===field)update()})
 field.parentElement.addEventListener('focusout',e=>{
  if(e.relatedTarget!==field&&!list.contains(e.relatedTarget))clear()
 })
}
function editRoute(index){
 releasePhotos()
 const original=data.history[index]
 const item=structuredClone(original)
 const previous=data.history[index+1]
 const next=index?data.history[index-1]:data.current.active?data.current:null
 function fields(side,label){
  const point=item[side]
  return `<div><h2>${label}</h2>
   <label>Hodômetro (km)<input id="km-${side}" inputmode="numeric" required pattern="[0-9]{1,7}" value="${esc(point.k)}"></label>
   <label>Combustível<select id="fuel-${side}">${point.bars==null?'<option value="">Manter original</option>':''}
   ${Array.from({length:16},(_,v)=>'<option value="'+v+'" '+(point.bars===v?'selected':'')+'>'+bars(v)+'</option>').join('')}</select></label></div>`
 }
 app.innerHTML=`<form id="editRoute"><section><h1>Editar rota</h1><small>${date(item.a)} · Fotos e horários originais mantidos</small>
 <div class="edit-points">${fields('a','Saída')}${fields('b','Retorno')}</div></section>
 ${stops(item,true)}<p id="editError" role="alert"></p>
 <div class="actions"><button type="button" id="cancelEdit">Cancelar</button><button class="primary">Salvar alterações</button></div></form>`
 scrollTo(0,0)
 bindStops($('#route'),item,original)
 for(const side of ['a','b'])bindKm($('#km-'+side),value=>item[side].k=value)
 $('#cancelEdit').onclick=()=>render(index)
 $('#editRoute').onsubmit=async e=>{
  e.preventDefault()
  const error=message=>$('#editError').textContent=message
  if(!places(item).length)return error('Informe pelo menos um destino.')
  if(+item.b.k<+item.a.k)return error('O retorno deve ser igual ou maior que a saída.')
  if(previous&&+item.a.k<+previous.b.k)return error('A saída deve ser de pelo menos '+km(previous.b.k)+'.')
  if(next&&+item.b.k>+next.a.k)return error('O retorno não pode passar da próxima saída de '+km(next.a.k)+'.')
  for(const side of ['a','b']){
   const value=$('#fuel-'+side).value
   if(value!==''){item[side].bars=+value;delete item[side].f}
  }
  item.originalKm=original.originalKm??original.a.k
  item.editedAt=Math.max(Date.now(),(original.editedAt||0)+1)
  item.route=places(item).join('\n')
  item.deliveries=count(item)
  if(previous)item.gap=item.a.k-previous.b.k
  const oldNext=next&&{...next}
  if(next&&+item.b.k!==+original.b.k){
   next.gap=next.a.k-item.b.k
   next.editedAt=Math.max(Date.now(),(next.editedAt||0)+1)
  }
  lock(true)
  data.history[index]=item
  if(!await save()){
   data.history[index]=original
   if(next){if(index)data.history[index-1]=oldNext;else data.current=oldNext}
   lock(false)
   return
  }
  render(index)
  window.syncDrive?.()
  notice('Rota atualizada.')
 }
}

// Keep the preview outside the field value until the user accepts it.
function bindStops(field,r,original=null){
 const mirror=field.previousElementSibling
 let ghost
 function syncScroll(){
  mirror.scrollTop=field.scrollTop
 }
 function highlight(){
  const flags=original?r.visits:visitFlags(places(r))
  const active=!!ghost||!!flags?.includes(true)
  field.classList.toggle('mirrored',active)
  mirror.hidden=!active
  if(!active)return
  let i=0
  mirror.replaceChildren(...field.value.split('\n').map((line,index)=>{
   const span=document.createElement('span')
   if(line.trim()&&flags?.[i++])span.className='visit-stop'
   span.textContent=line
   if(ghost?.line===index){
    const hint=document.createElement('span')
    hint.className='stop-completion'
    hint.textContent=ghost.suffix
    span.append(hint)
   }
   span.append('\n')
   return span
  }),document.createTextNode('\u200b'))
  syncScroll()
 }
 field.addEventListener('scroll',syncScroll)
 new ResizeObserver(()=>{
  mirror.style.width=field.clientWidth+'px'
  mirror.style.height=field.clientHeight+'px'
  syncScroll()
 }).observe(field)
 highlight()
 bindFilteredInput(field,formatStops,value=>{
  if(r.route===value)return
  r.route=value
  if(!original&&r.active&&$('#planLinks'))$('#planLinks').innerHTML=routePlanner.navigation(r)
  if(original)r.visits=visitFlags(places(r),original)
  highlight()
  $('#counter').textContent=deliveries(count(r))
  if(!original)save()
 })
 suggestStops(field,null,null,value=>{ghost=value;highlight()})
 watchDuplicates(field)
}
function stops(r,editing=false){return `<section><div class="line"><label for="route">${icon('pin')}Destinos</label><b id="counter">${deliveries(count(r))}</b></div><div class="stop-editor"><div class="stop-mirror" aria-hidden="true" hidden></div><textarea id="route" autocorrect="off" autocomplete="off" spellcheck="false" autocapitalize="off">${esc(r.route)}</textarea></div><small>Um destino por linha. ${editing?'Salve para confirmar as alterações.':r.active?'Remova os locais que não visitou.':'A lista é salva automaticamente.'}</small>${editing?'':'<button id="optimize" type="button" onclick="routePlanner.open()">'+icon('pin')+'Otimizar rota</button>'}${!editing&&r.active?'<div id="planLinks">'+routePlanner.navigation(r)+'</div>':''}</section>`}
const back='<button class="plain" onclick="render()">'+icon('back')+' Painel</button>'
function destinationList(item,compact=false){
 const original=item.initialStops
 const final=places(item)
 const label=(name,i)=>item.visits?.[i]?name+' (visita)':name
 if(!original)return esc(final.map(label).join(compact?', ':'\n'))
 const key=name=>name.normalize().toLocaleLowerCase('pt-BR').replace(/\s+/g,' ')
 const remaining=new Map()
 for(const name of original)remaining.set(key(name),(remaining.get(key(name))||0)+1)
 function take(name){
  const id=key(name),n=remaining.get(id)
  if(!n)return false
  remaining.set(id,n-1)
  return true
 }
 function change(name,added){
  const cls=added?'added':'removed',label=added?'Adicionado':'Removido'
  return '<span class="stop-change '+cls+'"><span role="img" aria-label="'+label+'">'+(added?'+':'−')+'</span> '+esc(name)+'</span>'
 }
 const rows=final.map((name,i)=>take(name)?esc(label(name,i)):change(label(name,i),true))
 for(const name of original)if(take(name))rows.push(change(name,false))
 return rows.join(compact?', ':'\n')
}
function routeRow(item){
 const index=data.history.indexOf(item)
 return `<button class="row" data-record="${index}" onclick="render(${index})"><i>${icon('route')}</i><span><b>${destinationList(item,true)}</b><small>${date(item.a)} · ${deliveries(count(item))}</small><small>${vehicleLabel(item)}</small></span><strong>${km(item.b.k-item.a.k)}<small>${esc(routeDuration(item))}</small></strong>${icon('right')}</button>`
}
function routeOptions(row){
 const item=data.history[Number(row.dataset.record)]
 if(!item||!row.isConnected||document.querySelector('dialog[open]'))return
 const menu=document.createElement('dialog')
 menu.id='routeOptions'
 menu.setAttribute('aria-labelledby','routeOptionsTitle')
 menu.innerHTML=`<div class="line"><h2 id="routeOptionsTitle">Opções da rota</h2><button class="plain" aria-label="Fechar">✕</button></div>
 <small>${date(item.a)} · ${km(item.b.k-item.a.k)}<br>${vehicleLabel(item)}</small><p>${destinationList(item,true)}</p>
 <button data-action="edit">${icon('pencil')}Editar rota</button>
 <button class="danger" data-action="delete">Excluir rota</button>`
 menu.onclose=()=>menu.remove()
 menu.onclick=e=>{
  const button=e.target.closest('button')
  if(!button)return
  menu.close()
  const index=data.history.indexOf(item)
  if(index<0)return
  if(button.dataset.action==='edit')editRoute(index)
  if(button.dataset.action==='delete')changeRoute(index,'delete')
 }
 document.body.append(menu)
 menu.showModal()
 androidDiary.tick()
}
// Delegation also covers records appended by Mostrar mais.
function bindRouteOptions(){
 let press,held=false
 // A touch release can synthesize a click on the newly opened dialog.
 document.addEventListener('pointerdown',()=>{held=false},true)
 document.addEventListener('click',e=>{
  if(!held||!e.detail)return
  held=false
  e.preventDefault()
  e.stopImmediatePropagation()
 },true)
 function clear(){
  clearTimeout(press?.timer)
  press=null
 }
 app.addEventListener('pointerdown',e=>{
  clear()
  const row=e.target.closest('[data-record]')
  if(!row||!e.isPrimary||e.button!==0)return
  press={id:e.pointerId,x:e.clientX,y:e.clientY,timer:setTimeout(()=>{
   clear()
   held=true
   routeOptions(row)
  },550)}
 })
 document.addEventListener('pointermove',e=>{
  if(press?.id===e.pointerId&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>10)clear()
 })
 for(const type of ['pointerup','pointercancel','scroll'])document.addEventListener(type,clear,true)
 window.addEventListener('blur',clear)
 app.addEventListener('contextmenu',e=>{
  const row=e.target.closest('[data-record]')
  if(!row)return
  e.preventDefault()
  if(e.pointerType==='touch'||press&&e.button!==2)return
  clear()
  routeOptions(row)
 })
}
bindRouteOptions()
function showMoreRoutes(button){
 const current=startOf(anchor,period)
 const rows=data.history.filter(r=>startOf(r.b.t,period)===current)
 const previous=button.previousElementSibling
 const next=rows.slice(limit,limit+15)
 button.insertAdjacentHTML('beforebegin',next.map(routeRow).join(''))
 limit+=next.length
 if(next.length)previous.nextElementSibling.focus({preventScroll:true})
 if(limit>=rows.length)button.remove()
}
function routes(h,full){
 return `<section class="recent"><div class="line"><h2>${full?'Rotas do período':'Rotas de hoje'}</h2></div>
 ${h.length?(full?h.slice(0,limit):h).map(routeRow).join(''):`<div class="empty"><i>${icon('route')}</i><b>Nenhuma rota concluída${full?' no período':' hoje'}</b><small>Ao registrar o retorno, sua rota aparecerá aqui.</small></div>`}
 ${full&&h.length>limit?`<button style="overflow-anchor:none" onclick="showMoreRoutes(this)">Mostrar mais</button>`:''}</section>`
}
let elapsedTimer
function updateElapsed(){
 clearTimeout(elapsedTimer)
 const clock=$('#tripElapsed')
 if(!clock||document.hidden||!data.current.active)return
 const elapsed=Math.max(0,Date.now()-data.current.a.t)
 const minutes=Math.floor(elapsed/60000)
 clock.textContent=String(Math.floor(minutes/60)).padStart(2,'0')+'h '+String(minutes%60).padStart(2,'0')+'min'
 elapsedTimer=setTimeout(updateElapsed,60000-elapsed%60000)
}
function home(r,h,last){
 const vehicle=r.vehicle||fiorino
 return `<section class="hero ${r.active?'returning':''}">
 ${r.active?'<div class="trip-status"><div class="state">Em andamento</div><strong id="tripElapsed" role="timer" aria-label="Tempo de rota"></strong></div>':'<div class="state">Disponível</div>'}
 <h1>${esc(vehicle.name)}</h1>
 <div class="route-vehicle">${esc(vehicle.plate)}</div>
 <p>${r.active?info(r.a)+'<br>Saída em '+date(r.a):last?'Último retorno · '+km(last.b.k)+'<br>'+date(last.b):'Pronto para a próxima entrega?'}</p>
 ${r.active?`<button class="open-trip" aria-label="Abrir rota em andamento" onclick="render('form')">${icon('right')}</button>`:
 `<button class="primary" onclick="render('form')">${icon('plus')}${r.a.t||r.a.k?'Continuar saída':'Registrar saída'}</button>`}</section>
 ${r.active&&r.a.file?'<section><h2>Painel na saída</h2>'+photo(r.a)+'</section>':''}
 <div id="today">${report(false)}</div>`
}
const requirePhoto=$('#requirePhoto')
requirePhoto.checked=localStorage.getItem('requirePhoto')==='1'
requirePhoto.onchange=()=>{
 localStorage.setItem('requirePhoto',requirePhoto.checked?'1':'0')
 androidDiary.changed()
 if($('#record'))render('form')
}
function form(r,p,last){
 return `<form id="record" class="${r.active?'arrival':'departure'}">
 <div class="stage"><i>${icon(r.active?'return':'go')}</i><div><h1>${r.active?'Registrar retorno':'Registrar saída'}</h1><small class="stage-vehicle">${vehicleLabel(r)}</small><small>${r.active?'Saída com '+info(r.a):last?'Último retorno com '+info(last.b):'Início de uma nova rota'}</small></div><b>${r.active?'2 de 2':'1 de 2'}</b></div>
 <div class="formgrid"><section class="panel"><div id="photoPanel" ${requirePhoto.checked||p.file?'':'hidden'}><h2>${icon('camera')}Painel ${r.active?'na chegada':'na saída'}</h2><div id="picture">${photo(p)}</div>
 <div class="uploads" ${requirePhoto.checked?'':'hidden'}><button type="button" id="openNativeCamera">${icon('camera')}Abrir câmera</button><input type="file" accept="image/*" capture="environment" id="camera" hidden>
 <button type="button" onclick="$('#file').click()">${icon('photo')}Escolher foto</button><input type="file" accept="image/*" id="file" hidden></div>
 <button type="button" class="plain" id="removePhoto" style="display:${p.file?'flex':'none'}">Remover foto</button>
 <small>${requirePhoto.checked?'Foto obrigatória. Vale o horário da seleção da foto.':'Foto já anexada. Remova para usar o horário do registro.'}</small></div>
 <div class="instruments"><div><label for="k">Hodômetro ${r.active?'final':'inicial'} (km)</label><div class="km-control"><input id="k" required inputmode="numeric" pattern="[0-9]{1,7}" value="${esc(p.k||'')}" placeholder="${esc((r.active?r.a:last?.b)?.k??'Sem pontos')}">${grip('kmGrip','quilometragem')}</div>
 <div id="distance"></div></div>
 <div class="fuel"><strong>Combustível</strong><div class="adjust"><div id="gauge">${gauge(p,(r.active?r.a:last?.b)?.bars)}</div>
 <div class="steps"><button type="button" data-step="1" aria-label="Aumentar combustível">+</button>${grip('fuelGrip','combustível')}<button type="button" data-step="-1" aria-label="Diminuir combustível">−</button></div></div></div></div></section>
 ${stops(r)}</div><div class="actions"><button type="button" onclick="render()">Voltar</button><button class="primary" id="submit">${r.active?'Concluir rota':'Iniciar rota'}${icon('go')}</button></div></form>
 ${r.active?`<div class="actions"><button type="button" class="danger" onclick="changeRoute(0,'cancel')">Cancelar rota</button></div>`:''}`
}
function detail(item){
 return `<div class="line"><button class="plain" onclick="render('history')">${icon('back')} Histórico</button><button onclick="editRoute(${data.history.indexOf(item)})">Editar rota</button></div>
 <section><div class="line"><div><h1>${km(item.b.k-item.a.k)}</h1><small>${esc(routeDuration(item))}</small></div><b id="counter">${deliveries(count(item))}</b></div><p class="route-vehicle">${icon('van')}${vehicleLabel(item)}</p><p>${fuel(item)}<br>${gap(item)}</p><h2>${icon('pin')}Destinos</h2><div class="note">${destinationList(item)}</div></section><div class="grid">${['a','b'].map(s=>`<section><h2>${icon(s==='a'?'go':'return')}${s==='a'?'Saída':'Retorno'}</h2>${info(item[s])}${photo(item[s])}</section>`).join('')}</div>${recordActions(item)}`
}
function render(page='home'){
 releasePhotos()
 const {current:r,history:h}=data,last=h[0],p=r.active?r.b:r.a
 lock(false)
 nav(page,r.active)
 checkReminder()
 app.innerHTML=(page==='clients'?clientsPage():page==='history'?report(true):page==='home'?home(r,h,last):page==='form'?form(r,p,last):detail(h[page]))+'<footer><small>Dados locais. Mantenha o backup do Drive atualizado.</small></footer>'
 updateElapsed()
 if(page==='clients')bindClients()
 if(page==='history'&&chartKey)inspectBar($('#historyChart .bucket[aria-pressed=true]'))
 scrollTo(0,0)
 if($('#route'))bindStops($('#route'),r)
 if(page!=='form')return
 function distance(){
 const prev=r.active?r.a:last?.b
 $('#distance').textContent=p.k&&prev&&+p.k>=+prev.k?(r.active?km(p.k-prev.k)+' nesta rota':''):''
 }
 distance()
 bindKm($('#k'),value=>{
  if((p.k??'')===value)return
  p.k=value
  distance()
  save()
 })
 const minKm=Number((r.active?r.a:last?.b)?.k||0)
 bindGrip('kmGrip',step=>{
  const value=Math.max(minKm,Math.min(9999999,Number(p.k||minKm)+step))
  if(!Number.isFinite(value))return
  if(+p.k!==value)androidDiary.tick()
  $('#k').value=p.k=String(value)
  distance()
  save()
 })
 function setFuel(value){
  const level=Math.max(0,Math.min(15,value))
  if(p.bars!==level)androidDiary.tick()
  p.bars=level
  delete p.f
  $('#gauge').innerHTML=gauge(p,(r.active?r.a:last?.b)?.bars)
  save()
 }
 const adjustFuel=step=>setFuel((p.bars??0)+step)
 bindGrip('fuelGrip',adjustFuel)
 $('.adjust').onclick=e=>{
 const key=e.target.closest('[data-bar],[data-step]')
 if(!key)return
 if(key.dataset.step)adjustFuel(+key.dataset.step)
 else setFuel(+key.dataset.bar)
 if(e.detail===0&&!key.dataset.step)$('#gauge [aria-pressed=true]').focus({preventScroll:true})
 }
 $('#removePhoto').onclick=async()=>{
 const old={...p}
 lock(true)
 delete p.file
 delete p.t
 if(!await save())Object.assign(p,old)
 $('#photoPanel').hidden=!requirePhoto.checked&&!p.file
 replacePhoto(p)
 $('#removePhoto').style.display=p.file?'flex':'none'
 lock(false)
 }
 $('#openNativeCamera').onclick=async()=>{
  if(!androidDiary.linked)return $('#camera').click()
  const button=$('#openNativeCamera')
  button.disabled=true
  try{
   const file=await androidDiary.camera()
   if(button.isConnected && data.current===r)await attach(file)
  }catch(error){
   if(error.message!=='cancel')notice(error.message==='denied'?'Permita a câmera nas configurações do Android.':'Não foi possível abrir a câmera. Você pode escolher uma foto.')
  }finally{button.disabled=false}
 }
 for(const id of ['camera','file'])$('#'+id).onchange=async e=>{
  const file=e.target.files[0]
  e.target.value=''
  if(file)await attach(file)
 }
 async function attach(file){
 const t=Date.now(),old={...p}
 lock(true)
 try{
 const image=await createImageBitmap(file);image.close()
 Object.assign(p,{t,file})
 if(!await save())Object.assign(p,{t:null,file:null},old)
 replacePhoto(p)
 $('#removePhoto').style.display=p.file?'flex':'none'
 }catch{alert('Não foi possível abrir a foto. Tente outra imagem.')}
 finally{lock(false)}
 }
 $('#record').onsubmit=async (e,mapsUrl)=>{
 e.preventDefault()
 const prev=r.active?r.a:last?.b
 const stamp=p.file?p.t:Date.now()
 if(requirePhoto.checked&&!p.file){
  $('#photoPanel button').focus()
  return alert(r.active?'Adicione a foto do painel no retorno.':'Adicione a foto do painel na saída.')
 }
 if(p.bars==null)return alert('Selecione as barras de combustível.')
 r.route=formatStops(r.route)
 if(!places(r).length)return alert('Informe pelo menos um destino.')
 if(prev&&+p.k<+prev.k)return alert('Hodômetro abaixo da leitura anterior.')
 if(prev&&stamp<prev.t)return alert('Confira o relógio do aparelho e o horário do registro anterior.')
 if(!r.active&&last)r.gap=p.k-last.b.k
 lock(true)
 const old=structuredClone(data),finish=r.active
 r.vehicle??={...fiorino}
 if(!p.file)p.t=stamp
 if(finish){
  if(r.editedAt)r.editedAt=Math.max(Date.now(),r.editedAt+1)
  r.visits=visitFlags(places(r))
  const delivered=new Set(places(r).map(clientNameKey))
  data.excludedClients=data.excludedClients?.filter(key=>!delivered.has(key))
  r.active=false;r.deliveries=count(r);r.route=places(r).join('\n');anchor=r.b.t;h.unshift(r);data.current=draft()
 }else{if(mapsUrl)r.planned=true;r.initialStops=places(r);r.active=true;anchor=r.a.t}
 if(await save()){window.syncDrive?.();render(finish?0:'home');navigator.storage?.persist?.().catch(()=>{});if(mapsUrl)location.assign(mapsUrl)}
 else{data=old;render('form')}
 }
}
function lock(flag){
 document.querySelectorAll('button:not(#storeSave),input,textarea').forEach(el=>{
  if(el.disabled!==flag)el.disabled=flag
 })
 storeFence.lock(flag)
}
$('dialog').onclose=()=>{if(!$('dialog').open)$('dialog img').removeAttribute('src')}
app.onclick=e=>{if(e.target.matches('.preview')){$('dialog img').src=e.target.src;$('dialog').showModal()}}

function refreshToday(){
 const notice=$('#periodNotice')
 if(notice)notice.innerHTML=periodWarning()
 const today=$('#today')
 if(today)today.innerHTML=report(false)
}
function scheduleDay(){
 const next=new Date()
 next.setHours(24,0,0,0)
 setTimeout(()=>{refreshToday();scheduleDay()},Math.max(1000,next-Date.now()+100))
}
document.addEventListener('visibilitychange',()=>{updateElapsed();if(!document.hidden)refreshToday()})
scheduleDay()
