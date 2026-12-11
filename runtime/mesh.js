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
    return {positions:view(0, Float32Array), normals:view(1, Float32Array), indices:view(2, Uint32Array)}
  }
}
