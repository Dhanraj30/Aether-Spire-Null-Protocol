# Adventure roadmap

One part at a time. Each part is its own module, has a test or a picture check, and can be played before the next begins. The order follows how much a part adds to an ordinary hour of play. Looks follow [VISUAL_DIRECTION.md](VISUAL_DIRECTION.md).

## In the game already

Three floors with towns, villages and open country; a dungeon under each floor; forests, a gorge, farms, an abbey; showers; travel gates; swords that change with the smith's work; combos, perfect parry and dodge, finishing moves; guardians with phases; hidden quests, shrines, lookouts and lost lights; playing as either lead; three camera views.

The opening: you build a character, start alone, find your partner holding the road and walk on as two. A living town with modelled people and trades. Arcs, rings and light of its own for every skill, and smoother movement.

The Climbers' Hall in the Celestial Market: a hall to enter, Ysolt's ledger, and a notice board with twelve jobs (hunts, lookouts, parcels) that send you to places on every open floor. Finished work raises how your name is written, from Fresh Ink to Gold Ink. New jobs are rows in `src/growth/jobs.ts`.

Sword and seal rooms: at the end of each dungeon a sealed door with three stones, woken in the order the seal shows; behind it a chamber and a legendary sword (Dawnward, Stillwater, Unlit Star).

Camp and bond: a cold ring of stones on each floor (a flame on the map) leads to a night camp to talk, cook and rest. Talks open with the bond; from bond 40 the partner strikes together with the burst (Two as One). Talks and meals are rows in `src/growth/camp.ts`.

Gliding and the Drift Isles: Space in the air opens a glider, columns of wind carry it up, and five floating islands north of floor 1 hold things to find. The partner flies beside you; a lost flier is carried back. Flying has its own moves: a somersault into the wing, a barrel roll (B), a dive, a landing on one knee or over the shoulder. Islands and winds are rows in `src/core/sky.ts`, so other floors can have their own.

Your own guild: a guildhouse near the village on every floor, with a yard, a fire and a mission board. Six fighters wait there, each with their own build, clothes, weapon and way of fighting; up to three join you and your partner, and a full party strikes together with the burst (All as One). The board gives hunts for rare beasts, dungeon raids and repeat guardian fights, and guardians grow tougher against a party. Fighters are rows in `src/core/recruits.ts`, guildhouses in `src/core/lodge.ts`.

Playing with friends: up to four players in one fight, each with their own partner, over the internet with one short code, or on the same Wi-Fi with two codes and no outside service (Tab, Party, Play with friends). The host's computer moves the monsters; every player judges their own parries. Friends help each other up, guardians grow with the group, and a guest keeps what they win. Code: `src/net/` and `src/combat/friends.ts`.

Anime fights: guardians are introduced by name and show their second form in a short scene; a strike right after a perfect dodge passes through the enemy; strike, strike, heavy throws a monster into the air and ends with a slam; every third guard in a row against a guardian locks the blades until one side gives way; the eyes of the fighters before a burst. Settings has a switch for all of it.

A hand for every fighter: Kael strikes in violet ink with magenta splashes, Lyra in ribbons of fire with a great blade of light that breaks the ground; the six guild members each have their own colours, shapes and sounds (`src/fx/paint.ts`, `src/audio/sfx.ts`).

Time to look: during heavy blows, skills, bursts, finishers and the fight scenes everybody slows down together (`src/core/tempo.ts`), so the rules stay the same and the strokes can be followed; never in co-op. Footsteps follow the feet and the ground: stone, earth, grass, wood, snow.

## Next

1. **Friends, second part.** Trading, friend lists and duels.
2. **Controls.** Right click to block and parry, and keys you can change.
3. **World event.** The golem on the Downs, with a clock and helpers.
4. **Day and night.** Light, people's habits and creatures follow the hour.

## New floors

The Spire has a hundred floors in bands. Every playable floor has the same six parts: a safe town, open country, a cave with a sigil, its own monsters and materials, a guardian, and the portal up. Four bands have a floor today; each of the others gets one, in this order. A floor is a large part: land first, then people and town, then monsters, cave and guardian.

| Floors | Land | Playable floor |
|---|---|---|
| 1 to 10 | Beginner kingdoms | **1, Emerald Citadel** (built) |
| 11 to 25 | Forest and wilderness | **22, Whispering Pine Lake** (built) |
| 41 to 55 | Ice and deep water | **41, Rimequay** (built): a frozen harbour over a sunken town, rime wolves, the Hoar Bear, Orrum the Crystal Giant |
| 26 to 40 | Mountains and desert | Next: red canyons, a caravan town, sandstorms |
| 56 to 70 | Ancient kingdoms | After that: white ruins, puzzles with light |
| 71 to 85 | Dark realms | **75, the Nave** (built) |
| 86 to 99 | Legendary lands | Later: golden bridges and the largest dungeons |
| 100 | The last kingdom | Last: the final guardian |

The title picture and the floor map should show these bands on the Spire itself.

## Later

- **Exploring:** climbing, swimming and the sunken quarter, mounts, snow country, caves with secret paths.
- **Adventure:** treasure maps, puzzles, caravans, attacks on villages, dungeons that change, standing with the guild.
- **Combat:** armour that breaks, elements on blades, air combos, stronger final skills, using the surroundings.
- **Company:** more companions with their own stories, choosing a party, clothes and armour to wear.
- **Atmosphere:** guardian entrances, music that follows place and danger, creatures with habits.

## Rules

- 60 frames a second on *high* before a part counts as finished.
- Old saves keep working.
- New places load when you come near, and are cleared when you leave.
