const calendar=document.getElementById('calendar')
const monthsPT=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro']
let cursor,calView,markedDays
let lastPick
calendar.oncancel=e=>e.preventDefault()
calendar.onclose=()=>{
 if(calendar.open)return
 markedDays=null
 calendar.replaceChildren()
 $('#pickPeriod')?.focus({preventScroll:true})
}
function openCalendar(){
 lastPick=null
 cursor=new Date(startOf(anchor,'month'))
 calView=period==='month'?'months':'days'
 markedDays=new Set()
 for(const r of data.history)markedDays.add(startOf(r.b.t,'day'))
 drawCalendar()
 calendar.showModal()
}
function applyCurrentPeriod(){
 anchor=Date.now()
 limit=15
 render('history')
 if(calendar.open)calendar.close()
 else $('#pickPeriod')?.focus({preventScroll:true})
}
function choosePeriod(t){
 anchor=t
 limit=15
 calView=period==='month'?'months':'days'
 render('history')
 drawCalendar()
 calendar.querySelector('[aria-pressed=true]')?.focus({preventScroll:true})
}
function drawCalendar(){
 const year=cursor.getFullYear(),month=cursor.getMonth()
 const days=calView==='days',years=calView==='years'
 const target=startOf(anchor,period),today=startOf(Date.now(),'day')
 const block=year-year%12
 const heading=days?monthsPT[month]+' '+year:years?Math.max(block,1)+' – '+Math.min(block+11,9999):year
 const title=years?'Escolha o ano':!days?'Escolha o mês':period==='week'?'Escolha a semana':'Escolha a data'
 const unit=days?'mês':years?'grupo de anos':'ano'
 const first=days?year===1&&month===0:years?block===0:year===1
 const last=days?year===9999&&month===11:years?block+11>=9999:year===9999
 let grid=''
 if(days){
  grid='<div class="cal-days"><div class="cal-labels">'+['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'].map(d=>'<span>'+d+'</span>').join('')+'</div>'
  const day=new Date(startOf(+cursor,'week'))
  const end=new Date(cursor);end.setMonth(month+1)
  while(day<end){
   const monday=+day
   let cells=''
   for(let i=0;i<7;i++){
    const t=+day
    const classes=['day',day.getMonth()!==month?'outside':'',today===t?'today':'',markedDays.has(t)?'recorded':''].join(' ')
    if(period==='week')cells+='<span class="'+classes+'">'+day.getDate()+'</span>'
    else cells+='<button class="'+classes+'" data-date="'+t+'" aria-pressed="'+(target===t)+'" aria-label="'+periodLabel(t,'day')+'" '+(day.getFullYear()<1||day.getFullYear()>9999?'disabled':'')+'>'+day.getDate()+'</button>'
    day.setDate(day.getDate()+1)
   }
   grid+=period==='week'?`<button class="cal-week" data-date="${monday}" aria-label="Semana de ${periodLabel(monday,'week')}" aria-pressed="${monday===target}">${cells}</button>`:`<div class="cal-row">${cells}</div>`
  }
  grid+='</div>'
 }else{
  grid='<div class="cal-grid">'
  for(let i=0;i<12;i++){
   const value=years?block+i:i
   if(years&&(value<1||value>9999))continue
   const selected=years?value===year:year===new Date(anchor).getFullYear()&&i===new Date(anchor).getMonth()
   grid+=`<button data-choice="${value}" aria-pressed="${selected}">${years?value:monthsPT[i]}</button>`
  }
  grid+='</div>'
 }
 calendar.innerHTML=`<div class="line"><h2 id="calTitle">${title}</h2>
 <button class="plain" data-action="now">${{day:'Hoje',week:'Esta semana',month:'Este mês'}[period]}</button>
 <button class="plain" data-action="close" aria-label="Fechar calendário">✕</button></div>
 <div class="cal-nav"><button data-action="prev" aria-label="${unit} anterior" ${first?'disabled':''}>${icon('right')}</button>
 <button class="cal-heading" data-action="zoom" aria-label="${heading}, ${days?'escolher mês':years?'voltar aos meses':'escolher ano'}">${heading}${icon('right')}</button>
 <button data-action="next" aria-label="Próximo ${unit}" ${last?'disabled':''}>${icon('right')}</button></div>
 ${years?`<form id="jumpYear"><input type="text" inputmode="numeric" maxlength="4" pattern="[0-9]{1,4}" placeholder="Digite o ano" aria-label="Ano" required><button class="primary">Ir</button></form>`:''}
 ${grid}
 <div class="cal-footer">${days?'<small>Com rotas</small>':'<button class="plain" data-action="zoomBack">'+(years?'Voltar aos meses':period==='month'?'Escolher ano':'Voltar ao calendário')+'</button>'}
 <button class="primary" data-action="apply">Aplicar</button></div>`
 calendar.querySelector('.today')?.setAttribute('aria-current','date')
 if(years)$('#jumpYear').onsubmit=e=>{
  e.preventDefault()
  const field=e.target.querySelector('input')
  if(+field.value<1){field.focus();return}
  cursor.setFullYear(+field.value)
  calView='months'
  drawCalendar()
 }
}
calendar.onclick=e=>{
 const b=e.target.closest('button')
 if(!b||b.form)return
 const {action,date,choice}=b.dataset
 // A grade é recriada no primeiro toque, então compare o período e não o elemento.
 const key=date??(period==='month'&&calView==='months'?choice:undefined)
 const previous=lastPick
 lastPick=key===undefined?null:{key,time:e.timeStamp}
 if(lastPick&&previous?.key===key&&e.timeStamp-previous.time<=400)return calendar.close()
 if(date!==undefined)return choosePeriod(period==='week'?Math.max(+cursor,+date):+date)
 if(action==='close'||action==='apply')return calendar.close()
 if(action==='now')return applyCurrentPeriod()
 if(choice!==undefined){
  if(calView==='years'){
   cursor.setFullYear(+choice)
   calView='months'
  }else{
   cursor.setMonth(+choice)
   if(period==='month')return choosePeriod(+cursor)
   calView='days'
  }
 }else if(action==='zoom'||action==='zoomBack'){
  calView=calView==='months'?(action==='zoomBack'&&period!=='month'?'days':'years'):'months'
 }else{
  const step=action==='prev'?-1:1
  if(calView==='days')cursor.setMonth(cursor.getMonth()+step)
  else cursor.setFullYear(Math.max(1,Math.min(9999,cursor.getFullYear()+step*(calView==='years'?12:1))))
 }
 drawCalendar()
 if(action)calendar.querySelector('[data-action="'+action+'"]')?.focus({preventScroll:true})
}
