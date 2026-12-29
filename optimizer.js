const routePlanner=(()=>{
 // Directed costs: row zero is the driver, column zero is the store.
 function solve(matrix,order,locked,metric){
  const n=order.length,size=1<<n,full=size-1
  const memo=new Float64Array(size*(n+1)).fill(-1),choice=new Uint8Array(memo.length)
  let free=0
  order.forEach((id,i)=>{if(!locked.has(id))free|=1<<i})
  function cost(mask,last,pos){
   const from=order[last]??0
   if(mask===full)return matrix[from][0][metric]
   const key=mask*(n+1)+last
   if(memo[key]>=0)return memo[key]
   let best=Infinity,available=locked.has(order[pos])?1<<pos:free&~mask
   while(available){
    const bit=available&-available,i=31-Math.clz32(bit)
    available-=bit
    const total=matrix[from][order[i]][metric]+cost(mask|bit,i,pos+1)
    if(total<best){best=total;choice[key]=i}
   }
   return memo[key]=best
  }
  cost(0,n,0)
  const result=[]
  for(let mask=0,last=n;mask!==full;){
   last=choice[mask*(n+1)+last]
   result.push(order[last])
   mask|=1<<last
  }
  return result
 }
 function stages(points,limit=8){
  const trip=[...points,points[0]],links=[]
  for(let i=0;i<trip.length-1;i+=limit){
   const slice=trip.slice(i,i+limit+1)
   const params=new URLSearchParams({api:'1',destination:slice.at(-1).join(','),travelmode:'driving',dir_action:'navigate'})
   // Maps uses the device position when the first origin is omitted.
   if(i)params.set('origin',slice[0].join(','))
   if(slice.length>2)params.set('waypoints',slice.slice(1,-1).join('|'))
   links.push('https://www.google.com/maps/dir/?'+params)
  }
  return links
 }
 function lookup(names){
  let shop
  try{shop=JSON.parse(localStorage.storePoint)}catch{}
  const profiles=new Map((data.clientProfiles||[]).map(c=>[clientNameKey(c.name),c.point]))
  return [shop,...names.map(name=>profiles.get(clientNameKey(name)))].map(p=>
   Number.isFinite(p?.lat)&&Number.isFinite(p?.lng)?[p.lat,p.lng]:null)
 }
 function navigation(r){
  const names=places(r),points=lookup(names)
  if(!names.length||points.includes(null))return '<small>Confira os destinos e as localizações para abrir o Maps.</small>'
  const links=limit=>stages(points,limit).map((url,i,list)=>
   '<a class="planLink" href="'+esc(url)+'">'+(list.length===1?'Abrir Google Maps':'Etapa '+(i+1)+' de '+list.length+' · até '+esc(names[(i+1)*limit-1]||'Loja'))+'</a>').join('')
  return links(8)+(names.length>3?'<details><summary>Usar no navegador</summary>'+links(4)+'</details>':'')
 }
 let cache
 async function open(){
  const dialog=$('#planner'),r=data.current,names=places(r),points=lookup(names)
  if(dialog.open)return
  const active=!!r.active
  if(!active){
   const kmField=$('#k'),missingKm=!kmField.validity.valid,missingFuel=r.a.bars==null
   const previous=data.history[0]?.b.k
   const belowPrevious=!missingKm&&previous!=null&&Number(kmField.value)<Number(previous)
   if(missingKm||missingFuel||belowPrevious){
    const target=missingKm||belowPrevious?kmField:$('#gauge')
    target.scrollIntoView({block:'center'})
    if(target===kmField)kmField.focus({preventScroll:true})
    notice(belowPrevious?'O hodômetro está abaixo da última chegada.':
     missingKm&&missingFuel?'Informe o km inicial e selecione o nível de combustível antes de otimizar.':
     missingKm?'Informe o km inicial antes de otimizar.':'Selecione o nível de combustível antes de otimizar.')
    return
   }
  }
  const signature=JSON.stringify(points),abort=new AbortController()
  let map,layer
  dialog.innerHTML='<div class="line"><strong id="planTitle">Otimizar rota</strong><button class="plain" aria-label="Fechar" id="planClose">✕</button></div><div id="planBody" role="status">Calculando trajetos pelas ruas…</div><div id="planActions"></div>'
  dialog.onclose=()=>{abort.abort();map?.remove()}
  $('#planClose').onclick=()=>dialog.close()
  dialog.showModal()
  const body=$('#planBody')
  if(!names.length||names.length>15){body.textContent='Informe de 1 a 15 destinos para otimizar.';return}
  const missing=names.filter((_,i)=>!points[i+1])
  if(!points[0]||missing.length){
   body.textContent=(!points[0]?'Defina a localização da loja nas configurações. ':'')+(missing.length?'Marque a localização na aba Clientes para '+missing.join(', ')+'.':'')
   return
  }
  body.textContent='Buscando sua localização para calcular a saída…'
  let origin
  try{
   const coords=await androidDiary.routeOrigin()??await new Promise((resolve,reject)=>
    navigator.geolocation.getCurrentPosition(p=>resolve(p.coords),reject,{enableHighAccuracy:true,timeout:15000,maximumAge:0}))
   origin=[coords.latitude,coords.longitude]
  }catch(error){
   if(abort.signal.aborted||!dialog.open)return
   const messages={
    denied:'No Android, abra as permissões do Diário da Fiorino e permita a localização durante o uso.',
    gpsOff:'Ative a localização do celular e tente novamente.',
    offline:'Sem conexão com o APK. Feche o app e abra pelo ícone do Diário.',
    busy:'Aguarde a operação atual do Android e tente novamente.',
    cancel:'Consulta de localização cancelada.'
   }
   body.textContent=error?.code===1
    ?sessionStorage.apkLaunch==='1'?'Atualize o APK para a versão 1.6.3 para usar a localização do Android.':'No Chrome, abra as permissões deste site e permita a localização.'
    :messages[error.message]||'Não consegui obter sua localização. Confira se o GPS está ligado.'
   const retry=document.createElement('button')
   retry.textContent='Tentar novamente'
   retry.onclick=()=>{dialog.onclose=()=>{abort.abort();open()};dialog.close()}
   $('#planActions').append(retry)
   return
  }
  if(abort.signal.aborted||!dialog.open)return
  body.textContent='Calculando trajetos pelas ruas…'
  const key=JSON.stringify([origin,points])
  let matrix
  try{
   if(cache?.key===key&&cache.until>Date.now())matrix=cache.matrix
   else if(location.hostname==='appassets.androidplatform.net'){
    const result=await androidDiary.routeMatrix(points,origin)
    if(!result.matrix){body.textContent=result.error||'Não foi possível calcular a rota.';return}
    matrix=result.matrix
    cache={key,matrix,until:Date.now()+300000}
   }else{
    const res=await fetch('/api/route-matrix',{method:'POST',headers:{'Content-Type':'application/json','X-Route-Plan':'1'},body:JSON.stringify({points,origin}),signal:abort.signal})
    const result=await res.json()
    if(!res.ok||!result.matrix){body.textContent=result.error||'Não foi possível calcular a rota.';return}
    matrix=result.matrix
    cache={key,matrix,until:Date.now()+300000}
   }
  }catch{body.textContent='Confira a internet e tente novamente. A ordem dos destinos foi mantida.';return}
  if(!dialog.open||abort.signal.aborted)return
  const locked=new Set(),labels=['Loja',...names]
  let metric='time',order=names.map((_,i)=>i+1)
  body.removeAttribute('role')
  body.innerHTML='<div class="planPair"><button data-mode="time">Mais rápida</button><button data-mode="distance">Mais curta</button></div><div id="planTotals" class="planPair" aria-live="polite"></div><div id="plannerMap"></div><small id="tileHint"></small><small id="planHint">Linhas indicam a ordem das paradas. Tempos estimados, sem trânsito ao vivo. <a href="https://www.geoapify.com/" target="_blank" rel="noopener">Powered by Geoapify</a></small><p>Arraste pelo símbolo ☰. Fixe uma posição para mantê-la ao recalcular.</p><b>● Minha localização · saída</b><div id="planStops"></div><b>● Loja · retorno</b>'
  $('#planActions').innerHTML='<button id="planAgain">Recalcular</button><button id="planStart" class="primary">'+(active?'Aplicar ordem e abrir Maps':'Iniciar rota e abrir Maps')+'</button>'
  function stats(ids){
   let distance=0,time=0,prev=0
   for(const id of [...ids,0]){
    const leg=matrix[prev][id]
    distance+=leg.distance;time+=leg.time;prev=id
   }
   return (distance/1000).toLocaleString('pt-BR',{maximumFractionDigits:1})+' km · '+Math.round(time/60)+' min'
  }
  function draw(){
   if(!map)return
   layer.clearLayers()
   const path=[origin,...order.map(id=>points[id]),points[0]]
   L.circleMarker(origin,{radius:8,color:'#fff',weight:3,fillColor:'#2563eb',fillOpacity:1}).bindTooltip('Minha localização').addTo(layer)
   L.polyline(path,{color:'#465fff',dashArray:'5 7',weight:3}).addTo(layer)
   ;[0,...order].forEach((id,i)=>L.marker(points[id],{title:labels[id],icon:L.divIcon({className:'planMarker'+(id?'':' shop'),html:i||'L',iconSize:[24,24]})}).addTo(layer))
   map.fitBounds(path,{padding:[22,22],maxZoom:16,animate:false})
  }
  function move(from,to){
   if(to<0||to>=order.length||from===to||locked.has(order[from])||locked.has(order[to]))return
   const free=order.filter(id=>!locked.has(id))
   const target=free.indexOf(order[to])
   free.splice(free.indexOf(order[from]),1)
   free.splice(target,0,order[from])
   order=order.map(id=>locked.has(id)?id:free.shift())
   update()
  }
  function update(){
   body.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===metric))
   $('#planTotals').innerHTML='<div>Digitada<strong>'+stats([...order].sort((a,b)=>a-b))+'</strong></div><div>Planejada<strong>'+stats(order)+'</strong></div>'
   const list=$('#planStops')
   list.innerHTML=order.map((id,i)=>'<div class="planRow"><button aria-label="Mover '+esc(labels[id])+'" class="planGrip" '+(locked.has(id)?'disabled':'')+'>☰</button><strong>'+(i+1)+'. '+esc(labels[id])+'</strong><button aria-pressed="'+locked.has(id)+'">'+(locked.has(id)?'Soltar':'Fixar')+'</button><button aria-label="Remover '+esc(labels[id])+'" '+(order.length===1?'disabled':'')+'>×</button></div>').join('')
   Array.from(list.children).forEach((row,i)=>{
    const id=order[i],[grip,pin,remove]=row.querySelectorAll('button')
    pin.onclick=()=>{if(locked.has(id))locked.delete(id);else locked.add(id);update()}
    remove.onclick=()=>{locked.delete(id);order.splice(i,1);update()}
    grip.onkeydown=e=>{
     if(!['ArrowUp','ArrowDown'].includes(e.key))return
     e.preventDefault()
     const d=e.key==='ArrowUp'?-1:1
     let j=i+d
     while(locked.has(order[j]))j+=d
     move(i,j)
     list.children[order.indexOf(id)].firstChild.focus()
    }
    grip.onpointerdown=e=>{
     if(e.button!==0)return
     grip.setPointerCapture(e.pointerId)
     let j=i
     row.classList.add('dragging')
     grip.onpointermove=ev=>{
      const rect=body.getBoundingClientRect()
      body.scrollTop+=ev.clientY<rect.top+38?-12:ev.clientY>rect.bottom-38?12:0
      let closest=Infinity
      Array.from(list.children).forEach((el,k)=>{
       const box=el.getBoundingClientRect(),delta=Math.abs(box.top+box.height/2-ev.clientY)
       el.classList.remove('dropHere')
       if(!locked.has(order[k])&&delta<closest){closest=delta;j=k}
      })
      list.children[j].classList.add('dropHere')
     }
     grip.onlostpointercapture=()=>{grip.onpointermove=null;row.classList.remove('dragging');list.children[j].classList.remove('dropHere')}
     grip.onpointerup=()=>move(i,j)
    }
   })
   draw()
  }
  function optimize(){order=solve(matrix,order,locked,metric);update()}
  body.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{metric=b.dataset.mode;optimize()})
  $('#planAgain').onclick=optimize
  $('#planStart').onclick=async()=>{
   const form=$('#record')
   if(!form||data.current!==r||!!r.active!==active||JSON.stringify(lookup(places(r)))!==signature){dialog.close();return}
   const selected=order.map(id=>labels[id])
   const url=stages([points[0],...order.map(id=>points[id])])[0]
   if(active){
    // Reorder the open trip without submitting the return form or changing its starting stops.
    const updated={...data,current:{...r,route:selected.join('\n'),planned:true}}
    dialog.inert=true
    const ok=await save(updated)
    dialog.inert=false
    if(!ok)return
    data=updated
    dialog.close()
    render('form')
    window.syncDrive?.()
    location.assign(url)
    return
   }
   dialog.close()
   $('#route').value=selected.join('\n')
   $('#route').dispatchEvent(new Event('input',{bubbles:true}))
   if(form.reportValidity())form.onsubmit(new Event('submit'),url)
  }
  optimize()
  try{
   await loadLeaflet()
   if(!dialog.open||abort.signal.aborted)return
   map=locationMap($('#plannerMap'),$('#tileHint'))
   layer=L.layerGroup().addTo(map)
   draw()
  }catch{$('#plannerMap').hidden=true}
 }
 return {open,solve,stages,navigation}
})()
if(typeof module!=='undefined')module.exports=routePlanner
