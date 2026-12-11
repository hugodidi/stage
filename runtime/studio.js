const $ = selector => document.querySelector(selector)
const screenFrame = $('iframe')
const slider = $('#scrub')
const form = $('form')
const fields = [...form.elements]
const titles = []
let selected = 0, animation, dirty = false
let track = Motion.timeline(points)

function seek(ms) {
  slider.max = track.duration
  slider.value = ms
  const now = Number(slider.value)
  $('output').textContent = (now/1000).toFixed(2)+' / '+(track.duration/1000).toFixed(2)+' s'
  const index = track.at(now)
  if (Math.round(index) !== selected) showFields(Math.round(index))
  screenFrame.contentWindow.postMessage({type:'preview', index}, location.origin)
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
form.oninput = e => {
  const field = e.target
  if (!field.checkValidity()) { field.reportValidity(); return }
  stop()
  dirty = true
  const point = points[selected]
  point[field.id] = field.type === 'number' ? field.valueAsNumber : field.value
  const label = (selected+1)+' · '+point.title
  $('#point').options[selected].text = titles[selected].textContent = label
  track = Motion.timeline(points)
  const {notes, ...visible} = point
  screenFrame.contentWindow.postMessage({type:'edit', selected, visible}, location.origin)
  seekPoint(selected)
}
$('#save').onclick = () => {
  if (!form.reportValidity()) return
  const file = new Blob([JSON.stringify({version:1,points},null,2)],{type:'application/json'})
  const link = document.createElement('a')
  link.download = 'deck.json'
  link.href = URL.createObjectURL(file)
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
  dirty = false
}
addEventListener('beforeunload', e => {
  if (dirty) { e.preventDefault(); e.returnValue = true }
})
addEventListener('message', e => {
  if (e.source === screenFrame.contentWindow && e.data.type === 'ready') select(0)
})
addEventListener("DOMContentLoaded",()=>{screenFrame.src = "audience.html"})
