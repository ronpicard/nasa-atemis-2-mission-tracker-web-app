# Artemis II Mission Replay

Replay NASA's Artemis II mission in 3D, from launch on April 1, 2026 to splashdown on April 10. Play it, scrub it, or jump to an event. The distance, speed and view always match the moment you are watching.

**[Open the app](https://ronpicard.github.io/nasa-atemis-2-mission-tracker-web-app/)**

This is an unofficial fan project. It is not made, endorsed or checked by NASA. For official information see [NASA's Artemis II page](https://www.nasa.gov/mission/artemis-ii/).

## What it does

- Plays the 9 days, 1 hour and 32 minutes in about 5 minutes, slowing down for the important parts. Fixed speeds go from real time to 6 hours per second.
- Six views: guided, whole path, beside Orion, Moon flyby, Earth, and out the window. Drag to look around and pinch or scroll to zoom.
- 27 events, each linked to its source.
- Works with touch, keyboard and reduced motion. Without 3D graphics, the timeline and numbers still work.
- Links to a moment, such as `#t=432330&view=moon`.
- Shows the latest posts from NASA's missions blog, or a plain link if the feed is down.

## What is real

| Part | Source |
| --- | --- |
| Orion's path, upper stage separation to entry | NASA/JSC reconstructed trajectory: 13,303 positions, thinned to stay within 1 km of each |
| Moon and Sun positions, event times | [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) and NASA's mission blog |
| Earthset, Earthrise, eclipse, closest and farthest points | Calculated from that trajectory. Tests compare them with NASA's published figures |
| First 3 h 23 min and last 14 min | **Estimated** to fit published times, orbits and altitudes. Drawn in yellow, marked ≈ |
| Orion's attitude and surface detail, rocket, flames, parachutes, ground, clouds | **Illustration only** |

Nothing here is live telemetry.

## Development

Needs Node 22 or later.

```bash
npm ci
npm run dev      # local server
npm run lint
npm test
npm run build
npm run deploy   # build for GitHub Pages and publish to gh-pages
```

`node scripts/build-mission-data.mjs` rebuilds `src/data/trajectory.json` and `public/data/stars.json`. It downloads the sources once and keeps them in `.cache/`.

- `src/lib/`: trajectory, sky geometry, events, clock and pacing. No 3D code, all tested.
- `src/scene/`: the three.js scene, in true scale.
- `src/components/`: controls and text.

## Credits

- Trajectory: NASA/JSC and NAIF/JPL
- Moon map and terrain: NASA's Scientific Visualization Studio, Lunar Reconnaissance Orbiter
- Earth maps: NASA Blue Marble and Black Marble
- Stars: ESA, Hipparcos
- Crew portraits: NASA and CSA
- Fonts: Barlow, SIL Open Font License

The code is under the [MIT License](LICENSE).
