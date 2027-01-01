import type { Trait } from '../core/types';
import type { Dialogue } from '../ui/types';
import { LIGHTS, PLACES, SHARDS_NEEDED, VERSES, WARM_KARMA, type Growth } from './growth';
import { FLOORS } from '../core/data';
import { chat } from './chatter';
import { ledger } from '../story/lines';

type Choice = NonNullable<Dialogue['choices']>[number];

function leading(g: Growth): Trait | null {
  let best: Trait | null = null, v = 34;
  for (const [t, n] of Object.entries(g.state.traits) as [Trait, number][]) if (n > v) { v = n; best = t; }
  return best;
}
/** A choice whose effect is followed by one more line. */
function ask(g: Growth, who: string, label: string, act: () => void, ...lines: string[]): Choice {
  return { label, pick: () => { act(); if (lines.length) g.reply({ who, lines }); } };
}
function favour(g: Growth, who: string, flag: string, label: string, act: () => void, ...lines: string[]): Choice[] {
  if (g.flags.has(flag)) return [];
  return [ask(g, who, label, () => {
    if (g.flags.has(flag)) return;
    g.flags.add(flag); act(); g.bus.emit('helped', { who });
  }, ...lines)];
}
const bench = (g: Growth): Choice => ({ label: 'Improve a blade', pick: () => g.onForge?.() });
const bye = (label = 'Leave'): Choice => ({ label, pick: () => {} });

function brannoc(g: Growth, who: string): Dialogue {
  const { karma } = g.state;
  switch (g.stage) {
    case 'unknown':
      if (karma === 'crimson') return { who, lines: ['I heard what you did in the square.', 'Anvil is closed to you until folk stop flinching.'] };
      return {
        who, lines: ['Repairs, hinges, horseshoes. Swords you can buy from someone else.', 'Mind the soot. There is a lot of it for a cold hearth.'],
        choices: [
          { label: 'Your forge is cold. Why?', pick: () => {
            g.discover();
            g.reply({ who, lines: [
              'Eleven years cold. You are the first to ask instead of complain.',
              'I made four hundred blades and never signed one. A signature says: I would stand behind this.',
              'My apprentice Hollis stood behind one. It broke. I kept the hammer and let the fire go.',
              `Coal will not wake it now. ${SHARDS_NEEDED} Ember Shards might. The Shardlings on the walkway carry them.`,
            ] });
          } },
          bye('Just looking.'),
        ],
      };
    case 'gathering': {
      const n = g.count('ember');
      if (n < SHARDS_NEEDED) return { who, lines: [n ? `${n} so far. I can feel them from here.` : 'The Shardlings, on the walkway north. Break them cleanly.', 'I swept the hearth. Do not tell anyone.'] };
      return {
        who, lines: ['You are carrying heat. Three of them, or I am no smith.'],
        choices: [
          { label: 'Hand over three shards', pick: () => {
            if (!g.handShards()) return;
            g.reply({ who, lines: g.trialPassed ? ['There. Listen to it breathe.', 'And you have already shown me who will carry the blade. Speak to me again when you are ready.'] : [
              'There. Listen to it breathe.',
              'Now I need to know whose hand this is for. Hollis trusted steel over sense.',
              'Beat the Ignis Warlord without leaning on a potion. Or let the town tell me you are kind. Either will do.',
            ] });
          } },
          bye('Not yet.'),
        ],
      };
    }
    case 'trial':
      if (!g.trialPassed) {
        const beaten = g.state.cleared.includes(1);
        return { who, lines: beaten
          ? ['The Warlord is down, and you drank your way through it. No shame. No proof, either.', 'Do some good around here. When people speak warmly of you, I will hear it.']
          : ['Fire is ready. I am waiting on you.', 'Beat the Warlord dry, or be the sort of person this town smiles at. But he must fall.'],
        choices: [bench(g), bye()] };
      }
      return {
        who, lines: [
          g.cleanWin ? 'Not one potion. I watched the light from the wall.' : 'Pell will not stop talking about you. Isolde either, and she dislikes everyone.',
          'It is finished. One thing is missing, and my hand is shaking.',
        ],
        choices: [
          { label: 'Sign it.', pick: () => {
            if (!g.forge()) return;
            g.reply({ who, lines: [
              'H, O, L, L... there. His name, not mine. He would have laughed at the lettering.',
              'It is called Hollis. Bring it back if it chips. Bring yourself back either way.',
            ] });
          } },
          bench(g), bye('Take your time.'),
        ],
      };
    case 'done':
      return { who, lines: [
        g.state.equipped === 'unsigned' ? 'He sits well at your side.' : 'Hollis not with you today? Steel gets lonely.',
        'Fire has been lit every morning since. I took on an apprentice. She signs everything, even the spoons.',
      ], choices: [bench(g), bye()] };
  }
}

