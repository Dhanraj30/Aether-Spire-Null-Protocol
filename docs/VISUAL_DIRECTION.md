# Visual direction

What the game should look and feel like, taken from the pictures in `assets/references/`. That folder stays on this machine: the pictures guide light, mood, layout and play, and nothing in them is copied. Names, characters, buildings and symbols in the game are our own.

## The look in one paragraph

Anime characters in a painted world. Faces, hair and clothes have clear shapes with soft two-step shading and a thin contour; stone, wood and grass carry painted detail with real light on them. Every place has one warm light and one cool light. Magic is the brightest thing on the screen, and it is always moving.

## Rules for every screen

1. **Warm against cool.** Sun, lamps, fire and seals are gold to orange. Shadow, mist, sky and the hero's magic are blue to teal. Guardians and danger use red or violet.
2. **Three depths.** Something near and dark at the edge, the play area in the middle with the clearest light, something large and pale far away. From outdoors, the citadel is that far thing wherever possible.
3. **Light tells you where to go.** The next goal is lit: a glowing door, a lamp, a ray, a smoking chimney.
4. **Air is visible.** Mist lies low in dungeons, rays fall through openings, dust and petals drift in the light.
5. **The fighter reads first.** Dark coat on a light ground, bright blade on a dark one. Effects go round the body and never cover the face or the red ground warnings.
6. **Quiet screen.** Thin cyan lines on dark glass, gold only for what matters now. Panels fade when they are not needed.

| Use | Colours |
|---|---|
| Hero magic, menus | `#7feaf4` `#4f93ff` core `#ffffff` |
| Partner magic, goals, rewards | `#ffce7a` `#ff7a4a` |
| Danger, guardians | `#ff4a5c` `#a04cff` |
| Day | sky `#7fb4e8`, sun `#ffe2b0`, shade `#4a5a8c` |
| Dusk | sky `#c9a0d8`, sun `#ffb46a`, shade `#3f3a6c` |
| Underground | mist `#2f8f96`, fire `#ff9a3c`, stone `#3a4048` |

## Picture by picture

### 1. Guild hall
- **Place:** two-storey timber hall, carved posts, gallery with rails, tall arched windows, ring chandelier, curved panelled counter, a huge notice board with a map.
- **Light:** daylight in broad dusty beams from the left, lamps on the walls, honey-coloured wood.
- **People:** each one has a trade you can read from behind: armour, satchel, apron, cloak, quiver.
- **In the game:** the *Climbers' Hall*. You sign the ledger at the counter; the board hands out real quests and marks them on the map; the crowd changes as you climb.

### 2. Sealed temple
- **Place:** stepped shrine under a shaft of light, square columns on both sides, hanging roots, moss, broken slabs, a stair to a door closed by a glowing seal.
- **Light:** teal shaft from above, orange seal and torches below, thick low mist.
- **In the game:** the last room of each dungeon. The seal has parts that light up as you solve the room, then the door opens and the guardian wakes.

### 3. Legendary sword
- **Place:** a round stage with steps, floating crystals, bowls of candles, fallen columns.
- **Light:** the sword is the lamp: white core, gold at its foot, rays upward.
- **In the game:** how every hidden sword is found. The room answers as you walk closer, then a short scene when you draw it.

### 4. Feature sheet and its close-ups (5 to 15)
| Picture | What makes it work | In the game |
|---|---|---|
| Open world | A tiny hero on a ledge, islands with waterfalls, city beyond | Lookouts that show a place you can really reach; more islands |
| Goal box | Gold mark, quest name, task, distance | The goal line under the health bars |
| Boss battle | The guardian fills half the screen, its light colours the room, one huge cyan arc | Bigger entrances, room light that follows the guardian's phase, hit counter |
| Switch | Two colours of magic crossing, the word itself as a flash | Warm partner arcs over cool hero arcs, a joint attack |
| Menu in the world | Four round signs on rings in front of the hand | Quick ring: bag, skills, map, quests |
| Vertical adventure | Wings of light, islands at different heights | Gliding from lookouts, climbing marked walls |
| Sword skills | Several thin rings round the body, broken edges, sparks | Each skill has its own arc, ring and colour |
| World event | Red banner with a clock, a giant with a lit core, several fighters | A golem that wakes on the Downs at times; townspeople help |
| Crafting | Dark room, fire on the face, a simple list beside it | The smith's bench: see the blade, what it needs and the change |
| Camp | Blue night, one fire, faces turned to each other | Camps where you rest, cook and talk; the bond grows |
| Underwater | Rays from above, domed ruins, slow swimming | A sunken quarter of floor 22 |
| Sky citadel | Violet clouds, gold ring round the tower | The sunset view on the title and character screens, and at the end of a floor |

### 17. Character roles
- **What works:** you know each one's trade from the shoulders up: crossed straps and collar, white plate with gold, scratched heavy steel, apron and goggles, dark hood with gold edges.
- **In the game:** Kael and Lyra keep their own designs. New people take the roles, with our own faces and names: Dorn the retired heavy knight, an apprentice smith with goggles beside Brannoc, and later a hooded rival who appears before the guardians.

### 16. Floors of the Spire
- **What works:** each band of floors is one clear colour and shape seen from far away: green wall, dark pines, orange rock, white and blue ice, pale ruins, black rock with blue fire, gold towers.
- **In the game:** every floor keeps to its band's colour, and carries the same six parts: town, open country, cave, monsters with their materials, guardian, portal. The order is in [ROADMAP.md](ROADMAP.md).

## How it reaches the game

- **Characters:** leads up to 60,000 triangles, townspeople up to 25,000, modelled faces with four moods, clothes with folds, seams and layers. Colours are set per person, not per model.
- **Movement:** weight shifts before a step, the coat and hair follow late, the head looks first. Attacks have a clear wind-up, a fast cut and a settle.
- **Materials:** painted colour plus a surface normal; stone and wood take light, skin takes a soft warm fill, metal takes a sharp highlight.
- **Effects:** a white core, a coloured body, a soft glow, a broken edge, then a few sparks. Less than a second for a cut, up to two for the largest skills.
- **Speed:** 60 frames a second on *high*, at 1280 x 720, on the development laptop. Anything that costs more is left for *ultra*.

## Checking a new scene

Take one picture and ask: Is there a warm and a cool light? Can you name the near, middle and far things? Is the goal the brightest still thing? Can you see the hero in one glance? Does something move in the air? Then play it: every striking thing in the picture should do something.
