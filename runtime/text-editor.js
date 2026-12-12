const inlineEdit = $('#inlineEdit')
const rolePicker = $('#role')
const boxes = () => points[selected].textBoxes ?? []
const activeBox = () => boxes().find(box=>box.id===active)
const textMode = box => box?.free ? 'free' : box ? StageText.role(box.text) : 'scene'
const limit = (value,min,max) => Math.min(max,Math.max(min,Math.round(value)))

function fillFormat(panel, format) {
  for (const input of panel.querySelectorAll('[data-style]')) input.value = format[input.dataset.style]
}
function showStyles() {
  fillFormat($('#globalFormat'), StageText.style(rolePicker.value,styles))
}
rolePicker.onchange = showStyles
for (const panel of [$('#globalFormat'), $('#localFormat')]) {
  panel.append($('#typography').content.cloneNode(true))
  panel.oninput = e => {
    const input=e.target, key=input.dataset.style
    if (!input.validity.valid || !input.value.trim()) return
    const change = {[key]:['weight','size'].includes(key) ? Number(input.value) : input.value}
    if (panel.id==='localFormat') updateBox({free:{...activeBox().free,...change}}, input)
    else {
      const role=rolePicker.value
      if (key==='color' && activeBox() && !activeBox().tint && textMode(activeBox())===role) $('#tint').value=change.color
      changePoint({}, input, {...styles, [role]:{...styles[role],...change}})
    }
  }
}
showStyles()
for (const font of new Set(Object.values(styles).map(s=>s.font).filter(Boolean))) {
  if (![...$('#fonts').options].some(o=>o.value===font)) $('#fonts').prepend(new Option(font))
}

function textFields(item) {
  const box = activeBox()
  $('#relativeStyle').hidden=!box || !!box.free
  if (box && !box.free) {
    $('#fontScale').value=Math.round(100* (box.fontScale ?? 1))
    $('#ownColor').checked=!!box.tint
    $('#tint').value=box.tint || StageText.style(textMode(box),styles).color
  }
  $('#mode').options[0].disabled = !!box
  $('#mode').value = textMode(box)
  if (box && !box.free && !box.shape && !$('#styles').open) {
    rolePicker.value=textMode(box)
    showStyles()
  }
  $('#localFormat').hidden = !box?.free
  $('#textHint').textContent = box?.free ? 'Texto literal con formato propio.' :
    'Doble clic para editar en el lienzo. Usa # para título y ## para subtítulo.'
  if (box?.free) fillFormat($('#localFormat'), box.free)
  $('#align').value = box?.align ?? 'left'
  $('#width').value = Math.round(item.w)
  $('#height').value = Math.round(item.h)
  $('#overflow').hidden = !item.overflow
}

// A scene label keeps its original animation until given an explicit box or format.
// Hide its source on this point only, then draw the replacement above the scene.
function updateBox(change, control) {
  const box = activeBox()
  if (box) {
    changePoint({textBoxes:boxes().map(b=>b===box ? {...box,...change} : b)},control)
  } else {
    const item = current()
    const replacement = {id:active, text:item.text, x:Math.round(item.x), y:Math.round(item.y),
      w:limit(Math.max(400,item.w+40),40,1920), h:limit(Math.max(160,item.h+40),24,1080), ...change}
    const layers = {...points[selected].layers, [active]:{...edits(), hidden:true}}
    changePoint({layers, textBoxes:[...boxes(),replacement]},control)
    showObject(replacement)
  }
}

function addText(free) {
  const n = boxes().length%8
  const id = 'text-'+crypto.getRandomValues(new Uint32Array(4)).join('-')
  const box = {id, text:'Nuevo texto', x:180+n*36, y:240+n*50, w:880,h:240}
  if (free) box.free = StageText.style('body',styles)
  restoreLayer(box.id)
  changePoint({textBoxes:[...boxes(),box]})
  editOnCanvas(box)
}

function removeText() {
  if (current()?.kind!=='text') return
  inlineEdit.hidden=true
  if (activeBox()) changePoint({textBoxes:boxes().filter(b=>b.id!==active)})
  else updateLayer({hidden:true})
}

function editOnCanvas(item) {
  const scale = handles.getBoundingClientRect().width/1920
  const width = Math.min(95, Math.max(24,item.w/19.2))
  const height = Math.min(96, Math.max(14,item.h/10.8))
  Object.assign(inlineEdit.style, {
    left:Math.max(0, Math.min(100-width,item.x/19.2))+'%',
    top:Math.max(0, Math.min(100-height,item.y/10.8))+'%',
    width:width+'%', height:height+'%', fontSize:limit((item.free?.size ?? 40)*scale,15,36)+'px'
  })
  inlineEdit.hidden=false
  inlineEdit.value=item.text
  inlineEdit.focus({preventScroll:true})
  inlineEdit.select()
}
function editText(control) {
  const text=control.value
  if (control!==$('#copy')) $('#copy').value=text
  if (activeBox() || /^#{1,2} |\n|\*[^*]+\*/.test(text)) {
    const roleChanged=activeBox() && !activeBox().free && StageText.role(text)!==textMode(activeBox())
    updateBox(roleChanged ? {text,fontScale:1,tint:null,tracking:0,weightDelta:0} : {text}, control)
    if (roleChanged) textFields(activeBox())
    $('#mode').value=textMode(activeBox())
  } else {
    const field=current()?.field
    if (field==='caption' || (field==='title' && text.trim())) {
      if (field==='title') $('#title').value=text
      changePoint({[field]:text},control)
    } else if (field==='title') updateBox({text},control)
    else updateLayer({text},control)
  }
}

