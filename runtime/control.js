// The portable console and the editor share one presentation session. Only the
// audience renderer goes fullscreen or into the second window.
const presenter = (() => {
  const $ = selector => document.querySelector(selector)
  const studio = !!$('#presentModes')
  const preview = $('iframe')
  const origin = location.origin
  let active = !studio, index = 0, output = null, live = false
  let hold = false, black = false, started, timer
  const nextId = studio ? 'advance' : 'next'

  document.body.insertAdjacentHTML('afterbegin', `
    <header id="speakerHeader" class="speaker">
      <strong><i></i>STAGE</strong><span class="brandText">Consola del ponente</span>
      <time>00:00</time>
      <button id="single" class="outlined" title="Pantalla completa · 1">Una ventana</button>
      <button id="open" class="primary" title="Abrir pantalla pública · 2">Dos ventanas</button>
      ${studio ? '<button id="finish" title="Volver al Taller · Esc">Terminar</button>' : '<a href="studio.html">Taller</a>'}
    </header>`)
  $('.workspace').insertAdjacentHTML('afterbegin', `
    <div class="speaker toolbar">
      <span id="onAir" role="status"></span>
      <span id="screenHint">Pulsa F en la ventana pública para ampliarla</span>
      <span id="counter"></span>
    </div>`)
  $('.workspace').insertAdjacentHTML('beforeend', `
    <nav class="speaker" id="speakerNav">
      <button id="back" title="Flecha izquierda">Anterior</button>
      <button class="primary" id="${nextId}" title="Flecha derecha">Avanzar</button>
      <button id="pause" title="P">Pausa</button>
      <button id="black" title="B">Pantalla negra</button>
    </nav>`)
  $('main').insertAdjacentHTML('beforeend', `
    <aside id="speakerNotes" class="speaker">
      <section><div class="section-title">Notas privadas</div><h2></h2><p></p></section>
      <section><div class="section-title">A continuación</div><img id="upcoming" alt=""><h3></h3></section>
    </aside>`)
  document.body.insertAdjacentHTML('beforeend','<div id="publicError" role="alert" hidden></div>')

  const reveal=document.createElement('button')
  reveal.id='showNotes'
  reveal.textContent='Mostrar notas'
  reveal.title='Comprueba que esta pantalla no se está proyectando'
  reveal.onclick=()=>shield(false)
  $('#speakerNotes section').append(reveal)
  const editorReveal=reveal.cloneNode(true)
  if (studio) {
    editorReveal.id='showEditorNotes'
    editorReveal.type='button'
    editorReveal.onclick=()=>shield(false)
    $('#notes').parentElement.after(editorReveal)
  }
  function shield(hide) {
    document.body.classList.toggle('protected',hide)
  }
  function displayStatus(status) {
    const labels={
      checking:'Localizando el proyector…',
      projected:'Proyección a pantalla completa',
      placed:'Pulsa F en la ventana pública para ampliarla',
      manual:'Comprueba que el escritorio esté extendido. Mueve la ventana pública y pulsa F.',
      restored:'Escritorio duplicado',
      changed:'Las pantallas han cambiado. Comprueba la proyección.'
    }
    $('#screenHint').textContent=labels[status] || labels.placed
    shield(!['projected','placed'].includes(status))
  }
  addEventListener('stage-display',event=>displayStatus(event.detail))
  if (window.stageMirrored) shield(true)
  if (window.stageDesktop && window.getScreenDetails) {
    getScreenDetails().then(details=>{
      details.addEventListener('screenschange',()=>{
        if (output || details.screens.length<2) displayStatus('changed')
      })
    }).catch(()=>{})
  }

  if (!studio) {
    $('#count').textContent=points.length
    points.forEach(({title},i)=>{
      const button=document.createElement('button')
      const img=new Image()
      img.src=i+'.jpg'
      img.alt=''
      button.append(img,(i+1)+' · '+title)
      button.onclick=()=>go(i,true)
      $('footer').append(button)
    })
  }
  const buttons = [...document.querySelectorAll('footer button')]
  function updateClock() {
    const seconds = started ? Math.floor((Date.now()-started)/1000) : 0
    $('time').textContent = [Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':')
  }
  function updateConsole() {
    const status = $('#onAir')
    status.textContent = black ? 'Pantalla negra' : hold ? 'En pausa' :
      live ? 'En directo' : output ? 'Conectando…' : 'Ensayo privado'
    status.dataset.live=live
    status.dataset.muted=black || hold
    $('#screenHint').hidden=!output
    $('#counter').textContent=(index+1)+' / '+points.length
    $('#open').textContent=output ? 'Cerrar pantalla pública' : 'Dos ventanas'
    $('#open').title=output ? 'Volver al ensayo privado' : 'Abrir pantalla pública · 2'
    $('#back').disabled=index===0
    $('#'+nextId).disabled=index===points.length-1
    $('#pause').textContent=hold ? 'Reanudar' : 'Pausa'
    $('#pause').setAttribute('aria-pressed',hold)
    $('#black').setAttribute('aria-pressed',black)
    if (!studio) {
      $('#still').src=index+'.jpg'
      $('#still').hidden=!output
      preview.hidden=!!output
      buttons.forEach((b,i)=>b.setAttribute('aria-current',i===index))
      buttons[index].scrollIntoView({block:'nearest',inline:'nearest'})
    }
    const next=points[index+1]
    $('#upcoming').hidden=!next
    if (next) $('#upcoming').src=(index+1)+'.jpg'
    $('#speakerNotes h3').textContent=next?.title ?? 'Fin de la presentación'
    $('#speakerNotes h2').textContent=points[index].title
    $('#speakerNotes p').textContent=points[index].notes || 'Sin notas para esta diapositiva.'
  }
  function state(instant) {
    return {type:'state',index,hold,black,instant}
  }
  function sync(instant=false) {
    if (live) output.postMessage(state(instant),origin)
    if (studio || !output || document.fullscreenElement===preview) {
      preview.contentWindow.postMessage(state(instant),origin)
    }
    updateConsole()
  }
  function go(i, instant=false) {
    if (!active || !points[i]) return
    started ??= Date.now()
    index=i
    hold=false
    if (studio) showFields(i)
    $('#speakerNotes section').scrollTop=0
    sync(instant)
  }
  function begin() {
    if (active) return
    stop()
    clearHandles()
    index=selected
    document.body.classList.add('presenting')
    active=true
    started=undefined
    updateClock()
    $('#finish').focus()
    sync(true)
  }
  function closeOutput() {
    output?.close()
    output=null
    live=false
  }
  function rehearse() {
    closeOutput()
    if (!studio && preview.getAttribute('src')==='about:blank') preview.src='audience.html'
    sync(true)
  }
  function finish() {
    closeOutput()
    hold=black=false
    $('#publicError').hidden=true
    if (studio) {
      active=false
      document.body.classList.remove('presenting')
      preview.contentWindow.postMessage(state(true),origin)
      select(index)
      $('#present').focus()
    } else rehearse()
  }
  function error(message) {
    clearTimeout(timer)
    $('#publicError').textContent=message
    $('#publicError').hidden=false
    timer=setTimeout(()=>{$('#publicError').hidden=true},6000)
  }
  async function single() {
    if (document.fullscreenElement===preview) return
    // Do not display the private console while the browser grants fullscreen.
    if (!active) {
      stop()
      seekPoint(selected)
    } else {
      preview.hidden=false
      preview.contentWindow.postMessage(state(true),origin)
    }
    try {
      await preview.requestFullscreen()
      begin()
      closeOutput()
      started ??= Date.now()
      sync(true)
      preview.contentWindow.focus()
    } catch {
      if (active) updateConsole()
      error('El navegador no ha permitido la pantalla completa. Pulsa Una ventana para reintentarlo.')
    }
  }
  function dual() {
    if (output && !output.closed) return output.focus()
    const popup=window.open('audience.html#live','_blank','popup,width=1280,height=720')
    if (!popup) {
      error('Permite ventanas emergentes para abrir la pantalla pública.')
      return
    }
    if (window.stageDesktop) displayStatus('checking')
    begin()
    output=popup
    live=false
    started ??= Date.now()
    if (document.fullscreenElement===preview) document.exitFullscreen()
    updateConsole()
  }
  $('#open').onclick=()=>output ? rehearse() : dual()
  $('#single').onclick=single
  $('#'+nextId).onclick=()=>go(index+1)
  $('#back').onclick=()=>go(index-1)
  $('#pause').onclick=()=>{hold=!hold;sync()}
  $('#black').onclick=()=>{black=!black;sync()}
  if (studio) {
    $('#presentSingle').onclick=()=>{ $('#presentModes').hidePopover(); single() }
    $('#presentDual').onclick=()=>{ $('#presentModes').hidePopover(); dual() }
    $('#rehearse').onclick=begin
    $('#finish').onclick=finish
  } else rehearse()

  function keypress(key) {
    if (['ArrowRight','PageDown',' '].includes(key)) go(index+1)
    else if (['ArrowLeft','PageUp'].includes(key)) go(index-1)
    else if (key==='b') $('#black').click()
    else if (key==='p') $('#pause').click()
    else if (key==='1') single()
    else if (key==='2') dual()
    else if (key==='Escape' && !document.fullscreenElement) finish()
    else return false
    return true
  }
  addEventListener('keydown',e=>{
    if (active && !e.repeat && !e.altKey && !e.ctrlKey && !e.metaKey && keypress(e.key)) e.preventDefault()
  })
  addEventListener('message',e=>{
    if (!active || e.origin!==origin || !e.source || (e.source!==output && e.source!==preview.contentWindow)) return
    if (e.data.type==='key') keypress(e.data.key)
    if (e.source===output && e.data.type==='fullscreen') {
      $('#screenHint').textContent=e.data.full ? 'Proyección a pantalla completa' :
        'Pulsa F en la ventana pública para ampliarla'
    }
    if (e.data.type==='ready') {
      if (e.source===output) {
        // Send a public snapshot only on connection, including unsaved edits.
        const visible=points.map(({notes,...point})=>point)
        output.postMessage({...state(true),type:'start',visible,styles:studio ? styles : globalThis.stageTextStyles},origin)
        live=true
        updateConsole()
      } else sync(true)
    }
  })
  document.addEventListener('fullscreenchange',()=>{
    if (active && !document.fullscreenElement && !output) finish()
  })
  addEventListener('pagehide',closeOutput)
  setInterval(()=>{
    if (!active) return
    if (output?.closed) rehearse()
    updateClock()
  },300)
  return {get active(){return active},go}
})()
