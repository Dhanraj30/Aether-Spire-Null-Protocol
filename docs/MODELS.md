# Using your own 3D models and sky

Everything here is optional. Put a file in the right place, refresh the browser, and it replaces the built-in version. If a file is missing or broken the game keeps its own version and prints the reason in the browser console (lines starting with `[models]` or `[sky]`).

## Files

| File | Replaces | Needs |
|---|---|---|
| `public/models/hero.glb` (or `hero.vrm`) | Kael | Humanoid skeleton |
| `public/models/vanguard.glb` (or `partner.glb`, `partner.vrm`) | Lyra | Humanoid skeleton |
| `public/models/boss_ignis.glb` | Floor 1 boss | Its own animation clips |
| `public/models/boss_leviathan.glb` | Floor 22 boss | Its own animation clips |
| `public/models/boss_sentinel.glb` | Floor 75 boss | Its own animation clips |
| `public/models/mob_shardling.glb`, `mob_bogcrawler.glb`, `mob_gravewisp.glb` | Small enemies | Their own animation clips |
| `public/sky/floor1.jpg`, `floor22.jpg` (or `.png`) | The sky | 360° panorama, twice as wide as tall |

Floor 75 is indoors, so it has no visible sky.

## Hero and partner

The game plays its own sword moves on your model, so **you do not need any animations**. The model needs a skeleton:

1. Make the character standing in a T-pose or A-pose, with **empty hands** (the game adds the sword and rapier).
2. Rig it. Mixamo's auto-rigger works; so do VRoid Studio exports and the usual Blender, 3ds Max and AI-generator bone names.
3. Mixamo downloads FBX. Open it in Blender and export as **glTF Binary (.glb)**.

Loose hair, capes and coats move only as far as the skeleton moves them, unless the file has cloth bones: chains named `spring_<group>_<column>_<segment>` plus a last `spring_<group>_<column>_end`, columns numbered along the hem. Groups: `coatL`, `coatR`, `skirt`, `panel` (lies on the skirt), `cape`, `hair`. See `src/actors/drape.ts`.

A material named `face` may hold a 4 x 4 grid of faces: calm, smile, fierce, hurt from top to bottom; eyes open, half, shut and speaking from left to right. The game then blinks and changes mood.

## Townspeople

`public/models/town-man.glb` and `town-woman.glb` hold every garment, hairstyle, beard and hat as a mesh of its own, all on one skeleton. `src/actors/town-model.ts` picks the parts for each person, joins them and colours them. Delete a file and those people go back to the built-in body.

- A person's look is a `TownLook` (`src/core/types.ts`), written per name in `src/core/folk.ts`. Anything left out is chosen from the name, so the same person always looks the same. When `outfit` is given, no hat is added unless `hat` says so (guards keep their helmet).
- Mesh names are `<kind>__<part>`. Kinds: `face`, `skin`, `hair`, `cloth`, `metal`. Which parts make an outfit is the `WEAR` table; hair and hats are in `HAIR` and `UNDER`.
- Cloth is painted light grey and tinted in the game. The colour slot is packed into the texture coordinate: u = (slot + u) / 8, slot 0 keeps its own colour, 1 main, 2 shirt, 3 legs, 4 trim.
- Faces are a 4 x 4 grid as above. Skin is painted warm, the iris pure blue and the brows pure green; the game replaces those with the person's colours. People older than 0.6 use the lined face.
- `size` under 0.9 makes a child: smaller, with a larger head.

## Bosses and enemies

Export one `.glb` holding all clips. Clips are matched by words in their names:

`idle`, `walk`, `run`, `attack` (or slash, swing, smash), `hurt` (or hit react, impact), `stagger` (or stun), `death`, `roar`

Only `idle` and one `attack` really matter; the rest fall back. The first part of an attack clip plays during the warning, the rest on the hit.

## Fine tuning

Size and direction are worked out automatically. To override them, create `public/models/models.json`:

```json
{ "hero": { "height": 1.8, "yaw": 0, "weapon": true, "ink": true }, "boss_ignis": { "height": 5, "yaw": 180 } }
```

`height` is in metres, `yaw` in degrees. `weapon: false` hides the game's sword if your model already holds one. `ink: false` removes the thin contour.

## Keep it fast

Aim for under 60,000 triangles and 2048-pixel textures per character. Export without Draco, Meshopt or KTX2 compression: those need a decoder that is downloaded from the internet.

## Credits

`public/models/hero.glb` and `vanguard.glb` are our own models, built by script in `~/Developer/game/model-lab` (see its `NOTES.md`). Their body shape, hands, ears and skin weights come from the MakeHuman base mesh and rig, released by the MakeHuman team under CC0 1.0 (no conditions; credit is given as a courtesy). Clothes, armour, face, hair and textures were made for this game. To go back to the built-in hero, delete the file. `town-man.glb` and `town-woman.glb` are made the same way, on the same CC0 MakeHuman base.
