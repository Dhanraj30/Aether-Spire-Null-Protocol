import type { Growth } from './growth';
import type { Dialogue } from '../ui/types';

/** The people one passes: a few things to say each, told in turn. The first set that fits the moment is used. */
interface Say { when?: (g: Growth) => boolean; lines: string[][] }
const won = (g: Growth) => g.state.cleared.includes(1), two = (g: Growth) => g.joined, alone = (g: Growth) => !g.joined;
const TALK: Record<string, Say[]> = {
  Marta: [{ when: alone, lines: [['One for supper? I will lay two plates. It is never one for long.'], ['The road takes the loud ones and gives back the ones who listen. Listen, then.']] },
    { lines: [['Two plates! What did I say.', 'Rooms upstairs, soup downstairs. Boots stay at the door.'], ['A climber paid me with a song once. I still have it. It does not go stale.'], ['If you meet a baker in Hollowbrook, tell him his crust is a public danger. He will be pleased.']] }],
  Hesper: [{ lines: [['Violets for courage, clover for luck, and this one is a weed I happen to like.'], ['They grow out of the wall by themselves. The Spire likes flowers. I do not know what else it likes.'], ['Someone buys one white rose every morning and leaves it at the arch. I have stopped asking.']] }],
  Pia: [{ when: (g) => g.forgeLit, lines: [['He is whistling! He has not whistled since I started here. What did you bring him?'], ['I do the hinges, he does the swords. One day we swap, and then you will see a hinge.']] },
    { lines: [['Brannoc? Best smith on the whole Spire. He has just stopped. The hearth has been cold since spring.'], ['I practise on horseshoes. Nobody up here has a horse, so nobody complains.']] }],
  Dorn: [{ when: won, lines: [['You put the Warlord on his knees. I felt it in the table.', 'I had a speech ready about giving up. I shall have to write another.']] },
    { lines: [['Eleven years of climbing. Highest I got was here. The chairs are good.'], ['A red patch on the ground is a promise. Do not stand in it to see whether it is kept.'], ['When a big one winds up, look at its feet. The arms lie.']] }],
  Sable: [{ when: two, lines: [['So the shield and the sword found each other. Good. Take turns: one opens, the other answers.'], ['Draw your ring the moment it swings. Not before. Before is only a pretty circle.'], ['Three different cuts in a row, and they stop being able to guess. It works on people as well.']] },
    { lines: [['Going out by yourself? Then keep moving and do not let two of them stand on either side of you.'], ['Draw your ring the moment it swings. Not before. Before is only a pretty circle.']] }],
  Garrick: [{ when: (g) => g.jobs.total >= 8, lines: [['Your name comes up before mine now. I looked. I looked twice.'], ['Take the hard ones and leave me the baskets. My back has earned a basket.']] },
    { lines: [['Take three jobs and no more. Hands are honest. Heads promise things.'], ['The board does not care who you are. That is what I like about the board.'], ['I once spent a week clearing a road. The next week it needed clearing. That is called a trade.']] }],
  Fenna: [{ lines: [['Shardlings are slowest just after they swing. So am I, before breakfast.'], ['I go out by the farm gate. Fewer teeth, better pears.'], ['Read the notice to the end. The last line is always the one that bites.']] }],
  Bram: [{ when: won, lines: [['The Warlord, then. I had his name in my book for thirty years and never got to cross it out.', 'Would you? Here. Press hard.']] },
    { lines: [['Every guardian was somebody\'s idea of a good door.'], ['I am writing down how everyone fell. It is a longer book than how everyone won, and more useful.']] }],
  Joss: [{ lines: [['First week! I have carried four letters and dropped only one.'], ['Is it true you signed the ledger yourself? They told me I have to wait for the good ink.'], ['I know every notice by heart. The one about the loaf makes me hungry.']] }],
  Linnet: [{ lines: [['One moment. If I look up I lose the line.']] }],
  Aldous: [{ lines: [['I read the stones. They are mostly about cheese. The builders were very serious about cheese.'], ['This square was laid before the tower had a second floor. So who was it for?'], ['There were a hundred floors in my grandmother\'s song. In mine there are more. It grows, I think.']] }],
  Vesna: [{ lines: [['Letters for the smith, letters for the inn, and one with no name on it. That one I carry every day.'], ['I walk the square forty times before noon. Ask me where anything is.'], ['Mind the children. They do not look where they are going, and neither do climbers.']] }],
  Wick: [{ lines: [['I am a guardian! You have to go round!'], ['Toma says you cannot run in armour. Can you? Run, then!'], ['When I am big I will climb to the top and shout down what is there.']] }],
  Toma: [{ lines: [['Wick is it. Do not tell him where I went.'], ['Is your sword heavy? Can I hold it? Can I hold it when I am seven?'], ['There is a crow on the farm who has a pocket. A real one!']] }],
  Greta: [{ lines: [['Sit down before you fall down. That is the only rule we have in Hollowbrook.'], ['My boy looks after the sheep and the sheep look after the hill. Nobody looks after the hill\'s other side.'], ['You two walk in step already. My husband and I needed nine years.']] }],
  Finn: [{ lines: [['I counted all the bunting. There is one flag missing and I know who has it.'], ['Nim lost her lights and cried. Do not say I said so.'], ['I went to the cave once. As far as the dark. Then I came back very fast.']] }],
  Orrin: [{ lines: [['Rain before evening. My knee says so, and it is a better farmer than I am.'], ['Walk between the rows, please, not through them. The wheat remembers.'], ['We send bread up to the town and they send swords down the road. I know which of us has the better deal.']] }],
  Tamsin: [{ lines: [['Hold this. No, higher. Thank you. You would make a fine fence.'], ['When the wind drops you can hear the edge. It sounds like someone pouring out a very long drink.'], ['Follow the brook if you are lost. It goes over the side, so stop before it does.']] }],
  Nettle: [{ lines: [['Under, over, and pull. A basket is only a path that comes back.'], ['Left is the abbey, right is the lookout, and behind you is wherever you were being chased from.'], ['I wove the cross you are standing by. It leans a little more every spring. So do I.']] }],
  Hanne: [{ lines: [['Do not whistle after dark. The lake learns tunes.'], ['Wash day. Everything dries by the fire here, and everything smells of it. You get fond of it.'], ['My sister went over the water to Ode\'s side. We hang a lantern each. That is how we say good night.']] }],
  Rill: [{ lines: [['I skipped a stone nine times and the lake skipped it back!'], ['Tobin says there are bells down there. I heard one. I did.']] }],
  Oskar: [{ lines: [['Tents, ropes, pegs. Lose a peg and you will know it at three in the morning.'], ['The pines lean away from the landing. Trees do not lean for nothing.']] }],
  Bea: [{ lines: [['Soup? It is the same soup. It has been the same soup for a year, and it gets better.'], ['I came up to see the top. Then someone here needed supper. You know how it goes.']] }],
  Ansel: [{ lines: [['I light the lamps on this side and Tolly on that side. We have never met in the middle.'], ['The blue ones are not mine. Walk past those quickly.']] }],
};
/** Which thing each person said last; not worth saving. */
const turn = new Map<string, number>();
export function chat(g: Growth, who: string): Dialogue | null {
  const all = Object.hasOwn(TALK, who) ? TALK[who] : null; if (!all) return null;
  const set = all.find((s) => !s.when || s.when(g)) ?? all[all.length - 1], n = turn.get(who) ?? 0; turn.set(who, n + 1);
  return { who, lines: set.lines[n % set.lines.length] };
}
export const CHATTY = Object.keys(TALK);