function maren(g: Growth, who: string): Dialogue {
  const { karma, cleared } = g.state;
  if (karma === 'crimson') return { who, lines: ['Hands where I can see them, please.', 'Potions are by the gate. Take them and go.'] };
  const lines = cleared.includes(1)
    ? ['The Warlord is gone and my prices are the same. That is called integrity.', 'Potions are topped up whenever you walk back into town.']
    : ['Three potions a trip, on the house. Dead customers never come back.', 'He swings slow until he is hurt. Then he throws the axe away. That is the bad part.'];
  if (g.stage === 'unknown') lines.push('If you are cold, do not bother with the smith. Nobody has seen smoke there in years.');
  return { who, lines, choices: [
    ...favour(g, who, 'maren-crates', 'Help carry the crates', () => {}, 'Careful, that one ticks.', 'Thank you. Most heroes suddenly have bad backs.'),
    bye(),
  ] };
}

function pell(g: Growth, who: string): Dialogue {
  const top = leading(g);
  if (g.state.karma === 'crimson') return { who, lines: ['Oh. It is you. I was just leaving.'] };
  const remark = top === 'reckless' ? 'You fight like someone falling downstairs on purpose.'
    : top === 'lonewolf' ? 'You know she is right behind you, yes? You could ask her for help.'
    : top === 'tactician' ? 'I counted. You never use the same cut twice running.'
    : top === 'altruist' ? 'You make room for people. I noticed that.'
    : top === 'vanguard' ? 'Always at the front. Does your shield arm ache? You have no shield. Hm.'
    : 'New face! Isolde says you will last a day. I said two.';
  return { who, lines: [remark], choices: [
    ...favour(g, who, 'pell-bell', 'Look for his lost bell', () => g.give('bell'), 'Under the cart! I looked there twice.', 'Keep it. Truly. It rings flat and I have been too polite to say so.'),
    bye(),
  ] };
}

function isolde(g: Growth, who: string): Dialogue {
  const { karma, karmaValue } = g.state;
  if (karma !== 'green') return { who, lines: ['People here remember things. Good ones too, if you give them some.'], choices: amends(g, who) };
  return { who, lines: [karmaValue >= WARM_KARMA ? 'Fine. I was wrong about you. Do not make a face.' : 'Pell likes everyone. I am the other half of the conversation.'], choices: [
    ...favour(g, who, 'isolde-letter', 'Offer to deliver her letter', () => {}, 'It goes to the gate. Forty steps. I have been putting it off for a month.', 'Thank you. That was a kindness, and I do not say so often.'),
    bye(),
  ] };
}
/** Always available below green, so a bad day is never permanent. */
function amends(g: Growth, who: string): Choice[] {
  return [ask(g, who, 'Make amends: sweep the square', () => g.bus.emit('helped', { who }), 'You missed a corner. But they saw you try.'), bye()];
}

function guard(g: Growth, who: string): Dialogue {
  if (g.state.karma !== 'green') return { who, lines: ['There have been complaints. Several, and in detail.', 'The square needs sweeping, if you want folk to look at you again.'], choices: amends(g, who) };
  return { who, lines: g.state.cleared.includes(1)
    ? ['Quiet out there since you went through. I have started whittling.', 'The stair is open. Do not look down on the way up.']
    : ['Past this arch the town cannot protect you.', 'Red ground means move. Draw a circle if you would rather stand your ground.'] };
}

