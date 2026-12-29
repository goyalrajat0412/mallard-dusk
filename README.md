# Mallard Dusk

A 3D duck shooting game you play with a finger gun and your webcam, or with a mouse.

**[Play it](https://goyalrajat0412.github.io/mallard-dusk/)** (Chrome or Edge on a computer with a webcam works best)

![A river otter watching ducks over a marsh at sunset](screenshot.png)

- Your hand steers the crosshair, dropping your thumb fires, and flicking upwards reloads. With a mouse, right-click reloads.
- Two players can share one webcam.
- The music follows the time of day and the action.
- Fog, rain, a rare silver duck, wind-up toys you mustn't shoot, and a slow-motion last shot.
- Hand tracking runs in the browser. The video never leaves your computer.
- Every model, texture and sound is made in code. Built with three.js.

## Code

- `src/main.js` rounds, flight, shooting and screens
- `src/hand.js`, `src/aim.js` camera, hand set-up, aiming and trigger
- `src/world.js` sky, water and land. `src/duck.js`, `src/otter.js`, `src/shapes.js` models
- `src/look.js` bloom, light rays and colour. `src/fx.js` feathers and splashes. `src/audio.js` music and sound, all synthesised
- `src/scores.js` high scores. `SCORES.md` explains how to put them online
- `docs/` the built website, served by GitHub Pages

Build with `npm install && npm run build`.

## Credits

[three.js](https://threejs.org) (MIT), [MediaPipe](https://ai.google.dev/edge/mediapipe) hand tracking (Apache 2.0), and the Syne and Figtree fonts (SIL Open Font License). A hobby project.
