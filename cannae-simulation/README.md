# Cannae, 216 BC 🗡️

A web app that simulates the battle of Cannae (2 August 216 BC), where Hannibal surrounded
and destroyed a Roman army almost twice the size of his own.

The battle is not animated by hand. About 250 blocks of roughly 500 men each move, fight,
lose heart and break on their own. Hannibal's famous **double envelopment has to emerge** from
a few simple orders and the combat rules. Change the conditions and see whether the trap still closes.

**To run it:** open `index.html` in any modern browser. Plain HTML, Canvas and JavaScript,
with no build step and no libraries.

## What you see
- **Map**: a top-down view of the plain by the Aufidus (Ofanto) river. Rome (red) starts in the
  north, Carthage (blue) in the south. The bright edge of each block is its front, faded blocks
  are fleeing, and × marks a destroyed block. Sparks show hand-to-hand fighting and dashed lines show missiles.
- **Captions** for each moment the simulation detects: the cavalry clash, the legions hitting
  the crescent, Hasdrubal's ride, the Africans wheeling inward, the trap closing, the collapse.
- **Timeline** with markers for those moments, a **Key moments** list (click to jump), live
  **force counters** and a **chart** of men still fighting on each side.
- **Hover** any block to see its name, strength, morale and status.
- **Outcome vs history**: at the end, the simulated losses are compared with Livy and Polybius.

## What if…?
| Setting | Historical | Try |
|---|---|---|
| Roman infantry depth | 5 ranks of blocks (≈1.4 km front) | 3 = a normal Roman line |
| Roman cavalry | 6,000 | more than Carthage's |
| Carthaginian cavalry | 10,000 | fewer than Rome's |
| Hannibal's centre | gives ground slowly | rigid, or falls back quickly |
| Hasdrubal rides around the Roman rear | yes | no |
| Random seed | 216 | any number |

Settings are saved in the URL, so a scenario can be shared as a link.

## Controls
| Key / action | Does |
|---|---|
| `Space` | Play / pause |
| `←` / `→` | Jump 5 minutes |
| `R` | Back to the start |
| Scroll / pinch, drag, double-click | Zoom, pan, reset the view |

## How the model works (`sim.js`)
- **Units**: each block has a position, facing, strength, morale and fatigue, and a type
  (heavy or light infantry, heavy or light cavalry) with its own speed, reach and turning rate.
- **Combat**: blocks in contact wear each other down every second. A hit on the **flank
  (×1.8) or rear (×2.6)** does far more damage and shakes morale. Cavalry gets a charge bonus.
  Men who are fleeing cannot defend themselves.
- **Crowding**: a block packed in among its own side fights badly and loses heart. A packed
  block with the enemy close **cannot run away**. That is what doomed the Roman mass.
- **Morale**: falls with casualties, flank and rear attacks, being surrounded, and seeing
  friends flee. Below a threshold a block routs. Only Hannibal's steadiest troops can rally.
- **Orders** (the only "script"):
  - Roman infantry: advance on the enemy, and turn to face horsemen without chasing them.
  - Gauls & Spaniards: when engaged, give ground slowly. The middle may fall back further than
    the ends, so the crescent turns inside out.
  - Africans: hold until the Romans have pushed level with them, then turn inward.
  - Hasdrubal: beat the Roman cavalry by the river, ride behind the Roman army, break the
    allied cavalry, then form a cordon across the Roman rear and charge.
  - Numidians: pin the allied cavalry without being drawn off the wing, then hunt fugitives.
- **Determinism**: fixed one-second steps and a seeded random generator. The same settings
  always give the same battle. The page simulates ahead of playback and records a frame every
  10 battle-seconds, so scrubbing is instant.

## Testing
```
node test/headless.js        # 20 historical runs plus what-ifs; exits 1 on failure
node test/headless.js 12 -v  # fewer runs, one line per battle
```
The test checks, across many seeds:
- **Historical settings:** the envelopment emerges in at least 90% of runs, with Roman dead
  between 45,000 and 72,000 and Carthaginian dead between 3,500 and 12,000.
- **Roman cavalry edge:** the envelopment becomes much rarer.

Typical medians are about 51,000 Roman and 5,700 Carthaginian dead.

## History and sources
- Polybius, *Histories* 3.107–117
- Livy, *Ab Urbe Condita* 22.40–52

The sources disagree on numbers. Polybius gives about 70,000 Romans killed and about
5,700 Carthaginians; Livy gives 48,200 Roman dead, about 19,000 captured and 14,500 escaped.
This model follows Polybius' order of battle: 80,000 Roman infantry, 10,000 of them left to guard
the camp, and 6,000 cavalry, against 40,000 infantry and 10,000 cavalry. Simplifications include
uniform 500-man blocks, a flat plain apart from the river, and no commanders on the field.
