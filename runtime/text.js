// Markdown is deliberately small. User input is always inserted as text, never HTML.
const StageText = (() => {
  const defaults = {
    title:{font:'Arial', size:108, weight:700, color:'#ffffff'},
    subtitle:{font:'Arial', size:64, weight:500, color:'#75dfff'},
    body:{font:'Arial', size:40, weight:400, color:'#f1f5ff'}
  }
  function style(role, styles) {
    return {...defaults[role], ...styles?.[role]}
  }
  function role(text) {
    return text.startsWith('# ') ? 'title' : text.startsWith('## ') ? 'subtitle' : 'body'
  }
  function format(node, settings) {
    Object.assign(node.style, {
      fontFamily:settings.font+', sans-serif', fontWeight:settings.weight,
      color:settings.color, fontSize:settings.size+'px', lineHeight:'1.2'
    })
  }
  function inline(line, text) {
    for (const part of text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/)) {
      if (part.length>2 && part.startsWith('*') && part.endsWith('*')) {
        const bold = part.startsWith('**')
        const span = document.createElement('span')
        if (bold) span.style.fontWeight = 'bold'
        else span.style.fontStyle = 'italic'
        span.textContent = part.slice(bold?2:1, bold?-2:-1)
        line.append(span)
      } else line.append(part)
    }
  }
  // Both generated canvas elements and user-created figures use this painter.
  function shape(ctx, box, path) {
    const {w,h,strokeWidth=2,angle=0,opacity=1} = box
    const inset=Math.min(w/2,h/2,box.stroke ? strokeWidth/2 : 0)
    ctx.save()
    ctx.translate(box.x+w/2,box.y+h/2)
    ctx.rotate(angle*Math.PI/180)
    ctx.translate(-w/2,-h/2)
    ctx.globalAlpha*=opacity
    ctx.beginPath()
    ctx.lineJoin=ctx.lineCap='round'
    ctx.lineWidth=strokeWidth
    ctx.setLineDash(box.dash==='dashed'?[9,7]:box.dash==='dotted'?[0.1,strokeWidth*2.7]:[])
    switch (box.shape) {
      case 'ellipse':
        ctx.ellipse(w/2,h/2,w/2-inset,h/2-inset,0,0,2*Math.PI)
        break
      case 'rect':
        ctx.roundRect(inset,inset,w-2*inset,h-2*inset,Math.max(0,box.radius ?? 0))
        break
      case 'line':
      case 'arrow': {
        ctx.moveTo(inset,h/2)
        ctx.lineTo(w-inset,h/2)
        if (box.shape==='arrow') {
          const s=Math.min(h*.44,w*.38,strokeWidth*4+10)
          ctx.moveTo(w-inset-s,h/2-s*.72)
          ctx.lineTo(w-inset,h/2)
          ctx.lineTo(w-inset-s,h/2+s*.72)
        }
        break
      }
      case 'path':
        for (const [x,y] of path ?? []) ctx.lineTo(x*w,y*h)
        break
      default:
        ctx.moveTo(w/2,inset)
        if (box.shape==='triangle') {
          ctx.lineTo(w-inset,h-inset)
          ctx.lineTo(inset,h-inset)
        } else {
          ctx.lineTo(w-inset,h/2)
          ctx.lineTo(w/2,h-inset)
          ctx.lineTo(inset,h/2)
        }
        ctx.closePath()
    }
    if (box.fill) { ctx.fillStyle=box.fill; ctx.fill() }
    if (box.stroke) { ctx.strokeStyle=box.stroke; ctx.stroke() }
    ctx.restore()
  }

  function render(root, point, styles, items, placed=[]) {
    const boxes = [...placed,...(point.textBoxes ?? []).filter(b=>!b.anchor)]
    let host = root.querySelector(':scope > [data-stage-text]')
    if (!boxes.length) { host?.remove(); return }
    host ??= document.createElement('div')
    host.dataset.stageText = ''
    Object.assign(host.style,{position:'absolute',inset:'0',pointerEvents:'none',zIndex:1000})
    host.replaceChildren()
    const measure=[]
    for (const box of boxes) {
      const item={...box, kind:'text', box:true}
      items.push(item)
      if (box.anchor && !box.text) continue
      const node = document.createElement('div')
      Object.assign(node.style, {position:'absolute', left:box.x+'px', top:box.y+'px',
        width:box.w+'px', height:box.h+'px', overflow:'hidden', whiteSpace:'pre-wrap',
        transform:'rotate('+(box.angle ?? 0)+'deg)', opacity:box.alpha ?? 1,
        overflowWrap:'anywhere', textAlign:box.align ?? 'left', letterSpacing:'normal'})
      if (box.shape) {
        Object.assign(node.style,{display:'flex',flexDirection:'column',justifyContent:'safe center'})
        if (!box.anchor) {
          const canvas=document.createElement('canvas')
          canvas.width=box.w
          canvas.height=box.h
          Object.assign(canvas.style,{position:'absolute',inset:'0',width:'100%',height:'100%'})
          shape(canvas.getContext('2d'),{...box,x:0,y:0})
          node.append(canvas)
        }
      }
      for (const line of box.text ? box.text.split('\n') : []) {
        const row = document.createElement('div')
        const settings = box.free ?? style(role(line),styles)
        format(row,{...settings,weight:Math.min(900,settings.weight+(box.free?0:box.weightDelta || 0)),size:settings.size*(box.fontScale ?? 1), color:box.tint || settings.color})
        Object.assign(row.style,{position:'relative',flexShrink:0,letterSpacing:(box.tracking ?? 0)+'px'})
        if (box.free) row.textContent = line || '\u200b'
        else inline(row, line.replace(/^#{1,2} /,'') || '\u200b')
        node.append(row)
      }
      if (box.mask) {
        const {x,side}=box.mask
        const edge=x-box.x-(box.y*230/1080)
        const bottom=edge-box.h*230/1080
        const end=side>0?'100%':'0px'
        node.style.clipPath='polygon('+edge+'px 0,'+end+' 0,'+end+' 100%,'+bottom+'px 100%)'
      }
      host.append(node)
      measure.push([item,node])
    }
    root.append(host)
    for (const [item,node] of measure) item.overflow=node.scrollHeight>item.h+1
  }
  return {style,role,shape,render}
})()
