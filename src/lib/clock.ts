import { useSyncExternalStore } from 'react'
import { advance, guidedView, type SceneView, type Speed, type View } from './playback'
import { MISSION_END } from './trajectory'

export type ClockSnapshot = { t: number; playing: boolean; speed: Speed; view: View; started: boolean }

/** Mission clock. The 3D scene reads `t` every frame; React hears about it ten times a second. */
export class MissionClock {
  t = 0
  playing = false
  speed: Speed = 'guided'
  view: View = 'guided'
  /** Before the first play the guided view shows the whole path. */
  started = false
  private listeners = new Set<() => void>()
  private snap: ClockSnapshot = this.make()
  private lastNotify = 0

  private make(): ClockSnapshot {
    return { t: this.t, playing: this.playing, speed: this.speed, view: this.view, started: this.started }
  }
  private emit() {
    this.snap = this.make()
    this.lastNotify = performance.now()
    this.listeners.forEach((f) => f())
  }
  subscribe = (f: () => void): (() => void) => {
    this.listeners.add(f)
    return () => void this.listeners.delete(f)
  }
  snapshot = () => this.snap

  get sceneView(): SceneView {
    if (this.view !== 'guided') return this.view
    return this.started ? guidedView(this.t) : 'path'
  }
  tick(realSeconds: number) {
    if (!this.playing) return
    this.t = advance(this.t, realSeconds, this.speed)
    if (this.t >= MISSION_END) this.playing = false
    if (!this.playing || performance.now() - this.lastNotify > 100) this.emit()
  }
  seek(t: number) {
    this.t = Math.min(MISSION_END, Math.max(0, t))
    this.started = true
    this.emit()
  }
  toggle() {
    if (!this.playing && this.t >= MISSION_END) this.t = 0
    this.playing = !this.playing
    this.started = true
    this.emit()
  }
  pause() {
    if (!this.playing) return
    this.playing = false
    this.emit()
  }
  setSpeed(speed: Speed) {
    this.speed = speed
    this.emit()
  }
  setView(view: View) {
    this.view = view
    this.emit()
  }
}

export const useClock = (clock: MissionClock) => useSyncExternalStore(clock.subscribe, clock.snapshot)
