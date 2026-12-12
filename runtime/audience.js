const screenRoot = document.querySelector('#screen')
const controller = window.opener || (parent !== window ? parent : null)
function fit() {
  screenRoot.style.setProperty('--scale', Math.min(innerWidth/1920, innerHeight/1080))
}
fit()
addEventListener('resize', fit)
let position = 0, target = 0, frame
const layers = createLayers(screenRoot, points)
const waiting = controller && location.hash === '#live'
let scene
if (waiting) screenRoot.style.visibility = 'hidden'
else scene = createScene(screenRoot, points, layers)

function paint(value) {
  position = value
  layers.begin(value)
  scene.draw(value)
  StageText.render(screenRoot, points[Math.round(value)], globalThis.stageTextStyles, layers.items, layers.placed)
  screenRoot.dataset.position = String(value)
}

async function show(index, instant = false, hold = false, black = false) {
  cancelAnimationFrame(frame)
  screenRoot.style.visibility = black ? 'hidden' : 'visible'
  target = index
  if (instant || index === position || Math.abs(index-position) > 1) {
    paint(index)
  } else if (!hold) {
    const start = performance.now(), from = position
    function step(now) {
      const value = Motion.between(points, from, index, now-start)
      paint(value)
      if (value !== index) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return
  }
  if (instant) {
    await scene.ready?.()
    await document.fonts.ready
    await Promise.all([...document.images].map(img => img.decode()))
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  }
}
addEventListener('message', e => {
  if (!controller || e.source !== controller || e.origin !== location.origin) return
  if (waiting && e.data.type === 'start' && !scene) {
    points.splice(0,points.length,...e.data.visible)
    globalThis.stageTextStyles = e.data.styles
    scene = createScene(screenRoot, points, layers)
    show(e.data.index,true,e.data.hold,e.data.black)
    return
  }
  if (!scene) return
  if (e.data.type === 'edit') {
    // Undo can remove an entire property, including the first edit to a layer.
    globalThis.stageTextStyles = e.data.styles
    const point = points[e.data.selected]
    for (const key of Object.keys(point)) if (!Object.hasOwn(e.data.visible, key)) delete point[key]
    Object.assign(point, e.data.visible)
  }
  if (e.data.type === "preview") {
    cancelAnimationFrame(frame)
    paint(e.data.index)
    if (Number.isInteger(position)) controller.postMessage({type:"layers", items:layers.items, position, revision:e.data.revision}, location.origin)
  }
  if (e.data.type === 'state') {
    const {index, instant, hold, black} = e.data
    show(index, instant, hold, black)
  }
})
addEventListener('keydown', e => {
  if (e.repeat) return
  if (e.key === 'f') return document.documentElement.requestFullscreen()
  if (controller) return controller.postMessage({type:'key', key:e.key}, location.origin)
  const delta = ['ArrowRight','PageDown',' '].includes(e.key) ? 1 :
    ['ArrowLeft','PageUp'].includes(e.key) ? -1 : 0
  if (delta) show(Math.max(0, Math.min(points.length-1, target+delta)))
})
if (waiting) document.addEventListener('fullscreenchange',()=>{
  controller.postMessage({type:'fullscreen',full:!!document.fullscreenElement},location.origin)
})
if (!waiting) paint(0)
controller?.postMessage({type:'ready'}, location.origin)