function tobin(g: Growth, who: string): Dialogue {
  if (g.state.karma === 'crimson') return { who, lines: ['The ducks heard about you. Even the ducks.'], choices: amends(g, who) };
  return { who, lines: g.state.cleared.includes(22)
    ? ['Vael sank, and the lake went clear to the bottom. There are bells down there. Whole streets.', 'I may take up fishing for real, now.']
    : ['The lake glows when it is hungry. Lovely, is it not?', 'When Vael sends rings across the landing, step over each one as it dies. Do not run from them.'], choices: [
    ...(g.count('scale') >= 2 ? favour(g, who, 'tobin-scales', 'Give him two Lake Scales', () => { g.take('scale', 2); }, 'For the lures! You are a friend to all fishermen and no fish.') : []),
    bye(),
  ] };
}

function wynn(g: Growth, who: string): Dialogue {
  const bond = g.state.bond;
  return { who, lines: [
    bond >= 40 ? 'You two move like one person who keeps arguing. It suits you.' : 'Your friend watches your back more than the path. You could return it.',
    g.state.cleared.includes(22) ? 'The pines stopped whispering last night. I think they were only ever warning us.' : 'If the pines go quiet, walk faster.',
  ], choices: [
    ...favour(g, who, 'wynn-lantern', 'Relight the path lanterns', () => {}, 'There. Now the next one through will see the edge.'),
    ...(g.state.karma === 'green' ? [bye()] : amends(g, who)),
  ] };
}

function watcher(g: Growth, who: string): Dialogue {
  if (g.state.cleared.includes(75)) return { who, lines: ['The blue fire went gold for one breath. I saw it.', 'I have no post now. What do people do in the mornings?'] };
  const top = leading(g);
  return { who, lines: [
    'Once you are in, the Nave shuts. Potions go thin in there, as if the air drinks first.',
    'The Sentinel remembers. Use one trick too often and it will be waiting at the end of it.',
    top === 'reckless' ? 'You have the look of someone who does one thing very hard. Learn a second thing.' : 'Vary your hand. Let it learn the wrong person.',
  ], choices: [
    ...favour(g, who, 'watcher-vigil', 'Share the watch for a while', () => {}, 'An hour is a long time to give someone. I will remember it.'),
    ...(g.state.karma === 'green' ? [bye()] : amends(g, who)),
  ] };
}

