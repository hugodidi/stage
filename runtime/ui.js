const icons = {
  screen:'M2 4h20v13H2Zm10 13v3m-5 0h10',
  dual:'M2 4h14v11H2Zm7 11v4m-4 0h8M16 9h6v11h-7v-5',
  undo:'M9 5 3 11l6 6M4 11h10q7 0 7 8', redo:'m15 5 6 6-6 6m5-6H10q-7 0-7 8',
  folder:'M2 19V5h7l3 3h9v3M2 19l3-8h17l-3 8Z',
  save:'M4 3h13l4 4v14H4ZM8 3v6h8V3M8 21v-8h9v8',
  export:'M12 16V3m-5 5 5-5 5 5M4 14v6h16v-6',
  page:'M5 3h10l4 4v14H5ZM9 11h6m-6 4h6',film:'M3 5h12v14H3Zm12 5 6-4v12l-6-4',
  code:'m8 7-5 5 5 5m8-10 5 5-5 5m-6 4 4-18',
  play:'M6 4v16l13-8Z',pause:'M8 4v16m8-16v16',prev:'M5 5v14m14 0L8 12l11-7Z',next:'M19 5v14M5 5l11 7-11 7Z',
  type:'M4 8V5h16v3m-8-3v14m-4 0h8',free:'M3 3h18v18H3Zm5 6V7h8v2m-4-2v10m-2 0h4',
  shapes:'M3 3h11v11H3Zm18 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0',
  line:'M3 20 21 4',rect:'M3 5h18v14H3Z',ellipse:'M21 12a9 8 0 1 1-18 0 9 8 0 0 1 18 0',
  diamond:'M12 2 22 12 12 22 2 12Z',triangle:'M12 3 22 20H2Z',arrow:'M3 19 20 5m-9 0h9v9',
  trash:'M3 6h18M9 6V3h6v3m-10 0 2 15h10l2-15M10 10v7m4-7v7'
}
function icon(node, name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg')
  const path = document.createElementNS(svg.namespaceURI,'path')
  path.setAttribute('d',icons[name])
  svg.setAttribute('viewBox','0 0 24 24')
  svg.setAttribute('aria-hidden','true')
  svg.append(path)
  node.querySelector('svg')?.remove()
  node.prepend(svg)
}
const shapes = {rect:'Rectángulo',ellipse:'Elipse',triangle:'Triángulo',diamond:'Rombo',line:'Línea',arrow:'Flecha'}
for (const [type,label] of Object.entries(shapes)) {
  const button=document.createElement('button')
  button.dataset.shape=button.dataset.icon=type
  button.textContent=label
  document.querySelector('#shapes').append(button)
  document.querySelector('#shapeType').add(new Option(label,type))
}
const curve=new Option('Curva','path')
curve.disabled=true
document.querySelector('#shapeType').add(curve)
for (const node of document.querySelectorAll('[data-icon]')) icon(node,node.dataset.icon)
for (const button of document.querySelectorAll('[popovertarget]')) {
  const panel=button.popoverTargetElement
  panel.addEventListener('beforetoggle',e=>{
    if (e.newState!=='open') return
    const rect=button.getBoundingClientRect()
    panel.style.left=Math.max(8,Math.min(innerWidth-parseFloat(getComputedStyle(panel).width)-12,rect.left))+'px'
    panel.style.top=rect.bottom+6+'px'
  })
}
