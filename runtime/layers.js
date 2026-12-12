// Scene authors register logical objects, never display-only selection boxes.
function createLayers(root, points) {
  let position = 0
  const items = [], placed = []
  function state(id) {
    const left = Math.floor(position), right = Math.ceil(position)
    const a = points[left].layers?.[id] || {}, b = points[right].layers?.[id] || {}
    const nearest = Math.round(position) === left ? a : b
    const value = (key, fallback) => Motion.mix(a[key] ?? fallback, b[key] ?? fallback, position-left)
    return {x:value('x',0), y:value('y',0), scale:value('scale',1), yaw:value('yaw',0),
            text:nearest.text, hidden:nearest.hidden}
  }
  function model(id, x, y, width, height, {smoothAngle} = {}) {
    const edit = state(id)
    const w=width*edit.scale, h=height*edit.scale
    if (Number.isFinite(smoothAngle)) {
      // Pick one endpoint so an animation never recalculates normals every frame.
      const settings = points[Math.round(position)].layers?.[id]
      const enabled = settings?.smoothEnabled ?? (smoothAngle > 0)
      edit.smoothAngle = enabled ? settings?.smoothAngle ?? (smoothAngle || 45) : 0
    }
    items.push({id, kind:'model', x:x+edit.x-w/2, y:y+edit.y-h/2, w, h, smoothAngle})
    return edit
  }
  function label(id, ctx, text, x, y, maxWidth=1920, field=null) {
    const edit=state(id)
    if (edit.hidden) return
    const content=field ? text : edit.text ?? text
    ctx.save()
    ctx.translate(x+edit.x,y+edit.y)
    ctx.scale(edit.scale,edit.scale)
    ctx.fillText(content,0,0,maxWidth)
    const metrics=ctx.measureText(content)
    const matrix=ctx.getTransform()
    const w=Math.min(metrics.width,maxWidth)*matrix.a
    const above=metrics.actualBoundingBoxAscent*matrix.d
    const h=above+metrics.actualBoundingBoxDescent*matrix.d
    const offset=ctx.textAlign==='center' ? w/2 : ctx.textAlign==='right' ? w : 0
    items.push({id,kind:'text',field,text:content,x:matrix.e-offset,y:matrix.f-above,w,h})
    ctx.restore()
  }
  function dom(id, el, field) {
    const edit=state(id)
    el.style.visibility=edit.hidden ? 'hidden' : ''
    if (edit.hidden) return
    el.style.transformOrigin='left center'
    el.style.transform='translate('+edit.x+'px,'+edit.y+'px) scale('+edit.scale+')'
    const box=el.getBoundingClientRect(), frame=root.getBoundingClientRect()
    const k=1920/frame.width
    items.push({id,kind:'text',field,text:el.textContent,x:(box.x-frame.x)*k,
                y:(box.y-frame.y)*k,w:box.width*k,h:box.height*k})
  }
  // An animated scene can retain its timing, clipping and depth order for editable shapes.
  function place(ctx, box, path) {
    if (box.shape) StageText.shape(ctx,box,path)
    const matrix=ctx.getTransform()
    placed.push({...box,x:box.x+matrix.e,y:box.y+matrix.f,alpha:ctx.globalAlpha})
  }
  return {model,label,dom,items,placed,place,begin(t){items.length=placed.length=0;position=t}}
}
