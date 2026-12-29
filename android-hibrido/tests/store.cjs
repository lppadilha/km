const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm')
const els={},radii=[],calls=[],localStorage={getItem(key){return this[key]}}
function element(id){return els[id]??={value:'',prepend(){},querySelector:element}}
const storeLocation=require('../../store-location')
for(const raw of ['-15.667, -55.988','\u200e−15.667,\u00a0-55.988\u200b','(-15.667, -55.988)','-15,667; -55,988','-15.667 -55.988','https://maps.google.com/?q=-15.667%2C-55.988','https://www.google.com/maps/dir//-15.667,-55.988/']){
 assert.deepEqual(storeLocation(raw),{lat:-15.667,lng:-55.988})
}
assert.deepEqual(storeLocation('23°30\'00"S 46°36\'00"W'),{lat:-23.5,lng:-46.6})
for(const bad of ['-91, -55','-12,181','1,2,3,4,5','https://maps.app.goo.gl.example.org/test'])assert.equal(storeLocation(bad),undefined)
for(const url of ['https://www.google.com/maps/place/test/@1,2,17z/data=!3d-23.5!4d-46.6','https://maps.google.com/?q=-23.5%2C-46.6','https://www.google.com/maps/search/?api=1&query=-23.5,-46.6','https://www.google.com/maps/place/-23.5,+-46.6/'])assert.deepEqual(storeLocation(url),{lat:-23.5,lng:-46.6})
assert.equal(storeLocation('https://maps.app.goo.gl/test?g_st=abc').short,'https://maps.app.goo.gl/test')
assert.equal(storeLocation('https://example.org/?q=1,2'),undefined)
assert.equal(storeLocation('https://www.google.com/maps/@1,2,17z').approx,true)
const sandbox={storeLocation,location:{hostname:'127.0.0.1'},localStorage,MutationObserver:class{observe(){}},document:{getElementById:element,createElement:element}}
const fence=vm.runInNewContext(fs.readFileSync(require.resolve('../../store.js'),'utf8')+';storeFence',sandbox)
sandbox.document.activeElement=els.storeCoords
els.storeCoords.blur=()=>{sandbox.document.activeElement=null}
els.storeRadius.onpointerdown()
assert.equal(sandbox.document.activeElement,null)
function route(t){fence.route(t,async(op,args)=>{assert.equal(op,'fence');radii.push(args.radius);calls.push(args.start);return 'idle'},true)}
route(0)
els.storeEnabled.checked=true
els.storeEnabled.onchange()
els.storeCoords.value='91, 2'
els.prefsPage.open=true
els.prefsPage.close=()=>{els.prefsPage.open=false}
els.storeCoords.oninput()
assert.equal(els.storeSave.disabled,true)
els.storeSave.onclick()
assert.equal(els.prefsPage.open,true)
els.storeCoords.value='-23.5, -46.6'
els.storeCoords.oninput()
assert.equal(els.storeSave.disabled,false)
els.storeSave.onclick()
assert.equal(els.prefsPage.open,false)
assert.equal(JSON.parse(localStorage.storePoint).lat,-23.5)
route(100)
route(0)
route(200)
els.storeEnabled.checked=false
els.storeEnabled.onchange()
assert.deepEqual(calls,[0,0,0,100,0,200,0])
assert.equal(JSON.parse(localStorage.storePoint).radius,150)
for(const [input,radius] of [[50,50],[74,50],[99,100],[100,100],[125,150],[137,150],[150,150],[200,200]]){
 els.storeRadius.value=String(input)
 els.storeRadius.oninput()
 assert.equal(els.radiusHelp.hidden,radius>=100)
 assert.equal(els.storeSave.disabled,false)
 els.storeSave.onclick()
 assert.equal(JSON.parse(localStorage.storePoint).radius,radius)
 assert.equal(radii.at(-1),radius)
}
const saved=localStorage.storePoint
for(const input of ['', '91, 2', '0, 181', 'abc']){
 els.storeCoords.value=input
 els.storeCoords.oninput()
 fence.lock(true)
 fence.lock(false)
 assert.equal(els.storeSave.disabled,true)
 els.storeSave.onclick()
 assert.equal(localStorage.storePoint,saved)
}
els.storeCoords.value='-23.5, -46.6'
els.storeCoords.oninput()
fence.lock(true)
assert.equal(els.storeSave.disabled,true)
fence.lock(false)
assert.equal(els.storeSave.disabled,false)
console.log('store fence JS OK')
