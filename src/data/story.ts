/**
 * Every story beat in one place.
 *
 * The story log (`WorldState.storyLog`) survives rebirth, so an entry with a
 * stable `id` fires once *ever*: the engine dedupes on the log. Beats that
 * are meant to repeat (the rebirth entry, the Observatory) are not in this
 * catalog by id; only their text is.
 *
 * An entry still waiting for real copy uses its own story id as its text.
 * Claude-written copy carries a `// TODO BRIAN` marker above it.
 */

export interface StoryBeat {
  /** Stable id, deduped against the surviving story log. */
  id: string;
  text: string;
  /**
   * Optional second blob of text, shown two newlines under the beat in the
   * story view. The player can dismiss it (a soft delete kept in
   * `storySettings.dismissedHints`) and restore every hint from Settings.
   */
  hint?: string;
}

export const STORIES = {
  intro: {
    id: 'story-intro',
    text: 'Earth was in peril. A leviathon, some supposedly "psionic" (as if!) creature of nightmares, appeared above the planet with an ultimatum. In response, sponsored by every black ops budget you could get your hands on, you and your research team invented the most impressive technology in all human history - a time machine. After limited small-scale test runs, you were ready to scale it up. But it appeared your sponsor had second thoughts. Or got compromised. You had to make a quick decision, and so you did - you pumped up the machine far higher than it\'s ever gone. You saw some anomalous sensor readings while powering up, but it didn\'t matter. You had one shot. Now, you all find yourself stranded, with no maps to the surrounding land. How did that happen...and more importantly, where are you?',
  },
  village1: {
    id: 'story-village-1',
    text: 'You find some poor peoples, living a simple agrarian life near your village. They have sharp ears, tall, with a proud bearing, like the elves in stories you read during your childhood. Odd. Impossible? There should\'ve been some sign of these people in the archaelogical record, or still living, or... Regardless, it seems to you like they\'re oddly productive at farming; perhaps you could trade with them for some surplus. Barter is simple enough even if you can\'t meaningfully communicate yet.',
  },
  village1Friendly: {
    // TODO BRIAN friendly - mark the capture of some DNA for cloning + visit from the elvish god champion
    id: 'story-village-1-friendly',
    text: 'story-village-1-friendly',
  },
  astronomy: {
    id: 'story-astronomy',
    text: 'Finally, you\'re getting somewhere on this poor planet. Your people know enough to build an observatory; with that and paper, you think you might be able to find when you are by comparing to the constellations you recall.',
  },
  village2: {
    id: 'story-village-2',
    text: 'These peoples...you find more of the sharp-eared "elves". But these are richer, more numerous, more developed. And they have a great monument in the center of town; none of your people are allowed access, but you can tell they hold great reverence for it. Surely it\'s a superstitution, but...maybe...no. You have work to do, you must carry on.',
  },
  observatoryBuilt: {
    id: 'story-observatory-built',
    text: 'The Observatory stands tall. As your people begin charting the stars, you put them together, and refuse to accept it. Surely, they\'re misrecording the data? These are no constellations you\'re familiar with. Sure they have yet to disobey any of your orders, but they are acting oddly. So far you have the exact control you expected, from your cloning and inborn training programs. So why...\n\nDays later, your people report a troubling development. "A great beast in the sky", they said. You take a look yourself, and it\'s still far off, but you cannot forget what you see. A leviathon. The harbringer of the end from your own time. From, you\'re slowly coming to realize, your own world. It is here, as well. Why? How? You also think back to that elvish monument. Do they...worship this being? It\'s focused to that section of the sky, now that you can compare. "Proud", hpmh. They\'re simpletons seeking shelter in a storm. There must be some way of developing more power and capability on this rock; YOU built that time machine with your drive, your vision, your knowledge. There IS a way.',
    // TODO BRIAN \n\n visit from elvish god champion
  },
  monumentFirstProgress: {
    // TODO BRIAN both
    id: 'story-monument-first-progress',
    text: 'story-monument-first-progress',
  },
  monumentFirstComplete: {
    // TODO BRIAN both
    id: 'story-monument-first-complete',
    text: 'story-monument-first-complete',
  },
  firstRebirth: {
    // TODO BRIAN lands back on the same world, likely with an elf and a few upgrades
    id: 'story-first-rebirth',
    text: 'story-first-rebirth',
  },
} as const satisfies Record<string, StoryBeat>;

/** The hint text of a catalog beat, or undefined when it has none. */
export const getStoryHint = (storyId: string): string | undefined =>
  (Object.values(STORIES) as readonly StoryBeat[]).find((b) => b.id === storyId)?.hint;

/** Text for the rebirth log entry. */
export const rebirthStoryText = (
  date: { year: number; seasonName: string; day: number },
  speciesInVillage: readonly string[],
): string =>
  `You performed a rebirth on Year ${date.year}, ${date.seasonName}, Day ${date.day}.`
  + ` Species in village: ${speciesInVillage.join(', ')}`;
