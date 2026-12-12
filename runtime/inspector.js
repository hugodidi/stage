const handles = $('#handles')
const picker = $('#object')
let objects = [], active, drag, restoring
const current = () => objects.find(item=>item.id===active)
const edits = () => points[selected].layers?.[active] ?? {}

function choose(id) {
  endGroup()
  active = id
  const item = current()
  $('#inspector').hidden = !objects.length
  picker.value = active || ''
  for (const box of handles.children) box.classList.toggle('chosen', box.dataset.id===id)
  showObject(item)
}

function showObject(item) {
  const box = activeBox()
  const values = box ?? edits()
  shapeFields(box)
  $('#removeText').hidden = $('#dimensions').hidden = item?.kind!=='text' && !box
  $('#scaleLabel').hidden = $('#resetLayer').hidden = !!box
  $('#xLabel').textContent = box ? 'X' : 'X relativo'
  $('#yLabel').textContent = box ? 'Y' : 'Y relativo'
  if (item?.kind==='text' || box) textFields(item)
  $('#copyLabel').hidden = item?.kind !== 'text' && !box
  $('#rotation').hidden = item?.kind !== 'model'
  $('#copy').value = item?.text ?? ''
  $('#dx').value = values.x ?? 0
  $('#dy').value = values.y ?? 0
  $('#size').value = 100*(values.scale ?? 1)
  $('#yaw').value = values.yaw ?? 0
  $('#surface').hidden = !Number.isFinite(item?.smoothAngle)
  if (!$('#surface').hidden) {
    $('#smoothEnabled').checked = values.smoothEnabled ?? (item.smoothAngle > 0)
    $('#smoothAngle').value = values.smoothAngle ?? (item.smoothAngle || 45)
    showAngle()
  }
}

function restoreLayer(id) {
  drag = undefined
  inlineEdit.hidden = true
  active = id
  restoring = true
}

function clearHandles() {
  restoring = false
  inlineEdit.hidden = true
  handles.replaceChildren()
  objects = []
  drag = active = undefined
  $('#inspector').hidden = true
}

addEventListener('message', e => {
  if (e.source!==screenFrame.contentWindow || e.origin!==location.origin ||
      e.data.type!=='layers' || e.data.revision!==revision || e.data.position!==selected || animation!==undefined) return
  objects = e.data.items
  const previous = active
  picker.replaceChildren()
  handles.replaceChildren()
  for (const item of objects) {
    const name=item.shape ? (shapes[item.shape] ?? 'Curva') + ' · '+(item.text || item.name || item.id.slice(-4)) :
      item.kind==='model' ? '3D · '+item.id : item.text || 'Texto vacío'
    picker.add(new Option(name,item.id))
    const box=document.createElement('div')
    box.dataset.id=item.id
    Object.assign(box.style,{left:(item.x-6)/19.2+'%',top:(item.y-8)/10.8+'%',
      width:(item.w+12)/19.2+'%',height:(item.h+16)/10.8+'%',transform:'rotate('+(item.angle || 0)+'deg)',
      zIndex:item.shape && item.anchor && item.w*item.h>120000 ? 1 : item.box ? 3 : 2})
    if (item.kind==='text') {
      box.title='Doble clic para editar'
      const grip=document.createElement('span')
      grip.dataset.resize=item.id
      box.append(grip)
    }
    handles.append(box)
  }
  if (restoring || !current()) {
    choose(current()?.id ?? objects.find(o=>o.kind==='model' || o.text?.startsWith('# '))?.id ?? objects[0]?.id)
    restoring = false
  }
  else {
    picker.value=previous
    for(const box of handles.children) box.classList.toggle('chosen',box.dataset.id===active)
    $('#overflow').hidden = !current().overflow
    if(document.activeElement!==$('#copy') && inlineEdit.hidden) $('#copy').value=current().text ?? ''
  }
})

function updateLayer(change, control) {
  if (!current()) return
  const layers = {...points[selected].layers, [active]:{...edits(),...change}}
  changePoint({layers}, control)
}

