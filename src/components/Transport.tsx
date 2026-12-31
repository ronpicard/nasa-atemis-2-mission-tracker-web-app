import { useMemo } from 'react'
import type { ClockSnapshot, MissionClock } from '../lib/clock'
import { EVENTS, PHASES, nextEvent, phaseAt, previousEvent } from '../lib/events'
import { SPEEDS, formatEastern, formatMet, formatUtc, guidedRate, type Speed } from '../lib/playback'
import { MISSION_END, readoutAt } from '../lib/trajectory'

const W = 1000
const H = 60
const x = (t: number) => (t / MISSION_END) * W

function paceLabel(t: number) {
  const r = guidedRate(t)
  if (r < 90) return `${Math.round(r)}× real time`
  if (r < 5400) return `${Math.round(r / 60)} min per second`
  return `${(r / 3600).toFixed(1)} h per second`
}

export function Transport({ clock, snap }: { clock: MissionClock; snap: ClockSnapshot }) {
  const { t, playing, speed } = snap
  const profile = useMemo(() => {
    const top = 410_000
    let d = `M0 ${H}`
    for (let i = 0; i <= 300; i++) {
      const at = (MISSION_END * i) / 300
      d += `L${x(at).toFixed(1)} ${(H - (readoutAt(at).earthKm / top) * (H - 6)).toFixed(1)}`
    }
    return `${d}L${W} ${H}Z`
  }, [])
  const before = previousEvent(t)
  const after = nextEvent(t)
  const ended = t >= MISSION_END
  const onKey = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 3600 : 300
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') clock.seek(t + step)
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') clock.seek(t - step)
    else if (e.key === 'PageUp') clock.seek(after?.t ?? MISSION_END)
    else if (e.key === 'PageDown') clock.seek(before?.t ?? 0)
    else return
    e.preventDefault()
  }

  return (
    <section className="transport" aria-label="Mission playback">
      <div className="transport-row">
        <div className="transport-buttons">
          <button type="button" className="icon" disabled={!before} onClick={() => before && clock.seek(before.t)} aria-label="Previous event">
            <svg viewBox="0 0 24 24" aria-hidden><path d="M6 5h2.5v14H6zM20 5v14L9.5 12z" /></svg>
          </button>
          <button type="button" className="play" onClick={() => clock.toggle()}>
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d={playing ? 'M6 5h4v14H6zM14 5h4v14h-4z' : 'M7 4.5v15L20 12z'} />
            </svg>
            {playing ? 'Pause' : ended ? 'Replay' : 'Play'}
          </button>
          <button type="button" className="icon" disabled={!after} onClick={() => after && clock.seek(after.t)} aria-label="Next event">
            <svg viewBox="0 0 24 24" aria-hidden><path d="M15.5 5H18v14h-2.5zM4 5v14l10.500-7z" /></svg>
          </button>
        </div>
        <div className="clock">
          <strong className="num">{formatMet(t)}</strong>
          <span>since launch</span>
        </div>
        <div className="clock clock-date">
          <strong className="num">{formatEastern(t)}</strong>
          <span className="num">{formatUtc(t)}</span>
        </div>
        <label className="speed">
          <span>Speed</span>
          <select
            value={String(speed)}
            onChange={(e) => clock.setSpeed(e.target.value === 'guided' ? 'guided' : (Number(e.target.value) as Speed))}
          >
            {SPEEDS.map((s) => <option key={s.label} value={String(s.value)}>{s.label}</option>)}
          </select>
          {speed === 'guided' && <small className="num">{paceLabel(t)}</small>}
        </label>
      </div>
      <div className="scrub">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden>
          <defs>
            <clipPath id="flown"><rect x="0" y="0" width={x(t)} height={H} /></clipPath>
          </defs>
          <path d={profile} className="profile" />
          <path d={profile} className="profile-done" clipPath="url(#flown)" />
          {EVENTS.map((e) => <line key={e.id} x1={x(e.t)} x2={x(e.t)} y1={e.major ? 0 : H - 14} y2={H} className={e.major ? 'tick major' : 'tick'} />)}
        </svg>
        <span className="needle" style={{ left: `${(t / MISSION_END) * 100}%` }} aria-hidden />
        <input
          type="range" min={0} max={MISSION_END} step={1} value={Math.round(t)}
          aria-label="Mission time"
          aria-valuetext={`${formatMet(t)} since launch, ${phaseAt(t)}`}
          onChange={(e) => clock.seek(Number(e.target.value))}
          onKeyDown={onKey}
        />
      </div>
      <div className="phases" aria-hidden>
        {PHASES.map((p, i) => {
          const end = PHASES[i + 1]?.start ?? MISSION_END
          const share = (end - p.start) / MISSION_END
          return share < 0.03 ? null : (
            <span key={p.name} className={phaseAt(t) === p.name ? 'on' : ''} style={{ left: `${(p.start / MISSION_END) * 100}%`, width: `${share * 100}%` }}>{p.name}</span>
          )
        })}
      </div>
      <p className="scrub-key">Height of the shape: distance from Earth</p>
    </section>
  )
}
