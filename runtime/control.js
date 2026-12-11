const $ = selector => document.querySelector(selector)
const preview = $('iframe')
let index = 0, output = null, hold = false, black = false, started
const remote = () => output || preview.contentWindow

const buttons = points.map(({title}, i) => {
  const button = document.createElement('button')
  const img = new Image()
  img.src = i+'.jpg'
  img.alt = ''
  button.append(img, (i+1)+' · '+title)
  button.onclick = () => go(i, true)
  $('footer').append(button)
  return button
})

function sync(instant = false) {
  remote()?.postMessage({type:'state', index, hold, black, instant}, '*')
  $('#counter').textContent = (index+1)+' / '+points.length
  $('#status').textContent = black ? 'Pantalla negra' : hold ? 'En pausa' : output ? 'En directo' : 'Ensayo'
  $('#still').src = index+'.jpg'
  $('#upcoming').hidden = !points[index+1]
  if (points[index+1]) $('#upcoming').src = (index+1)+'.jpg'
  $('h3').textContent = points[index+1]?.title || 'Fin de la presentación'
  $('h2').textContent = points[index].title
  $('p').textContent = points[index].notes || ''
  $('#back').disabled = index === 0
  $('#next').disabled = index === points.length-1
  $('#open').textContent = output ? 'Cerrar pantalla pública' : 'Abrir pantalla pública'
  $('#pause').textContent = hold ? 'Reanudar' : 'Pausa'
  $('#black').classList.toggle('active', black)
  buttons.forEach((b,i) => b.setAttribute('aria-current', i === index))
  buttons[index].scrollIntoView({block:'nearest',inline:'nearest'})
}
function go(i, instant = false) {
  if (!points[i]) return
  started ??= Date.now()
  index = i
  hold = false
  sync(instant)
}
function rehearse() {
  output = null
  preview.hidden = false
  preview.src = 'audience.html'
  sync(true)
}
$('#open').onclick = () => {
  if (output) {
    output.close()
    return rehearse()
  }
  output = window.open('audience.html','_blank','popup,width=1280,height=720')
  if (!output) return alert('Permite ventanas emergentes para presentar.')
  preview.hidden = true
  preview.src = 'about:blank'
  started = Date.now()
  sync(true)
}
$('#next').onclick = () => go(index+1)
$('#back').onclick = () => go(index-1)
$('#pause').onclick = () => { hold = !hold; sync() }
$('#black').onclick = () => { black = !black; sync() }
const actions = new Map([
  ...['ArrowRight','PageDown',' '].map(k => [k,'#next']),
  ...['ArrowLeft','PageUp'].map(k => [k,'#back']),
  ['b','#black'], ['p','#pause']
])
addEventListener('keydown', e => {
  if (actions.has(e.key) && !e.altKey && !e.ctrlKey && !e.metaKey) {
    e.preventDefault()
    if (!e.repeat) $(actions.get(e.key)).click()
  }
})
addEventListener('message', e => {
  if (e.source !== remote()) return
  if (e.data.type === 'ready') sync(true)
  if (e.data.type === 'key' && actions.has(e.data.key)) $(actions.get(e.data.key)).click()
})
setInterval(() => {
  if (output?.closed) rehearse()
  const seconds = started ? Math.floor((Date.now()-started)/1000) : 0
  $('time').textContent = [Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':')
}, 300)
rehearse()