function move(x,y) {
  $('#dx').value=Math.round(x)
  $('#dy').value=Math.round(y)
  const change={x:Math.round(x),y:Math.round(y)}
  if (activeBox()) updateBox(change,drag ? handles : null)
  else updateLayer(change,drag ? handles : null)
}

function showAngle() {
  const slider = $('#smoothAngle')
  slider.disabled = !$('#smoothEnabled').checked
  const degrees = slider.value+'°'
  slider.setAttribute('aria-valuetext', degrees)
  $('#degrees').textContent = slider.disabled ? 'Plano' : degrees
}
$('#smoothEnabled').onchange = e => {
  showAngle()
  updateLayer({smoothEnabled:e.target.checked})
}
$('#smoothAngle').oninput = e => {
  showAngle()
  updateLayer({smoothAngle:e.target.valueAsNumber}, e.target)
}
$('#resetSmooth').onclick = () => {
  updateLayer({smoothEnabled:undefined, smoothAngle:undefined})
  choose(active)
}

picker.onchange=()=>choose(picker.value)
handles.ondblclick=e=>{
  const item=current()
  if (item?.kind==='text' && !e.target.dataset.resize) {
    const rect=handles.getBoundingClientRect()
    const x=(e.clientX-rect.left)*1920/rect.width
    const y=(e.clientY-rect.top)*1080/rect.height
    const angle=(item.angle || 0)*Math.PI/180
    const dx=x-item.x-item.w/2, dy=y-item.y-item.h/2
    if (Math.abs(dx*Math.cos(angle)+dy*Math.sin(angle))<=item.w/2+6 &&
        Math.abs(dy*Math.cos(angle)-dx*Math.sin(angle))<=item.h/2+8) editOnCanvas(item)
  }
}
handles.onpointerdown=e=>{
  const id = e.target.dataset.id ?? e.target.dataset.resize
  if (!id) return
  stop()
  choose(id)
  handles.focus({preventScroll:true})
  handles.setPointerCapture(e.pointerId)
  const values=activeBox() ?? edits()
  drag={x:e.clientX,y:e.clientY,dx:values.x??0,dy:values.y??0,
        resize:e.target.dataset.resize,w:current().w,h:current().h}
}
handles.onpointermove=e=>{
  if(!drag) return
  const k=1920/handles.getBoundingClientRect().width
  const dx=(e.clientX-drag.x)*k, dy=(e.clientY-drag.y)*k
  if (drag.resize) {
    const a=(activeBox()?.angle || 0)*Math.PI/180
    resizeBox(drag.w+dx*Math.cos(a)+dy*Math.sin(a),drag.h+dy*Math.cos(a)-dx*Math.sin(a),handles)
  }
  else move(drag.dx+dx,drag.dy+dy)
}
handles.onlostpointercapture=()=>{drag=undefined;endGroup()}
handles.onkeydown=e=>{
  if (e.key==='Delete' || e.key==='Backspace') { e.preventDefault(); removeText(); return }
  if (e.key==='Enter' && current()?.kind==='text') { editOnCanvas(current()); return }
  const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
  if(!delta || !current())return
  e.preventDefault()
  const step=e.shiftKey?10:1
  const values=activeBox() ?? edits()
  move((values.x??0)+delta[0]*step,(values.y??0)+delta[1]*step)
}
$('#dx').oninput=$('#dy').oninput=e=>{
  if (e.target.validity.valid && e.target.value) {
    const edit = activeBox() ? updateBox : updateLayer
    edit({[e.target.id.slice(1)]:e.target.valueAsNumber}, e.target)
  }
}
$('#yaw').oninput=e=>updateLayer({yaw:Number(e.target.value)}, e.target)
$('#size').oninput=e=>updateLayer({scale:Number(e.target.value)/100}, e.target)
$('#resetLayer').onclick=()=>{updateLayer({x:0,y:0,yaw:0,scale:1});choose(active)}