// ---------- people of the wilds ----------
/** Finishes a quest once: flag, reward, one more line. */
function finish(g: Growth, who: string, flag: string, label: string, act: () => void, ...lines: string[]): Choice[] {
  if (g.flags.has(flag)) return [];
  return [ask(g, who, label, () => { if (g.flags.has(flag)) return; g.flags.add(flag); act(); g.refreshQuests(); g.bus.emit('quest', { id: flag, done: true }); }, ...lines)];
}
function begin(g: Growth, who: string, flag: string, title: string, label: string, ...lines: string[]): Choice[] {
  if (g.flags.has(flag)) return [];
  return [ask(g, who, label, () => { g.flags.add(flag); g.refreshQuests(); g.bus.emit('quest', { id: flag, done: false }); g.bus.emit('toast', { text: `Quest: ${title}`, tone: 'gold' }); }, ...lines)];
}
function odalys(g: Growth, who: string): Dialogue {
  const f = FLOORS[g.floor], n = g.placesFound(), here = g.placesFound(g.floor);
  if (g.flags.has('map-done')) return { who, lines: ['I hung the map in the market. People stand in front of it and point.', 'I have started another. It turns out the sky has an underneath.'] };
  if (!g.flags.has('map-asked')) return { who, lines: [`Everyone draws the road. Nobody draws ${f.wildsName}, because nobody goes.`, 'I am a mapmaker with sore feet. It is not a good combination.'], choices: [
    ...begin(g, who, 'map-asked', 'The Unfinished Map', 'I will walk it for you.', 'Truly? Four places on each floor are worth marking. You will know them when you stop talking.', `Start here. Follow the path west to ${f.village.name}, and look at everything it goes around.`), bye('Another time.')] };
  if (n >= PLACES) return { who, lines: ['All sixteen. You even drew the wind on this one.', 'I had something made for whoever finished it. I did not think it would be needed so soon.'], choices: finish(g, who, 'map-done', 'Give Odalys your notes', () => { g.addWeapon('waymark'); g.gainXp(500); }, 'It is called Waymark. Every path you walked is on the blade. Do not get lost, or do. You are good at it.') };
  return { who, lines: [here >= 4 ? `You have seen everything here. I am jealous, and drawing as fast as I can.` : `${here} of 4 here, ${n} of ${PLACES} in all.`, here >= 4 ? 'The other floors have edges too.' : 'Try the places the path avoids. Paths are made by people who already knew where they were going.'] };
}
function nim(g: Growth, who: string): Dialogue {
  const n = g.lightsFound();
  if (g.flags.has('lights-done')) return { who, lines: ['They like you better than me. It is all right. They come home for supper.', 'The bossy one is called Pip.'] };
  if (!g.flags.has('lights-asked')) return { who, lines: ['Shh. You will scare them. Well, there are none left to scare.', 'I had nine small lights. I opened the jar so they could see the view, and they saw all of it at once.'], choices: [
    ...begin(g, who, 'lights-asked', 'Nine Small Lights', 'Where would they go?', 'Three in the meadows, three by the lake, three in the dark. Not on the ice, they hate cold feet. Corners, edges, and one that likes dark places where nobody goes.', 'You cannot see them on a map. They giggle, but only if you stand still.'), bye()] };
  if (n >= LIGHTS) return { who, lines: ['I can hear them in your pocket! Let me count. One, two, Pip, four...', 'They are arguing. They want to stay with you AND with me.'], choices: finish(g, who, 'lights-done', 'Open your hands', () => { g.addWeapon('nightlamp'); g.addKarma(10); g.gainXp(600); }, 'Look, they went into the sword! They say it is like a house with one very long room.', 'You have to visit. That is the rule.') };
  return { who, lines: [n ? `${n}? I knew it. That one was always late.` : 'Did you look in the corners? They love corners.', 'One always hides underground, in the room nobody notices.'] };
}
/** Three pages, one from each secret room. */
function verses(g: Growth, who: string, ...end: string[]): Choice[] {
  if (g.count('songleaf') < VERSES) return [];
  return finish(g, who, 'song-done', 'Show the three pages', () => { g.take('songleaf', VERSES); g.gainXp(900); g.addKarma(15); }, ...end);
}
function corin(g: Growth, who: string): Dialogue {
  if (g.flags.has('song-done')) return { who, lines: ['I sing it to the flock now. They are a terrible audience.', 'She would have liked you. She liked people who look in corners.'] };
  return { who, lines: g.count('songleaf') ? ['What is that you are humming? My mother hummed that. She only ever knew it in pieces.', `If you find it all, bring it here. ${g.count('songleaf')} page${g.count('songleaf') > 1 ? 's' : ''} is already more than I had.`]
    : ['Mind the hill to the west. The old stag keeps it, and he does not share.', 'When the grass lies down all at once, that is only wind. When it lies down in a line, stand aside.'], choices: [
    ...verses(g, who, 'So that is how it ends. She always stopped before the last line, and said she had forgotten it.', 'She had not forgotten. She just did not want to be the one to finish it. Thank you.'), bye()] };
}
function berrin(g: Growth, who: string): Dialogue {
  return { who, lines: ['Hollowbrook bread. The crust can stop a sword, but please do not test it again.', g.flags.has('berrin-honey') ? 'The honey loaf sold out before the oven cooled. I hid you a slice.' : 'I would give a week of flour for a little Down Honey. The old miller knew where the hives were.'], choices: [
    ...(g.count('honey') ? favour(g, who, 'berrin-honey', 'Give him the honeycomb', () => { g.take('honey', 1); g.gainXp(80); }, 'From the mill? He always did hide his lunch. He would laugh to see it end up in a loaf.') : []), bye()] };
}
function harrow(g: Growth, who: string): Dialogue {
  const f = FLOORS[1];
  return { who, lines: g.state.cleared.includes(1) ? ['The hill is quiet. I can hear the bees again.', 'You left the sigil in the gate. Good. Let it stay open a while.']
    : g.gateOpen(1) ? ['That is the sigil. I had a hand on it once, forty years ago, and then my courage went home without me.', 'The great gate past the bridge will know you now.']
    : [`Under that hill is ${f.cave.name}. The Warlord\'s gate was locked from down there, long before my time.`, 'The sigil is in the last room. Something old sits in front of it.', 'And look behind things. Whoever built it liked a quiet corner.'] };
}
function fenn(g: Growth, who: string): Dialogue {
  return { who, lines: ['Smoked eel, dried eel, eel on a stick. We are a village of one idea.', g.state.cleared.includes(22) ? 'The nets came up full of bells this morning. Little ones. We hung them on the porches.' : 'Do not touch the silk out past the shrine. The Lantern Moth is particular about it.'], choices: [
    ...favour(g, who, 'fenn-nets', 'Help mend the nets', () => {}, 'Over, under, and pull. No, under. ...That is a new knot. I am keeping it.'), bye()] };
}
function ode(g: Growth, who: string): Dialogue {
  return { who, lines: g.gateOpen(22) ? ['You have the lake\'s sigil, dripping all over my floor. Good.', 'Go to the landing. The gate will not hold you now. Vael will try to.']
    : ['The Sunken Stair goes down behind me. It was a chapel, when the lake was lower.', 'The sigil for the lake gate is at the bottom. I wind the lamps every night in case somebody goes to get it.'] };
}
function vey(g: Growth, who: string): Dialogue {
  return { who, lines: g.gateOpen(75) ? ['You came back up. I had already lit a candle for you. I will let it burn anyway.', 'The Nave is open. It has been waiting a long time to be finished with.']
    : ['The bells below have not rung since the Sentinel took its post. Their keeper stayed with them.', 'The last sigil is there. If you find the singer\'s cell, close the door gently. She was my friend.'], choices: [
    ...favour(g, who, 'vey-candle', 'Light a candle with her', () => {}, 'For whom? No, do not say. It works better that way.'), bye()] };
}
function tolly(g: Growth, who: string): Dialogue {
  return { who, lines: ['Candles, wicks, more candles. Business is good when the sun does not come.', g.count('wick') >= 3 && !g.flags.has('tolly-wicks') ? 'Are those blue wicks? They burn for a year. I could light the whole street.' : 'Every window in Candlewick has a light in it. That is the only law we have.'], choices: [
    ...(g.count('wick') >= 3 ? favour(g, who, 'tolly-wicks', 'Give him three Blue Wicks', () => { g.take('wick', 3); g.gainXp(200); }, 'Look at that. You can see the end of the street. There is an end of the street!') : []), bye()] };
}

