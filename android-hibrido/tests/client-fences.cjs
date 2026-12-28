const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
const read=name=>fs.readFileSync(require.resolve('../../'+name),'utf8')
const places=read('app.js').split('\n').find(line=>line.startsWith('const places='))
const pins=vm.runInNewContext(places+'\n'+read('clients.js')+'\ndeliveryPins')
const current={active:true,route:'Loja  A\nVisita\nSem Pin\nLoja A\nInválido'}
const point={lat:-15,lng:-56}
const diary={current,clientProfiles:[
 {name:'Loja A',point},{name:'Visita',point,visitOnly:true},{name:'Loja B',point},
 {name:'Sem Pin'},{name:'Inválido',point:{lat:91,lng:45}}
]}
const selected=()=>Array.from(pins(diary),p=>p.name)
assert.deepEqual(selected(),['Loja A'])
current.route='Visita\nSem Pin'
assert.deepEqual(selected(),[])
current.route='loja b'
assert.deepEqual(selected(),['Loja B'])
current.active=false
assert.deepEqual(selected(),[])
current.active=true
diary.testMode=true
assert.deepEqual(selected(),[])
console.log('Client fence selection OK')