$('#addText').onclick=()=>addText(false)
$('#addFree').onclick=()=>addText(true)
$('#removeText').onclick=removeText
$('#copy').oninput=e=>editText(e.target)
inlineEdit.oninput=e=>editText(e.target)
inlineEdit.onblur=()=>{inlineEdit.hidden=true}
inlineEdit.onkeydown=e=>{
  if (e.key==='Escape' || (e.key==='Enter' && (e.ctrlKey || e.metaKey))) {
    e.preventDefault()
    handles.focus({preventScroll:true})
  }
}
$('#align').onchange=e=>updateBox({align:e.target.value})
$('#mode').onchange=e=>{
  const mode=e.target.value
  const text=$('#copy').value
  const clean=text.replace(/^#{1,2} /,'')
  if (mode==='free') {
    const free=StageText.style(StageText.role(text),styles)
    free.size=Math.round(free.size*(activeBox()?.fontScale ?? 1))
    free.color=activeBox()?.tint || free.color
    updateBox({text:clean,free,fontScale:1,tint:null})
  }
  else updateBox({text:({title:'# ',subtitle:'## ',body:''})[mode]+clean,free:undefined,fontScale:1,tint:null,tracking:0,weightDelta:0})
  $('#copy').value=activeBox().text
  textFields(activeBox())
}
function resizeBox(w,h,control) {
  w=limit(w,1,1920)
  h=limit(h,1,1080)
  $('#width').value=w
  $('#height').value=h
  updateBox({w,h},control)
}
for (const [id,key] of [['width','w'],['height','h']]) {
  $('#'+id).oninput=e=>{
    if (e.target.value && e.target.validity.valid) updateBox({[key]:e.target.valueAsNumber},e.target)
  }
}

function shapeFields(box) {
  $('#shapePanel').hidden=!box?.shape
  if (!box?.shape) return
  const linear=['line','arrow','path'].includes(box.shape)
  $('#shapeType').value=box.shape
  $('#shapeType').disabled=box.shape==='path'
  $('#fillLabel').hidden=linear
  $('#radiusLabel').hidden=box.shape!=='rect'
  $('#hasFill').checked=!!box.fill
  $('#hasStroke').checked=!!box.stroke
  $('#hasStroke').disabled=linear
  $('#fill').value=box.fill || '#3265d5'
  $('#stroke').value=box.stroke || '#ffffff'
  $('#strokeWidth').value=box.strokeWidth ?? 2
  $('#dash').value=box.dash ?? ''
  $('#angle').value=Math.round(box.angle ?? 0)
  $('#radius').value=box.radius ?? 0
  $('#opacity').value=Math.round(100*(box.opacity ?? 1))
}

function addShape(shape) {
  $('#shapes').hidePopover()
  const linear=['line','arrow'].includes(shape)
  const id='shape-'+crypto.getRandomValues(new Uint32Array(4)).join('-')
  const box={id,shape,x:720,y:linear?510:390,w:480,h:linear?60:300,
    fill:linear?null:'#2355b9',stroke:'#76cdff',strokeWidth:linear?5:3,
    radius:shape==='rect'?22:0,align:'center',text:''}
  restoreLayer(id)
  changePoint({textBoxes:[...boxes(),box]})
  handles.focus({preventScroll:true})
}
for (const node of document.querySelectorAll('[data-shape]')) node.onclick=()=>addShape(node.dataset.shape)
$('#shapeType').onchange=e=>{
  const shape=e.target.value
  const linear=['line','arrow'].includes(shape)
  updateBox({shape,stroke:activeBox().stroke || '#76cdff',fill:linear?null:activeBox().fill})
  shapeFields(activeBox())
}
for (const key of ['strokeWidth','angle','radius','opacity','fontScale']) {
  $('#'+key).oninput=e=>{
    if (e.target.value && e.target.validity.valid) {
      const divisor=['opacity','fontScale'].includes(key)?100:1
      updateBox({[key]:e.target.valueAsNumber/divisor},e.target)
    }
  }
}
for (const [key,flag] of [['fill','hasFill'],['stroke','hasStroke'],['tint','ownColor']]) {
  $('#'+flag).onchange=e=>updateBox({[key]:e.target.checked?$('#'+key).value:null})
  $('#'+key).oninput=e=>{
    $('#'+flag).checked=true
    updateBox({[key]:e.target.value},e.target)
  }
}
$('#dash').onchange=e=>updateBox({dash:e.target.value})
