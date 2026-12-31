import { phaseAt } from '../lib/events'
import { formatDistance, formatSpeed, roughly, type Units } from '../lib/playback'
import { readoutAt } from '../lib/trajectory'

export function Readouts({ t, units, onUnits }: { t: number; units: Units; onUnits: (u: Units) => void }) {
  const r = readoutAt(t)
  const nasa = r.source === 'nasa'
  const show = (v: number) => (nasa ? v : roughly(v))
  const about = nasa ? '' : '≈ '
  const speed = units === 'mi' ? 'mph' : 'km/h'
  const k = units === 'mi' ? 1.609344 : 1
  const distance = (km: number) => about + formatDistance(show(km / k) * k, units)
  const velocity = (kms: number) => about + formatSpeed((show((kms * 3600) / k) * k) / 3600, units)
  const light = r.lightSeconds < 0.01 ? 'under 0.01 s' : `${r.lightSeconds.toFixed(2)} s`
  return (
    <section className="readouts" aria-label="Distance and speed">
      <div className="readouts-head">
        <h2>{phaseAt(t)}</h2>
        <div className="units" role="group" aria-label="Units">
          {(['mi', 'km'] as const).map((u) => (
            <button key={u} type="button" aria-pressed={units === u} onClick={() => onUnits(u)}>{u}</button>
          ))}
        </div>
      </div>
      <dl>
        <div><dt>From Earth</dt><dd className="num">{distance(r.earthKm)} <small>{units}</small></dd></div>
        <div><dt>From the Moon</dt><dd className="num">{distance(r.moonKm)} <small>{units}</small></dd></div>
        <div><dt>{r.speedBasis === 'ground' ? 'Speed over ground' : 'Speed, from Earth'}</dt><dd className="num">{velocity(r.speedKms)} <small>{speed}</small></dd></div>
        <div><dt>Radio delay, one way</dt><dd className="num">{light}</dd></div>
      </dl>
      <p className={nasa ? 'provenance nasa' : 'provenance estimated'}>
        {nasa ? (
          <><b>NASA trajectory.</b> Calculated from the path NASA reconstructed after the flight.</>
        ) : (
          <><b>Estimate.</b> NASA has not published the path for this part. These are rounded guesses that fit the known times.</>
        )}
      </p>
    </section>
  )
}
