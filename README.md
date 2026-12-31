# Aether Spire: Null Protocol

A 3D action RPG that runs in the browser. Climb three floors of a sky tower with an AI partner, draw sword skills with the trackpad, and shatter each guardian into crystal. All characters and places are original; there are no paid services and no accounts.

![Farm fields below the mountains](docs/screens/farm-from-village.jpg)

| Forest path | Bamboo way | Lyra and Kael |
|---|---|---|
| ![](docs/screens/forest-ingame.jpg) | ![](docs/screens/nature-bamboo.jpg) | ![](docs/screens/leads-together.jpg) |

## Run it

Needs [Node.js](https://nodejs.org) 22.12 or newer and a recent browser.

```
npm install
npm run dev
```

Open the address it prints (normally http://localhost:5173). Progress is saved in the browser.

| Command | Does |
|---|---|
| `npm run dev` | Play while developing |
| `npm run build` | Type-check and build into `dist/` |
| `npm run preview` | Play the built version |
| `npm test` | Run the automated tests |

To start somewhere else, add `?go=farm`, `hills`, `forest`, `village`, `bamboo` or `gorge` to the address, or `?floor=22` / `?floor=75`.

**Hosting.** The built game is plain files, so any static host works. `vercel.json` holds the settings for Vercel: import the repository there and press Deploy.

**Credits.** Textures are CC0 from Poly Haven and ambientCG; nature recordings are public domain or CC0. Sources are listed in `public/tex/*/LICENSES.txt` and `public/sound/SOURCES.txt`.

## Controls

| Input | Action |
|---|---|
| W A S D or arrows, Shift, Z | Move, sprint, switch between walking and jogging. In a boss fight A and D circle the boss |
| Two-finger sideways scroll, right-drag, or Q / C | Turn the camera |
| Click | Basic cut |
| Hold the button and let go, or U | Breaking Blow: slow, breaks guards, costs stamina |
| Draw a diagonal line, or J | Meteor Line |
| Draw a Z, or K | Tri-Arc Rush |
| Draw a circle, or I | Aegis Ring (guard) |
| Draw an X in two strokes, or O | Twin-Fang Sync, unlocked by 15 parries |
| Space | Jump while the sword is sheathed, dodge while it is drawn |
| V | Jump, always |
| B | Dodge, always |
| 1 or R | Switch: partner parries and takes over |
| 2 or H | Heal |
| 3 or F | Burst |
| F when a guardian kneels | Finishing move |
| X | Change who leads, Kael or Lyra (outside fights) |
| E | Talk, open, enter, use the gate |
| L | Lock on |
| G | Change the view: behind, first person, diorama |
| Shift+G | Tune the diorama: presets, sharp band, blur, lens, pitch |
| Scroll up/down | Look up and down in first person, zoom in the diorama |
| T | Use a teleport crystal |
| Tab | Menu |

**Fighting.** Dodges and heavy blows use stamina, the yellow bar. Meteor Line, Tri-Arc Rush and Twin-Fang need a moment before they can be drawn again; too early, they come out as a plain cut. Some rows of skills are combos whose last hit lands harder. Every level gives a point for a weapon path. Combos and paths are under Tab > Skills.

**Swords.** Every blade you find looks different, in Kael's hand and in Lyra's, and so does its scabbard. Equip one under Tab > Inventory. Once Brannoc the smith has his fire back (ask him why it is cold), he can improve any blade three times for Ember Shards, Lake Scales or Blue Wicks. Each step adds a little power and changes how the sword looks.

**Finding the guardian.** Each floor's arena is sealed. West of the road lies open country with a village, hidden places, a rare beast and a cave. The sigil that opens the gate is in the vault under that cave.

**Difficulty** (Easy, Medium, Hard) is chosen on the title screen and can be changed at any time under Tab > Settings.

**Picture quality** is there too. Low runs coolest. High is the default. Ultra adds HDR highlights, finer shadows, contact shading and ray-marched reflections on wet ground, drawn at up to 1.5 times the resolution; it uses more power. The rays are traced through the picture on screen, not by ray-tracing hardware, which browsers cannot use.

**Voice is optional** and off until enabled in the menu: say "Switch", "Heal" or "Burst". It uses the browser's own speech recognition, and some browsers, including Chrome, send microphone audio to their maker's servers to do that. Leave it off to keep everything on your computer.

There are hidden quests. Someone's forge is cold, a map is unfinished, small lights are missing, and a song has lost its pages.

## Your own models

Drop `.glb` characters or a sky picture into `public/`. See [docs/MODELS.md](docs/MODELS.md).

## How it is organised

| Folder in `src/` | Job |
|---|---|
| `core/` | Shared types, event bus, camera, and `data.ts`: all names, skills and floor layouts |
| `combat/` | Rules only, no graphics: player, partner, enemies, bosses that adapt to your habits, pathfinding |
| `growth/` | Levels, skill proficiency, items, quests, dialogue, personality |
| `input/` | Keyboard, trackpad, gesture recognition, voice |
| `actors/` | Characters and monsters, their procedural animation, and the `.glb` loader |
| `world/` | The three floors, sky, water, citadel |
| `render/` | Soft toon lighting and shadows |
| `fx/` | Crystal shatter, trails, impacts, post-processing |
| `ui/`, `audio/` | Heads-up display; synthesised music and sound |

`main.ts` connects them. Combat never touches graphics: it changes state and emits events, and everything else reacts. That is why fights can be tested without a browser, and why new controllers only need to send the same `Intent` messages.

## Libraries

| Project | Used for |
|---|---|
| [Babylon.js](https://github.com/BabylonJS/Babylon.js) | Rendering |
| [Jolt Physics](https://github.com/jrouwe/JoltPhysics.js) | Crystal shards |
| [Recast Navigation](https://github.com/isaac-mason/recast-navigation-js) | Pathfinding |
| [FastNoiseLite](https://github.com/Auburn/FastNoiseLite) | Terrain and rocks |

Considered: see [docs/REPOSITORY_ANALYSIS.md](docs/REPOSITORY_ANALYSIS.md). In short, Terrain3D and Voxel Tools need Godot, ozz-animation has no ready-made web package, raylib is a second engine, and Effekseer and Material Maker stay as options. meshoptimizer is installed but not used yet.

## AI tools

Code, models, textures, music and text were made with Claude Code. No image, music or 3D generation service was used.
