// Orthographic projection with depth-sorted samples, no external assets.
function createScene(root, points, layers) {
  root.innerHTML = `<canvas width="1920" height="1080"></canvas>
    <header><span><b>◈</b>　Forma</span><span>Serie geométrica　 /　 01</span></header>
    <article><small></small><h1></h1><p></p></article>
    <footer><span>Estudio paramétrico</span><span id="number"></span></footer>`
  const ctx = root.querySelector('canvas').getContext('2d')
  const {sin, cos, PI} = Math
  function draw(position) {
    const index = Math.round(position)
    const point = points[index]
    root.querySelector('h1').textContent = point.title
    root.querySelector('p').textContent = point.caption || ''
    root.querySelector('small').textContent = ['01　/　Plano','02　/　Espacio','03　/　Variación'][index] || ''
    root.querySelector('#number').textContent = (index+1)+'　—　'+points.length
    layers.dom('Título', root.querySelector('h1'), 'title')
    layers.dom('Subtítulo', root.querySelector('p'), 'caption')
    const edit = layers.model('Figura',1310,535,760,760)
    ctx.save()
    ctx.clearRect(0,0,1920,1080)
    ctx.translate(1310+edit.x,535+edit.y)
    ctx.scale(edit.scale,edit.scale)
    ctx.translate(-1310,-535)
    const tilt = Math.min(1,position)*1.02 + edit.yaw*Math.PI/180
    const twist = Math.max(0,Math.min(1,position-1))
    const dots = []
    for (let i=0; i<180; i++) {
      const u = 2*PI*i/180
      for (let j=0; j<72; j++) {
        const v = 2*PI*j/72
        const r = 272 + 95*cos(v) + twist*68*sin(3*u)
        const x = r*cos(u), y = r*sin(u), z = 95*sin(v)+twist*145*cos(3*u)
        const h = y*cos(tilt)-z*sin(tilt)
        const depth = z*cos(tilt)+y*sin(tilt)
        dots.push([1310+x*.866+h*.5,535+h*.866-x*.5,depth,cos(u+v*.2)])
      }
    }
    dots.sort((a,b)=>a[2]-b[2])
    for (const [x,y,z,c] of dots) {
      const light = Math.max(0,Math.min(1,(z+400)/800))
      ctx.fillStyle = `hsl(${210+c*49} 94% ${36+light*44}% / ${.22+.78*light})`
      ctx.beginPath()
      ctx.arc(x,y,1.4+light*2.7,0,2*PI)
      ctx.fill()
    }
    ctx.restore()
  }

  return {draw}
}
