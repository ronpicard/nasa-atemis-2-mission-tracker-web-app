import { useEffect, useRef, useState } from 'react'
import type { MissionClock } from '../lib/clock'
import type { MissionScene } from '../scene/MissionScene'
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion'

type Status = 'loading' | 'ready' | 'failed'

/** The 3D view: loading, pointer, wheel and keyboard control. Everything else works without it. */
export function SceneView({ clock, description, cut }: { clock: MissionClock; description: string; cut: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const labelsRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<MissionScene | null>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const [status, setStatus] = useState<Status>('loading')
  const [adjusted, setAdjusted] = useState(false)
  const reduced = usePrefersReducedMotion()

  useEffect(() => {
    const canvas = canvasRef.current
    const labels = labelsRef.current
    if (!canvas || !labels) return
    let scene: MissionScene | null = null
    let gone = false
    const observer = new ResizeObserver(() => scene?.resize())
    void import('../scene/MissionScene')
      .then(({ MissionScene }) => {
        if (gone) return
        scene = new MissionScene(canvas, labels, clock, () => { if (!gone) setStatus('ready') })
        sceneRef.current = scene
        observer.observe(canvas)
      })
      .catch(() => { if (!gone) setStatus('failed') })
    const lost = (e: Event) => {
      e.preventDefault()
      setStatus('failed')
    }
    // Wheel zooms only once the view has focus, so the page can still be scrolled past it.
    const wheel = (e: WheelEvent) => {
      if (document.activeElement !== canvas) return
      e.preventDefault()
      sceneRef.current?.zoom(Math.exp(-e.deltaY * 0.0015))
      setAdjusted(true)
    }
    canvas.addEventListener('webglcontextlost', lost)
    canvas.addEventListener('wheel', wheel, { passive: false })
    return () => {
      gone = true
      observer.disconnect()
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('wheel', wheel)
      scene?.dispose()
      sceneRef.current = null
    }
  }, [clock])

  useEffect(() => clock.subscribe(() => setAdjusted(sceneRef.current?.isAdjusted() ?? false)), [clock])

  const act = (f: (s: MissionScene) => void) => {
    const s = sceneRef.current
    if (!s) return
    f(s)
    setAdjusted(s.isAdjusted())
  }
  const move = (e: React.PointerEvent) => {
    const all = pointers.current
    const was = all.get(e.pointerId)
    if (!was) return
    const now = { x: e.clientX, y: e.clientY }
    if (all.size === 1) act((s) => s.drag(now.x - was.x, now.y - was.y))
    else {
      const other = [...all].find(([id]) => id !== e.pointerId)?.[1]
      if (other) {
        const d0 = Math.hypot(was.x - other.x, was.y - other.y)
        const d1 = Math.hypot(now.x - other.x, now.y - other.y)
        if (d0 > 10) act((s) => s.zoom(d1 / d0))
      }
    }
    all.set(e.pointerId, now)
  }
  const release = (e: React.PointerEvent) => pointers.current.delete(e.pointerId)
  const key = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    delete e.currentTarget.dataset.pointer
    const turns: Record<string, [number, number]> = {
      ArrowLeft: [30, 0], ArrowRight: [-30, 0], ArrowUp: [0, 30], ArrowDown: [0, -30],
    }
    const turn = turns[e.key]
    if (turn) act((s) => s.drag(...turn))
    else if (e.key === '+' || e.key === '=') act((s) => s.zoom(1.25))
    else if (e.key === '-') act((s) => s.zoom(0.8))
    else if (e.key === '0') act((s) => s.resetLook())
    else return
    e.preventDefault()
    e.stopPropagation()
  }

  return (
    <div className="scene">
      <canvas
        ref={canvasRef}
        className="scene-canvas"
        tabIndex={0}
        role="img"
        aria-label={`${description} Arrow keys turn the view, plus and minus zoom, 0 resets.`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          e.currentTarget.dataset.pointer = ''
          e.currentTarget.focus({ preventScroll: true })
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
        }}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={release}
        onKeyDown={key}
        onBlur={(e) => { delete e.currentTarget.dataset.pointer }}
      />
      <div ref={labelsRef} className="scene-labels" aria-hidden />
      {!reduced && <div key={cut} className="scene-cut" aria-hidden />}
      {status === 'loading' && <p className="scene-status">Loading the Moon…</p>}
      {status === 'failed' && (
        <p className="scene-status scene-failed" role="status">
          This browser could not start 3D graphics. The timeline, numbers and events still work.
        </p>
      )}
      <div className="scene-tools">
        <button type="button" onClick={() => act((s) => s.zoom(1.4))} aria-label="Zoom in">+</button>
        <button type="button" onClick={() => act((s) => s.zoom(1 / 1.4))} aria-label="Zoom out">−</button>
        {adjusted && (
          <button type="button" className="wide" onClick={() => act((s) => s.resetLook())}>Reset view</button>
        )}
      </div>
    </div>
  )
}
