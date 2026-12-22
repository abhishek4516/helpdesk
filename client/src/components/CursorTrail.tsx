import { useEffect, useRef } from 'react'

type CursorTrailProps = {
  /** Trail / square color */
  color?: string
  /** How long a point takes to fade out (ms) */
  lifetime?: number
  /** Thickness of the tail line */
  lineWidth?: number
  /** Size of the square head (px) */
  headSize?: number
  /** Hide the OS cursor and rely on the square (off by default) */
  hideNativeCursor?: boolean
  /** Stacking order of the canvas overlay */
  zIndex?: number
  /**
   * Optional exponential smoothing time constant for the head (ms).
   * 0 = head snaps to the cursor immediately (default).
   * Larger values add a subtle "weight" / lag, which also makes the trail smoother.
   */
  smoothing?: number
}

type Point = { x: number; y: number; time: number }

// Evenly spaced trail samples (px). Smaller = smoother but more strokes.
const MIN_SPACING = 3
// Hard cap on stored samples so a fast mouse can't blow up memory.
const MAX_POINTS = 2048

export default function CursorTrail({
  color = '#F15534',
  lifetime = 1000,
  lineWidth = 2,
  headSize = 6,
  hideNativeCursor = false,
  zIndex = 9999,
  smoothing = 0,
}: CursorTrailProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    // Skip on touch-only devices and when the user prefers reduced motion
    const finePointer = window.matchMedia('(pointer: fine)').matches
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!finePointer || reducedMotion) return

    let rafId = 0
    let dpr = Math.min(window.devicePixelRatio || 1, 2)
    let width = window.innerWidth
    let height = window.innerHeight

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = window.innerWidth
      height = window.innerHeight
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    window.addEventListener('resize', resize)

    const points: Point[] = []
    const target = { x: 0, y: 0 } // raw cursor position
    const head = { x: 0, y: 0 }   // (optionally smoothed) head position
    let hasTarget = false
    let visible = false
    let lastFrame = performance.now()

    /**
     * Add a sample, filling in evenly-spaced intermediate samples if the
     * cursor jumped a long way between events. This is what removes the
     * "jagged long chord" look during fast movement.
     */
    const pushPoint = (x: number, y: number, time: number) => {
      const last = points[points.length - 1]

      if (last && time - last.time <= lifetime) {
        const dx = x - last.x
        const dy = y - last.y
        const dist = Math.hypot(dx, dy)

        // Too close to the last sample: skip (throttles to ~MIN_SPACING density).
        if (dist < MIN_SPACING) return

        const steps = Math.min(Math.ceil(dist / MIN_SPACING), 128)
        for (let i = 1; i < steps; i++) {
          const t = i / steps
          points.push({
            x: last.x + dx * t,
            y: last.y + dy * t,
            time: last.time + (time - last.time) * t,
          })
        }
      } else if (last) {
        // Trail fully faded since the last sample — start a fresh one.
        points.length = 0
      }

      points.push({ x, y, time })
      if (points.length > MAX_POINTS) {
        points.splice(0, points.length - MAX_POINTS)
      }
    }

    const onMove = (e: MouseEvent) => {
      target.x = e.clientX
      target.y = e.clientY
      visible = true

      if (!hasTarget) {
        // First move: snap so we don't streak from (0, 0).
        head.x = target.x
        head.y = target.y
        hasTarget = true
      }

      if (smoothing <= 0) {
        head.x = target.x
        head.y = target.y
        pushPoint(target.x, target.y, performance.now())
      }
    }
    const onLeave = () => { visible = false }
    const onEnter = () => { visible = true }

    window.addEventListener('mousemove', onMove, { passive: true })
    document.addEventListener('mouseleave', onLeave)
    document.addEventListener('mouseenter', onEnter)

    // Smoothstep: slow near the head, faster near the tail — reads as a
    // softer, more natural fade than a linear ramp.
    const smoothstep = (t: number) => t * t * (3 - 2 * t)

    const draw = () => {
      const now = performance.now()
      const dt = Math.min(now - lastFrame, 100) // clamp after tab switches
      lastFrame = now

      ctx.clearRect(0, 0, width, height)

      // Frame-rate independent head smoothing.
      if (smoothing > 0 && hasTarget) {
        const k = 1 - Math.exp(-dt / smoothing)
        head.x += (target.x - head.x) * k
        head.y += (target.y - head.y) * k

        const last = points[points.length - 1]
        if (!last || Math.hypot(head.x - last.x, head.y - last.y) >= MIN_SPACING) {
          pushPoint(head.x, head.y, now)
        }
      }

      // Drop expired samples in place (no allocation).
      let write = 0
      for (let i = 0; i < points.length; i++) {
        if (now - points[i].time < lifetime) points[write++] = points[i]
      }
      points.length = write

      if (visible && points.length > 0) {
        // `butt` caps avoid the double-alpha "beading" you get when round
        // caps from adjacent segments overlap at every joint.
        ctx.lineCap = 'butt'
        ctx.lineJoin = 'round'
        ctx.strokeStyle = color
        ctx.fillStyle = color

        // Oldest → newest so the bright end sits on top.
        for (let i = 1; i < points.length; i++) {
          const p0 = points[i - 1]
          const p1 = points[i]
          const age = now - p1.time
          const t = Math.max(0, Math.min(1, age / lifetime))
          const eased = 1 - smoothstep(t) // 1 = fresh, 0 = dead

          ctx.globalAlpha = eased
          ctx.lineWidth = lineWidth * (0.25 + 0.75 * eased)
          ctx.beginPath()
          ctx.moveTo(p0.x, p0.y)
          ctx.lineTo(p1.x, p1.y)
          ctx.stroke()
        }

        // Head: solid square at the (smoothed) cursor position.
        ctx.globalAlpha = 1
        const half = headSize / 2
        ctx.fillRect(head.x - half, head.y - half, headSize, headSize)
      }

      ctx.globalAlpha = 1
      rafId = requestAnimationFrame(draw)
    }

    rafId = requestAnimationFrame(draw)

    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener('resize', resize)
      window.removeEventListener('mousemove', onMove)
      document.removeEventListener('mouseleave', onLeave)
      document.removeEventListener('mouseenter', onEnter)
    }
  }, [color, lifetime, lineWidth, headSize, smoothing])

  useEffect(() => {
    if (!hideNativeCursor) return
    const style = document.createElement('style')
    style.textContent = `*, *::before, *::after { cursor: none !important; }`
    document.head.appendChild(style)
    return () => { style.remove() }
  }, [hideNativeCursor])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        zIndex,
      }}
    />
  )
}