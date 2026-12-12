let session, busy = false, notification
const changed = () => styles !== savedStyles || points.some((point,i)=>point!==saved[i])
function updateStatus() {
  $('#status').textContent = changed() ? 'Sin guardar' : ''
}
function notifyUser(text, persist=false) {
  const box=$('#notice')
  clearTimeout(notification)
  box.textContent=text
  box.hidden=false
  if (!persist) notification=setTimeout(()=>{box.hidden=true},5500)
}
async function initializeFiles() {
  // Static previews can still download the manifest. The local player serves the file API.
  const response = await fetch('/_stage',{cache:'no-store'})
  if (response.ok && response.headers.get('Content-Type')?.includes('application/json')) {
    session=await response.json()
    $('#filename').textContent=session.name
    document.title=session.name+' · STAGE'
  }
}
function available() {
  if (busy) notifyUser('Espera a que termine la operación en curso.')
  else if (!session) notifyUser('Para trabajar con archivos, abre el .stg con stage_player.py --studio. Puedes exportar el JSON aquí.')
  return !!session && !busy
}
function download(blob,name) {
  const link=document.createElement('a')
  link.download=name
  link.href=URL.createObjectURL(blob)
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
async function fileAction(kind,file) {
  $('#exports').hidePopover()
  if (kind!=='json' && !available()) return
  if (kind!=='open' && !form.reportValidity()) return
  endGroup()
  const snapshot=points.slice(), textStyles=styles
  const body=file ?? JSON.stringify({version:1,points:snapshot,textStyles},null,2)
  if (kind==='json') {
    download(new Blob([body],{type:'application/json'}),'deck.json')
    if (!session) { saved=snapshot; savedStyles=textStyles; updateStatus() }
    return
  }
  busy=true
  notifyUser(({open:'Abriendo presentación…',stg:'Guardando .stg y actualizando miniaturas…',
    pdf:'Generando PDF…',mp4:'Renderizando vídeo a 24 fps. Puede tardar varios minutos…'})[kind],true)
  try {
    const headers={'X-Stage-Session':session.session}
    if (file) headers['X-Stage-Name']=encodeURIComponent(file.name)
    const result=await fetch('/_stage/'+kind,{method:'POST',headers,body})
    if (!result.ok) throw new Error((await result.json()).error)
    if (file) {
      saved=points.slice()
      savedStyles=styles
      location.reload()
      return
    }
    const filename=session.name.replace(/\.stg$/i,'')+'.'+kind
    download(await result.blob(),filename)
    if (kind==='stg') {
      saved=snapshot
      savedStyles=textStyles
      for (const [i,label] of titles.entries()) label.previousElementSibling.src=i+'.jpg?v='+revision
      updateStatus()
    }
    notifyUser('Descarga iniciada · '+filename)
  } catch (error) {
    notifyUser('No se pudo completar la operación. '+error.message)
  } finally { busy=false }
}
$('#openFile').onclick=()=>{ if (available()) $('#file').click() }
$('#file').onchange=e=>{
  const file=e.target.files[0]
  e.target.value=''
  if (file && confirm('Abre solo archivos .stg de confianza. Contienen código ejecutable.'+
      (changed()?' Se descartarán los cambios sin guardar.':'')+' ¿Abrir '+file.name+'?')) fileAction('open',file)
}
$('#saveProject').onclick=()=>fileAction('stg')
$('#save').onclick=()=>fileAction('json')
for (const button of document.querySelectorAll('[data-kind]')) button.onclick=()=>fileAction(button.dataset.kind)
addEventListener('keydown',e=>{
  if (!(e.ctrlKey || e.metaKey)) return
  const action={o:'openFile',s:'saveProject'}[e.key.toLowerCase()]
  if (action) { e.preventDefault(); $('#'+action).click() }
})
$('#present').onclick=async()=>{
  stop()
  seekPoint(selected)
  await screenFrame.requestFullscreen()
  screenFrame.contentWindow.focus()
}
addEventListener('message',e=>{
  if (e.source!==screenFrame.contentWindow || e.origin!==location.origin ||
      e.data.type!=='key' || !document.fullscreenElement) return
  const step = ['ArrowRight','PageDown',' '].includes(e.data.key) ? 1 :
    ['ArrowLeft','PageUp'].includes(e.data.key) ? -1 : 0
  if (step && points[selected+step]) {
    clearHandles()
    showFields(selected+step)
    screenFrame.contentWindow.postMessage({type:'state',index:selected},location.origin)
  }
})
document.addEventListener('fullscreenchange',()=>{
  if (!document.fullscreenElement) select(selected)
})
initializeFiles().catch(()=>notifyUser('Modo de previsualización estática.'))
