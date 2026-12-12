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
  function render(root, point, styles, items) {
    const boxes = point.textBoxes ?? []
    let host = root.querySelector(':scope > [data-stage-text]')
    if (!boxes.length) { host?.remove(); return }
    host ??= document.createElement('div')
    host.dataset.stageText = ''
    Object.assign(host.style,{position:'absolute',inset:'0',pointerEvents:'none',zIndex:1000})
    host.replaceChildren()
    const start = items.length
    for (const box of boxes) {
      const node = document.createElement('div')
      Object.assign(node.style, {position:'absolute', left:box.x+'px', top:box.y+'px',
        width:box.w+'px', height:box.h+'px', overflow:'hidden', whiteSpace:'pre-wrap',
        overflowWrap:'anywhere', textAlign:box.align ?? 'left', letterSpacing:'normal'})
      for (const line of box.text.split('\n')) {
        const row = document.createElement('div')
        format(row, box.free ?? style(role(line),styles))
        if (box.free) row.textContent = line || '\u200b'
        else inline(row, line.replace(/^#{1,2} /,'') || '\u200b')
        node.append(row)
      }
      host.append(node)
      items.push({...box, kind:'text', box:true})
    }
    root.append(host)
    boxes.forEach((box,i)=>{
      items[start+i].overflow = host.children[i].scrollHeight > box.h
    })
  }
  return {style,role,render}
})()
