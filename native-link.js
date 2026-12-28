// Chrome delivers an empty window message carrying the port. The greeting
// from CustomTabsSession.postMessage arrives separately on that port.
const nativeLink=(()=>{
 let deliver,report,queued,diagnostic
 const hello='fiorino-native-v1'
 function note(text){diagnostic=text;report?.(text)}
 function accept(channel){
  if(deliver)deliver(channel)
  else {queued?.close();queued=channel}
 }
 window.addEventListener('message',event=>{
  if(window!==top||!event.isTrusted||event.ports.length!==1)return
  if(event.data!==''&&event.data!==hello&&event.data!==null)return
  // Android app origins can be serialized as opaque. Only allow that form
  // for browser-injected events, never for messages from other windows.
  const app='android-app://'+location.hostname
  const injected=event.source===null && [app,app+'/',app+'/br.local.fiorino.hibrido','null',''].includes(event.origin)
  if(!injected && event.origin!==location.origin){
   note('Origem do canal não reconhecida.')
   return
  }
  const channel=event.ports[0]
  if(event.data===hello){accept(channel);return}
  note('Canal recebido. Aguardando identificação do Android.')
  const timeout=setTimeout(()=>{channel.close();note('O canal abriu, mas o APK não confirmou a conexão.')},12000)
  channel.onmessage=message=>{
   clearTimeout(timeout)
   if(message.data!==hello){channel.close();note('Identificação do aplicativo inválida.');return}
   channel.onmessage=null
   accept(channel)
  }
 })
 return {listen(onLink,onStatus){
  deliver=onLink
  report=onStatus
  if(diagnostic)report(diagnostic)
  if(queued){deliver(queued);queued=null}
 }}
})()