/** A glassmaker on the way up. He sends you to the ruined abbey and asks what became of his lamp. */
function climber(g: Growth, who: string): Dialogue {
  const seen = LAMP.some((id) => g.hasFound(id));
  if (g.flags.has('lamp-done')) return { who, lines: ['I can see it from here at night. One small light, exactly where I left it.', g.state.cleared.includes(1) ? 'The stair is open, then. Go on ahead. I climb slowly, and I like it that way.' : 'I will climb again when the glass has cooled. It never quite does.'] };
  if (!g.flags.has('lamp-asked')) return { who, lines: ['Another climber. Sit, if you like. The next stair is always further than it looks.', 'This? I call it the Gather. It is only glass that has not decided what to be yet.'], choices: [
    ...begin(g, who, 'lamp-asked', 'The Lamp in the Abbey', 'What are you doing down here?', 'Looking for the nerve to go back. There is an abbey beyond the crossroads, with ivy where the roof was.', 'I hung a lamp there when I was young, and promised to keep it lit. Would you go and see whether it still burns?'), bye('Good climbing.')] };
  if (!seen) return { who, lines: ['Take the path into the birches and keep to the side that goes up. You will see the arches before you see the door.', 'If it has gone out, tell me gently.'] };
  return { who, lines: ['You have been there. There is candle smoke on your coat.', 'Well? Say it quickly.'], choices: finish(g, who, 'lamp-done', 'Somebody has been keeping it lit.', () => { g.gainXp(260); g.addKarma(10); }, 'Somebody. All these years, and I never sent word, and somebody carried on.', 'Then I had better make them a second lamp. Thank you. That is worth more than it weighs.') };
}
/** The chest stands under the lamp itself; seeing the abbey from the lookout is not enough. */
const LAMP = ['f1-abbey'];

