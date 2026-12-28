// Loaded on demand from the offline application cache.
async function exportMonth(button,at){
 const text=button.innerHTML
 button.disabled=true
 button.textContent='Preparando Excel…'
 try{
  const prefix=data.testMode?'TESTE - ':''
  const reportData=totals(data.history,intervals(data.history,data.current),'month',at)
  if(!window.ExcelJS)await new Promise((ok,no)=>{
   const script=document.createElement('script')
   script.src='exceljs.min.js'
   script.onload=ok
   script.onerror=no
   document.head.append(script)
  })
  const book=monthlyWorkbook(reportData,prefix+periodLabel(at,'month'))
  const buffer=await book.xlsx.writeBuffer()
  const d=new Date(at),link=document.createElement('a')
  if(location.hostname==='appassets.androidplatform.net'){
   await androidDiary.exportSheet(buffer,prefix+'Entregas-'+d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'.xlsx')
   return
  }
  link.href=URL.createObjectURL(new Blob([buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}))
  link.download=prefix+'Entregas-'+d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'.xlsx'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(()=>URL.revokeObjectURL(link.href),60000)
 }catch(err){
  console.error(err)
  alert('Não foi possível gerar o Excel. Verifique o espaço disponível e se o app está pronto para uso offline.')
 }finally{
  button.disabled=false
  button.innerHTML=text
 }
}

function monthlyWorkbook({rows,gaps,stops,mine,others},monthName){
 const book=new ExcelJS.Workbook()
 book.creator='Diário da Fiorino'
 const navy='FF192958',blue='FF354FD5',pale='FFEBF0FF',white='FFFFFFFF',ink='FF17284B'
 function sheet(name,widths,freeze){
  const ws=book.addWorksheet(name,{
   views:[{showGridLines:false,state:'frozen',ySplit:freeze}],
   pageSetup:{paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0,orientation:'portrait',horizontalCentered:true,printTitlesRow:freeze+':'+freeze}
  })
  widths.forEach((width,i)=>ws.getColumn(i+1).width=width)
  ws.getRow(1).height=8
  ws.headerFooter.oddFooter='&LDiário da Fiorino&R&P / &N'
  return ws
 }
 function put(ws,y,x,value,bg=white,fg=ink,size=10,bold=false,align='left'){
  const c=ws.getCell(y,x)
  c.value=value
  c.fill={type:'pattern',pattern:'solid',fgColor:{argb:bg}}
  c.font={name:'Calibri',size,bold,color:{argb:fg}}
  c.alignment={vertical:'middle',horizontal:align,indent:align==='center'?0:1,wrapText:true}
  ws.getRow(y).height=Math.max(ws.getRow(y).height||0,21)
  return c
 }
 function band(ws,y,label,bg=navy,fg=white,size=15){
  ws.mergeCells(y,2,y,5)
  put(ws,y,2,label,bg,fg,size,true)
  ws.getRow(y).height=size>12?34:27
 }
 function headings(ws,y,labels){
  labels.forEach((label,i)=>put(ws,y,i+2,label,blue,white,10,true,'center'))
  ws.getRow(y).height=25
 }
 function localTime(t,withTime=false){
  const d=new Date(t)
  return new Date(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate(),withTime?d.getHours():0,withTime?d.getMinutes():0,withTime?d.getSeconds():0))
 }
 const main=sheet('Entregas',[3,20,37,17,18],7)
 const extra=sheet('Intervalos',[3,26,26,21,19],4)
 band(extra,2,'Km de outros  •  '+monthName)
 band(extra,3,'Cada intervalo entra no mês da próxima saída. O hodômetro não identifica quem dirigiu.',pale,ink,10)
 headings(extra,4,['Último retorno','Próxima saída','Hodômetro (km)','Km de outros'])
 let j=5
 for(const x of gaps.slice().reverse()){
  const bg=j%2?white:pale
  for(const [i,p] of [x.from,x.to].entries())
   put(extra,j,i+2,localTime(p.t,true),bg,ink,10,false,'center').numFmt='dd/mm/yyyy hh:mm'
  put(extra,j,4,x.from.k+' → '+x.to.k,bg,ink,10,false,'center')
  put(extra,j,5,x.distance,bg,ink,10,false,'right')
  j++
 }
 if(!gaps.length)band(extra,j++,'Sem intervalos para comparar neste mês.',white,ink,10)
 extra.mergeCells(j,2,j,4)
 put(extra,j,2,'Total de km de outros',navy,white,11,true)
 put(extra,j,5,{formula:'SUM(E5:E'+(j-1)+')',result:others},navy,white,11,true,'right')
 band(main,2,'Diário da Fiorino  •  '+monthName)
 headings(main,3,['Total de entregas','Meus km','Km de outros','Rotas'])
 band(main,5,'Visitas não contam como entrega. A data é a do retorno.',white,ink,10)
 band(main,6,'Os km são da rota completa e aparecem apenas na primeira linha de cada rota.',pale,ink,10)
 headings(main,7,['Data','Cliente','Rota','Km da rota'])
 let y=8,previous=null,shade=false
 rows.slice().sort((a,b)=>a.b.t-b.b.t).forEach((r,i)=>{
  const day=localTime(r.b.t)
  if(previous!==+day){shade=!shade;previous=+day}
  const bg=shade?white:'FFF0F5FF'
  places(r).forEach((client,index)=>{
   put(main,y,2,day,bg,ink,10,false,'center').numFmt='dd/mm/yyyy'
   if(r.visits?.[index])client='Visita · '+client
   put(main,y,3,client,bg)
   put(main,y,4,i+1,bg,ink,10,false,'center')
   put(main,y,5,index===0?r.b.k-r.a.k:null,bg,ink,10,false,'right')
   main.getRow(y).height=Math.min(405,21*Math.ceil(client.length/29))
   y++
  })
 })
 if(!rows.length)band(main,y++,'Nenhuma entrega concluída neste mês.',white,ink,10)
 main.mergeCells(y,2,y,4)
 put(main,y,2,'Total de locais de entrega para comissão',navy,white,11,true)
 put(main,y,5,{formula:'COUNTA(C8:C'+(y-1)+')-COUNTIF(C8:C'+(y-1)+',"Visita · *")',result:stops},navy,white,12,true,'right')
 main.getRow(y).height=30
 const stats=[['E'+y,stops],['SUM(E8:E'+(y-1)+')',mine],['Intervalos!E'+j,others],['COUNT(E8:E'+(y-1)+')',rows.length]]
 stats.forEach(([formula,result],i)=>put(main,4,i+2,{formula,result},pale,navy,15,true,'center'))
 main.getRow(4).height=32
 return book
}
