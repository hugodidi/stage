// Adapter for the GLB layout written by autosmooth.py. Other GLBs require a full glTF loader.
const StageMesh = {
  async fromSTL(asset) {
    const url = new URL(asset + '.glb', location.href)
    if (url.origin !== location.origin || !url.pathname.startsWith('/assets/')) {
      throw new Error('Expected a local STL in assets/')
    }
    const response = await fetch(url)
    if (!response.ok) throw new Error('Could not load '+url.pathname)
    const bytes = await response.arrayBuffer()
    const header = new DataView(bytes)
    const size = header.getUint32(12, true)
    const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, size)))
    if (doc.asset.generator !== 'STAGE AutoSmooth') throw new Error('Expected an AutoSmooth GLB')
    const view = (i, Type) => {
      const field = doc.bufferViews[i]
      return new Type(bytes, 28+size+field.byteOffset, field.byteLength/Type.BYTES_PER_ELEMENT)
    }
    return {positions:view(0, Float32Array), normals:view(1, Float32Array), indices:view(2, Uint32Array),
            smoothAngle:doc.asset.extras?.smoothAngle ?? 45}
  },

  // Keep the original buffers for playback. Prepare adjacency lazily on the first edit.
  surface(mesh) {
    let recompute, last
    return (angle = mesh.smoothAngle) => {
      if (angle === mesh.smoothAngle) return mesh
      if (!Number.isFinite(angle) || angle < 0 || angle > 180) throw new RangeError('Invalid crease angle')
      if (last?.smoothAngle !== angle) {
        recompute ??= prepareSurface(mesh)
        last = recompute(angle)
      }
      return last
    }
  }
}

// Like autosmooth.py, join corners only across coherent, manifold edges.
// Store a vertex per corner so an edit can also split a previously smooth edge.
function prepareSurface({positions:source, indices}) {
  const count = indices.length
  const positions = new Float32Array(count*3)
  const faces = new Float64Array(count)
  const weights = new Float32Array(count)
  const ids = new Uint32Array(count)
  const vertices = new Map(), edges = new Map()
  const next = i => i%3 === 2 ? i-2 : i+1
  const face = i => i-i%3
  const dot = (a,b) => faces[a]*faces[b]+faces[a+1]*faces[b+1]+faces[a+2]*faces[b+2]
  const weld = new Uint32Array(source.length/3)
  for (let i=0; i<source.length; i+=3) {
    const key = source[i]+','+source[i+1]+','+source[i+2]
    if (!vertices.has(key)) vertices.set(key, vertices.size)
    weld[i/3] = vertices.get(key)
  }
  for (let i=0; i<count; i++) {
    const src = indices[i]*3
    ids[i] = weld[indices[i]]
    for (let j=0; j<3; j++) positions[3*i+j] = source[src+j]
  }
  const p = positions
  for (let i=0; i<count; i+=3) {
    const k=3*i
    const ax=p[k+3]-p[k], ay=p[k+4]-p[k+1], az=p[k+5]-p[k+2]
    const bx=p[k+6]-p[k], by=p[k+7]-p[k+1], bz=p[k+8]-p[k+2]
    const x=ay*bz-az*by, y=az*bx-ax*bz, z=ax*by-ay*bx
    const area=Math.hypot(x,y,z)
    if (!area) continue
    faces[i]=x/area
    faces[i+1]=y/area
    faces[i+2]=z/area
    const ab=ax*bx+ay*by+az*bz
    weights[i]=Math.atan2(area,ab)
    weights[i+1]=Math.atan2(area,ax*ax+ay*ay+az*az-ab)
    weights[i+2]=Math.atan2(area,bx*bx+by*by+bz*bz-ab)
    for (let c=i; c<i+3; c++) {
      const a=ids[c], b=ids[next(c)]
      const key=Math.min(a,b)*vertices.size+Math.max(a,b)
      const other=edges.get(key)
      // The third occurrence invalidates a pair, even if the first two matched.
      if (other===undefined) edges.set(key,c)
      else if (typeof other==='number' && ids[other]===b) edges.set(key,[other,c])
      else edges.set(key,null)
    }
  }
  const pairs = []
  for (const edge of edges.values()) {
    if (Array.isArray(edge)) pairs.push(edge[0],edge[1],dot(face(edge[0]),face(edge[1])))
  }

  const parent = new Uint32Array(count)
  const sums = new Float64Array(count*3)
  const identity = Uint32Array.from(indices, (_,i)=>i)
  function find(i) {
    while (parent[i]!==i) {
      parent[i]=parent[parent[i]]
      i=parent[i]
    }
    return i
  }
  function join(a,b) {
    parent[find(a)] = find(b)
  }
  return smoothAngle => {
    const normals = new Float32Array(count*3)
    const threshold = Math.cos(smoothAngle*Math.PI/180)
    for (let i=0; i<count; i++) parent[i]=i
    if (smoothAngle>0) {
      for (let i=0; i<pairs.length; i+=3) {
        if (pairs[i+2]<=threshold) continue
        const a=pairs[i], b=pairs[i+1]
        join(a,next(b))
        join(next(a),b)
      }
    }
    sums.fill(0)
    for (let i=0; i<count; i++) {
      const dst=3*find(i), src=face(i)
      for (let j=0; j<3; j++) sums[dst+j]+=weights[i]*faces[src+j]
    }
    for (let i=0; i<count; i++) {
      const src=3*parent[i]
      const length=Math.hypot(sums[src],sums[src+1],sums[src+2])
      for (let j=0; j<3; j++) {
        normals[3*i+j]=length<1e-12 ? faces[face(parent[i])+j] : sums[src+j]/length
      }
    }
    return {positions, normals, indices:identity, smoothAngle}
  }
}
