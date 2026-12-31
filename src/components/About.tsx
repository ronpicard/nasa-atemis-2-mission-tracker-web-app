import reid from '../assets/crew/reid-wiseman.webp'
import victor from '../assets/crew/victor-glover.webp'
import christina from '../assets/crew/christina-koch.webp'
import jeremy from '../assets/crew/jeremy-hansen.webp'
import { RAW_STATE_COUNT } from '../lib/trajectory'
import { SOURCES } from '../lib/events'

const CREW = [
  { name: 'Reid Wiseman', role: 'Commander, NASA', photo: reid, href: 'https://www.nasa.gov/people/reid-wiseman/' },
  { name: 'Victor Glover', role: 'Pilot, NASA', photo: victor, href: 'https://www.nasa.gov/people/victor-j-glover/' },
  { name: 'Christina Koch', role: 'Mission specialist, NASA', photo: christina, href: 'https://www.nasa.gov/people/christina-hammock-koch/' },
  { name: 'Jeremy Hansen', role: 'Mission specialist, CSA', photo: jeremy, href: 'https://www.asc-csa.gc.ca/eng/astronauts/canadian/active/jeremy-hansen.asp' },
]
const Out = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a href={href} target="_blank" rel="noreferrer">{children}</a>
)

export function About() {
  return (
    <>
      <section className="block" aria-labelledby="crew-title">
        <h2 id="crew-title">The crew of Integrity</h2>
        <ul className="crew">
          {CREW.map((c) => (
            <li key={c.name}>
              <img src={c.photo} alt="" width="72" height="72" loading="lazy" />
              <div><Out href={c.href}>{c.name}</Out><span>{c.role}</span></div>
            </li>
          ))}
        </ul>
      </section>
      <section className="block" id="accuracy" aria-labelledby="accuracy-title">
        <h2 id="accuracy-title">What is real and what is drawn</h2>
        <div className="truth">
          <div>
            <h3>From NASA data</h3>
            <p>
              Orion's path from upper stage separation to the edge of the atmosphere. It comes from {RAW_STATE_COUNT.toLocaleString('en-US')}{' '}
              positions in the <Out href={SOURCES.bet.href}>trajectory NASA reconstructed after the flight</Out>, thinned
              to stay within 1 km of every one. The numbers are calculated from it. They are not live telemetry.
            </p>
            <p>
              The Moon and Sun come from <Out href={SOURCES.horizons.href}>JPL Horizons</Out>, and the stars from ESA's Hipparcos
              catalogue. Sizes, distances and sunlight are to scale, so the Earthset and eclipse happen when they really did.
            </p>
          </div>
          <div>
            <h3>Estimated</h3>
            <p>
              The first 3 hours 23 minutes and the last 14 minutes. NASA has not published those positions, so they are
              fitted to published times, orbit sizes and altitudes. They are drawn in yellow and marked ≈.
            </p>
          </div>
          <div>
            <h3>Illustration only</h3>
            <p>
              Which way Orion points, its surface detail, the rocket, flames, parachutes, ground and clouds. Dots and labels
              are drawn larger than life so you can find things.
            </p>
          </div>
        </div>
      </section>
    </>
  )
}
