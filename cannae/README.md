# Battle of Cannae, 216 BC

A 3D replay of Hannibal's double envelopment of the Roman army at Cannae
(2 August 216 BC), drawn with [Three.js](https://threejs.org). About 8,400 animated
soldiers and horsemen, one figure for every 15 men, march, fight and fall across a
sunlit Apulian plain, with the river Aufidus along the western flank.

**To run it:** serve this folder with any static web server and open `index.html`, for
example:

```sh
cd cannae
python3 -m http.server 8000
# then open http://localhost:8000
```

Opening the file directly (`file://`) doesn't work, because browsers block ES modules
from local files. Three.js is loaded from the jsDelivr CDN, so you need an internet
connection.

## What happens (about 3 minutes at 1×)
1. **Deployment**: the deep Roman block faces Hannibal's forward-bulging crescent of Gauls and Iberians, with African veterans held back on both wings
2. **The cavalry clash by the Aufidus**: Hasdrubal's heavy horse destroys the Roman cavalry against the river
3. **The crescent bends**: the legions push the Gallic centre back until it bows inward
4. **The trap closes**: the African infantry turn inward onto both Roman flanks
5. **Hasdrubal's ride**: he circles behind the Roman army, routs Varro's allied cavalry, and leaves the Numidians to pursue them
6. **Encirclement**: Hasdrubal hits the Roman rear and the surrounded army is destroyed

## Who is who
| Side | Unit | Look |
|---|---|---|
| Rome | Roman and allied infantry | Red tunics, tall rectangular shields, black plumes |
| Rome | Roman cavalry (Paullus), allied cavalry (Varro) | Red riders |
| Carthage | Gauls and Iberians | Pale blue and white, oval shields, looser ranks |
| Carthage | African infantry | Dark blue, dense blocks |
| Carthage | Heavy cavalry (Hasdrubal) | Dark blue riders |
| Carthage | Numidian light cavalry | Pale blue riders in a loose swarm |

## Controls
| Key / control | Action |
|---|---|
| `Space` / play button | Play or pause |
| `←` `→` | Back or forward 5 seconds |
| `1`–`6` / numbered markers | Jump to a phase |
| Timeline bar | Scrub to any moment, forwards or backwards |
| ½× 1× 2× 4× | Playback speed |
| Drag / scroll on the scene | Free camera (orbit, pan, zoom) |
| `C` / Camera button | Switch back to the cinematic camera |
| `B` / Banners button | Show or hide unit banners |

Adding `?t=120` to the address opens the battle at 120 seconds.

## How it works
- **Scripted, scrubbable replay** (`js/battle.js`, `js/timeline.js`): each formation is keyframed (front position, facing, width, curvature, strength). Values are interpolated with monotone cubic splines, so everything is deterministic and you can scrub in both directions. Some units follow others: the Roman front moulds itself to the Gallic crescent, the Africans hug the Roman flanks, and Hasdrubal presses against the shrinking Roman rear.
- **Casualties**: when a unit loses strength its rear ranks thin out. The exact moment and place each figure falls is worked out once at load, so bodies stay where they fell and get back up if you rewind.
- **GPU animation** (`js/figures.js`): figures are low-poly meshes drawn with `InstancedMesh` (three draw calls for all soldiers). Each vertex knows which limb it belongs to, and a vertex shader swings legs, arms, spears and horses' necks for marching, fighting, galloping and falling.
- **Scene** (`js/world.js`): procedural terrain with fBm noise hills and mountains, a shader river with sun glints, a gradient sky, umbrella pines and cypresses, and long shadows from a low morning sun.
- **Dust** (`js/dust.js`): particles thrown up by fighting and galloping, carried north-west by the south-easterly wind (the Volturnus) into the Romans' faces.
- **Camera** (`js/camera.js`): a Catmull-Rom path through hand-placed shots, some of which track Hasdrubal's cavalry.

## Sources and simplifications
Numbers follow **Polybius** (*Histories* 3.107–117): about 70,000 Roman and allied infantry and
6,000 cavalry on the field (another 10,000 guarded the Roman camp and aren't shown),
against 40,000 Carthaginian infantry and 10,000 cavalry. Polybius gives about 70,000 Roman
dead and 5,700 Carthaginian; **Livy** (22.44–49) gives about 48,000 Roman dead. Distances
are compressed, timings are shortened from several hours to three minutes, skirmishers are
left out, and the exact site and river bank are still debated.
