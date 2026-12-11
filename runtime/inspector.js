const handles = $('#handles')
const picker = $('#object')
let objects = [], active, drag
const current = () => objects.find(item=>item.id===active)
const edits = () => points[selected].layers?.[active] ?? {}

function choose(id) {
  active = id
  const item = current()
  $('#inspector').hidden = !objects.length
  picker.value = active || ''
  for (const box of handles.children) box.classList.toggle('chosen', box.dataset.id===id)
  const values = edits()
  $('#copyLabel').hidden = item?.kind !== 'text'
  $('#rotation').hidden = item?.kind !== 'model'
  $('#copy').value = item?.text ?? ''
  $('#dx').value = values.x ?? 0
  $('#dy').value = values.y ?? 0
  $('#size').value = 100*(values.scale ?? 1)
  $('#yaw').value = values.yaw ?? 0
}

function clearHandles() {
  handles.replaceChildren()
  objects = []
  drag = active = undefined
  $('#inspector').hidden = true
}

addEventListener('message', e => {
  if (e.source!==screenFrame.contentWindow || e.origin!==location.origin ||
      e.data.type!=='layers' || e.data.position!==selected || animation!==undefined) return
  objects = e.data.items
  const previous = active
  picker.replaceChildren()
  handles.replaceChildren()
  for (const item of objects) {
    picker.add(new Option(item.kind==='model' ? '3D · '+item.id : item.text, item.id))
    const box=document.createElement('div')
    box.dataset.id=item.id
    Object.assign(box.style,{left:(item.x-6)/19.2+'%',top:(item.y-8)/10.8+'%',
      width:(item.w+12)/19.2+'%',height:(item.h+16)/10.8+'%',zIndex:item.kind==='text'?2:1})
    handles.append(box)
  }
  if (!current()) choose(objects[0]?.id)
  else {
    picker.value=previous
    for(const box of handles.children) box.classList.toggle('chosen',box.dataset.id===active)
    if(document.activeElement!==$('#copy')) $('#copy').value=current().text ?? ''
  }
})

function updateLayer(change) {
  if (!current()) return
  const point=points[selected]
  point.layers={...point.layers,[active]:{...edits(),...change}}
  dirty=true
  const {notes,...visible}=point
  screenFrame.contentWindow.postMessage({type:'edit',selected,visible},location.origin)
  seekPoint(selected)
}

function move(x,y) {
  $('#dx').value=Math.round(x)
  $('#dy').value=Math.round(y)
  updateLayer({x:Math.round(x),y:Math.round(y)})
}

picker.onchange=()=>choose(picker.value)
handles.onpointerdown=e=>{
  if (!e.target.dataset.id) return
  stop()
  choose(e.target.dataset.id)
  handles.focus({preventScroll:true})
  handles.setPointerCapture(e.pointerId)
  drag={x:e.clientX,y:e.clientY,dx:edits().x??0,dy:edits().y??0}
}
handles.onpointermove=e=>{
  if(!drag) return
  const k=1920/handles.getBoundingClientRect().width
  move(drag.dx+(e.clientX-drag.x)*k,drag.dy+(e.clientY-drag.y)*k)
}
handles.onlostpointercapture=()=>{drag=undefined}
handles.onkeydown=e=>{
  const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
  if(!delta || !current())return
  e.preventDefault()
  const step=e.shiftKey?10:1
  move((edits().x??0)+delta[0]*step,(edits().y??0)+delta[1]*step)
}
$('#dx').onchange=$('#dy').onchange=()=>move(Number($('#dx').value),Number($('#dy').value))
$('#yaw').oninput=e=>updateLayer({yaw:Number(e.target.value)})
$('#size').oninput=e=>updateLayer({scale:Number(e.target.value)/100})
$('#resetLayer').onclick=()=>{updateLayer({x:0,y:0,yaw:0,scale:1});choose(active)}
$('#copy').oninput=e=>{
  const field=current()?.field
  if(field==='title'||field==='caption'){
    const input=$('#'+field)
    input.value=e.target.value
    input.dispatchEvent(new Event('input',{bubbles:true}))
  }else updateLayer({text:e.target.value})
}