/** Keeper of the climbers' ledger. The first talk of a new climb is story/lines.ts. */
function ilse(g: Growth, who: string): Dialogue {
  if (g.flags.has('opening') && !g.flags.has('ledger')) return ledger(g);
  if (!g.joined) return { who, lines: [`Straight through the arch. ${g.partnerName} should be on the road, if the noise is anything to go by.`] };
  const n = g.state.cleared.length;
  return { who, lines: n >= 3 ? ['I have run out of page. Nobody has ever made me run out of page.', 'I shall have to start a second book, and I shall blame you in the foreword.']
    : n ? [`${n === 1 ? 'One guardian' : 'Two guardians'} beside your names. I used the good ink.`, 'Keep both lines filled. That is the part most people get wrong.']
    : [`${g.state.names[g.state.lead]} and ${g.partnerName}. Two lines, both dry. It looks well.`, 'Come back when there is something to write next to them.'] };
}

/** At the counter of the Climbers' Hall: hands out the board and pays for finished work. */
function ysolt(g: Growth, who: string): Dialogue {
  const J = g.jobs, due = J.finished, up = J.nextRank, me = g.state.names[g.state.lead], first = !g.flags.has('hall-met'); g.flags.add('hall-met');
  const lines = due.length ? [due.length > 1 ? 'All of that? Put it on the counter. Gently, some of it is still warm.' : `${due[0].title}. Done and home again. Put it on the counter.`]
    : first ? [`${me}, is it? Ilse sends the names over at noon. Yours is still wet.`, 'The board is behind me. Take what you can carry, bring back word, and I pay. Three at a time, no more.']
    : g.state.jobs.active.length ? ['Still out there, is it? Good work takes the time it takes.', up ? `${up.left} more and I write you in ${up.name}.` : 'Gold Ink. There is no pot after that one.']
    : ['Quiet morning. The board is full, which means everyone else is asleep.', up ? `Your name stands in ${J.rank}. ${up.left} more and I write you in ${up.name}.` : 'Your name stands in Gold Ink. I let it dry for a whole day.'];
  return { who, lines, choices: [
    ...(due.length ? [{ label: due.length > 1 ? `Hand in all ${due.length}` : 'Hand it in', pick: () => { for (const j of due) J.claim(j.id); g.reply({ who, lines: [`Paid, stamped and written down. ${J.rank}, ${me}.`] }); } }] : []),
    { label: 'Read the board', pick: () => g.onBoard?.() }, bye()] };
}

const NPCS: Record<string, (g: Growth, who: string) => Dialogue> = {
  Ilse: ilse, Ysolt: ysolt, Brannoc: brannoc, Maren: maren, Pell: pell, Isolde: isolde, 'Gate Guard': guard, Tobin: tobin, Wynn: wynn, 'Last Watcher': watcher,
  'The Climber': climber, Odalys: odalys, Nim: nim, Corin: corin, Berrin: berrin, 'Old Harrow': harrow, Fenn: fenn, 'Ferrywarden Ode': ode, 'Sister Vey': vey, Tolly: tolly,
};
export function talk(g: Growth, name: string): Dialogue {
  const f = Object.hasOwn(NPCS, name) ? NPCS[name] : null;
  return f ? f(g, name) : chat(g, name) ?? { who: name, lines: ['...'] };
}
