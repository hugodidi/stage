const $ = selector => document.querySelector(selector)
const screenFrame = $('iframe')
const slider = $('#scrub')
const form = $('form')
const fields = [...form.elements]
const titles = []
let selected = 0, animation, revision = 0
let track = Motion.timeline(points)

function seek(ms) {
  slider.max = track.duration
  slider.value = ms
  const now = Number(slider.value)
  $('output').textContent = (now/1000).toFixed(2)+' / '+(track.duration/1000).toFixed(2)+' s'
  const index = track.at(now)
  if (Math.round(index) !== selected) showFields(Math.round(index))
  screenFrame.contentWindow.postMessage({type:'preview', index, revision:++revision}, location.origin)
}

function stop() {
  cancelAnimationFrame(animation)
  animation = undefined
  $('#play').textContent = 'Reproducir'
}

function seekPoint(i) {
  const time = points.slice(0,i).reduce((sum,p,j) =>
    sum + (p.holdMs ?? 2000) + (points[j+1].durationMs ?? 800), 0)
  seek(time)
}

function select(i) {
  clearHandles()
  stop()
  showFields(i)
  seekPoint(i)
}

function showFields(i) {
  selected = i
  $('#point').selectedIndex = i
  titles.forEach((title,j) => title.parentElement.setAttribute('aria-current', i === j))
  const point = {caption:'', notes:'', durationMs:800, holdMs:2000, ease:'smooth', ...points[i]}
  for (const field of fields) {
    field.value = point[field.id]
    field.disabled = i === 0 && ['durationMs','ease'].includes(field.id)
  }
}

points.forEach(({title},i) => {
  const button = document.createElement('button')
  const image = new Image()
  image.src = i+'.jpg'
  image.alt = ''
  const label = document.createElement('span')
  label.textContent = (i+1)+' · '+title
  titles.push(label)
  button.append(image, label)
  button.onclick = () => select(i)
  $('footer').append(button)
  $('#point').add(new Option(label.textContent))
})

$('#point').onchange = e => select(e.target.selectedIndex)
$('#safe').onchange = e => $('.preview').classList.toggle('guides',e.target.checked)
slider.oninput = () => { stop(); clearHandles(); seek(slider.value) }
$('#play').onclick = () => {
  if (animation !== undefined) return stop()
  clearHandles()
  const offset = Number(slider.value) >= track.duration ? 0 : Number(slider.value)
  const start = performance.now()
  $('#play').textContent = 'Pausa'
  function step(now) {
    const ms = offset + now - start
    seek(ms)
    if (ms < track.duration) animation = requestAnimationFrame(step)
    else stop()
  }
  animation = requestAnimationFrame(step)
}
form.onsubmit = e => e.preventDefault()
// A history entry retains just the changed point. Its layers are immutable snapshots.
const undo = [], redo = []
let styles = globalThis.stageTextStyles ?? {}
let group, saved = points.slice(), savedStyles = styles

function endGroup() { group = undefined }
addEventListener('focusout', endGroup)
addEventListener('pointerdown', endGroup, true)
addEventListener('pointerup', endGroup)
addEventListener('pointercancel', endGroup)
addEventListener('keyup', e => { if (e.target.type === 'range') endGroup() })

function publish() {
  const {notes, ...visible} = points[selected]
  const label = (selected+1)+' · '+visible.title
  $('#point').options[selected].text = titles[selected].textContent = label
  track = Motion.timeline(points)
  screenFrame.contentWindow.postMessage({type:'edit', selected, visible, styles}, location.origin)
  seekPoint(selected)
  $('#undo').disabled = !undo.length
  $('#redo').disabled = !redo.length
}

function changePoint(change, control, nextStyles = styles) {
  stop()
  const before = points[selected]
  const after = {...before, ...change}
  const now = performance.now()
  if (control && group?.control === control && group.entry.after === before &&
      (control === handles || control.type === 'range' || now-group.time < 900)) {
    group.entry.after = after
    group.entry.nextStyles = nextStyles
    group.time = now
  } else {
    const entry = {index:selected, layer:active, before, after, styles, nextStyles}
    undo.push(entry)
    if (undo.length > 200) undo.shift()
    group = control && {control, entry, time:now}
  }
  redo.length = 0
  styles = nextStyles
  points[selected] = after
  publish()
}

function restore(back) {
  const [source, destination] = back ? [undo,redo] : [redo,undo]
  const entry = source.pop()
  if (!entry) return
  endGroup()
  stop()
  destination.push(entry)
  points[entry.index] = back ? entry.before : entry.after
  styles = back ? entry.styles : entry.nextStyles
  showStyles()
  showFields(entry.index)
  restoreLayer(entry.layer)
  publish()
}

$('#undo').onclick = () => restore(true)
$('#redo').onclick = () => restore(false)
addEventListener('keydown', e => {
  if (e.isComposing || e.altKey || !(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z') return
  e.preventDefault()
  restore(!e.shiftKey)
})
form.oninput = e => {
  const field = e.target
  if (!field.checkValidity()) { field.reportValidity(); return }
  const value = field.type === 'number' ? field.valueAsNumber : field.value
  changePoint({[field.id]:value}, field.tagName === 'SELECT' ? null : field)
}
$('#save').onclick = () => {
  if (!form.reportValidity()) return
  const file = new Blob([JSON.stringify({version:1,points,textStyles:styles},null,2)],{type:'application/json'})
  const link = document.createElement('a')
  link.download = 'deck.json'
  link.href = URL.createObjectURL(file)
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
  endGroup()
  savedStyles = styles
  saved = points.slice()
}
addEventListener('beforeunload', e => {
  if (styles !== savedStyles || points.some((point,i) => point !== saved[i])) { e.preventDefault(); e.returnValue = true }
})
addEventListener('message', e => {
  if (e.source === screenFrame.contentWindow && e.data.type === 'ready') select(0)
})
addEventListener("DOMContentLoaded",()=>{screenFrame.src = "audience.html"})
