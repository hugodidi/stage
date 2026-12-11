// A point owns the transition arriving at it, even in reverse.
const Motion = (() => {
  const clamp = x => Math.min(1, Math.max(0, x))
  const curves = {
    linear: t => t,
    smooth: t => t*t*(3-2*t),
    cinematic: t => t*t*t*(10 + t*(6*t-15))
  }
  function between(points, from, to, elapsed) {
    if (from === to) return to
    const edge = points[Math.ceil(Math.max(from, to))]
    const duration = (edge.durationMs ?? 800) * Math.abs(to-from)
    if (elapsed >= duration) return to
    const progress = curves[edge.ease ?? 'smooth'](clamp(elapsed / duration))
    return from + (to-from)*progress
  }
  function timeline(points) {
    const segments = []
    let duration = 0
    points.forEach((point,i) => {
      if (i) {
        segments.push({from:i-1, to:i, start:duration})
        duration += point.durationMs ?? 800
      }
      segments.push({from:i, to:i, start:duration})
      duration += point.holdMs ?? 2000
    })
    function at(ms) {
      const s = segments.findLast(s => s.start <= ms) || segments[0]
      return between(points, s.from, s.to, ms-s.start)
    }
    return {duration, at}
  }
  // Absolute intervals make overlapping entrances and captions reversible.
  function phase(position, start, end, ease = 'cinematic') {
    if (!(end > start)) throw new RangeError('Expected end > start')
    return curves[ease](clamp((position-start)/(end-start)))
  }
  function mix(a, b, t) { return a + (b-a)*t }
  // Decode offscreen. Slow requests can finish after newer frames.
  function sequence(source, paint) {
    let requested = 0, displayed = 0, pending
    return {
      draw(position) {
        const id = ++requested
        const image = new Image()
        image.src = source(position)
        pending = image.decode().then(() => {
          if (id > displayed) {
            displayed = id
            paint(image, position)
          }
        })
      },
      ready: () => pending
    }
  }
  return {between, timeline, curves, phase, mix, sequence}
})()
