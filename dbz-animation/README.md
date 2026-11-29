# Saiyan Showdown ⚡

A ~25-second Dragon Ball Z–inspired anime fight scene, drawn completely with code
(HTML5 Canvas + vanilla JavaScript, sound made with the Web Audio API). It doesn't use
any images or libraries, and the fighters are original characters.

**To run it:** open `index.html` in any modern browser.

## What happens
1. **Title**: a quiet wasteland at dusk under a big moon
2. **Power-up**: the aura flares, rocks float, the ground shakes and the scouter counts up
3. **Transformation**: golden hair, lightning, ground cracks, *"IT'S OVER 9000!!!"* (the scouter breaks)
4. **Rival arrives**: a horned villain drops from the sky, and both fighters charge energy balls
5. **Beam struggle**: blue and purple beams collide, push back and forth, then the hero goes FULL POWER
6. **Explosion**: shockwaves, debris and smoke, then *To be continued...* and the animation loops

## Controls
| Key / button | Action |
|---|---|
| `Space` / ⏸ | Pause / play |
| `R` / ↻ | Replay from the start |
| `M` / 🔊 | Sound on/off (synthesized rumble, beam hum and explosions) |

## Techniques used
- Particle systems (aura flames, sparks, smoke, debris) with additive blending (`globalCompositeOperation = 'lighter'`)
- A timeline with eased keyframes for the camera (pan, zoom, screen shake) and the fighters' poses
- Stick-figure skeletons blended between poses, drawn as glowing silhouettes using `shadowBlur`
- Lightning made with recursive midpoint displacement
- Radial gradients for the energy balls, the beams and the explosion fireball
