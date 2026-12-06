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
}

export const STORIES = {
  intro: {
    id: 'story-intro',
    text: 'Earth was in peril. A leviathon, some seemingly "psionic" (as if!) creature of nightmares, appeared above the planet with an ultimatum. In response, sponsored by every black ops budget you could get your hands on, you and your research team invented the most impressive technology in all human history - a time machine. After limited small-scale test runs, you were ready to scale it up. But it appeared your sponsor had second thoughts. Or got compromised. You had to make a quick decision, and so you did - you pumped up the machine far higher than it\'s ever gone. You saw some anomalous sensor readings while powering up, but it didn\'t matter. You had one shot. Now, you all find yourself stranded, with no maps to the surrounding land. How did that happen...and more importantly, where are you?',
  },
  astronomy: {
    id: 'story-astronomy',
    text: 'story-astronomy',
  },
  village1: {
    id: 'story-village-1',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    text: 'Cool, some natives. You should say hi',
  },
  village2: {
    id: 'story-village-2',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    text: 'These peoples...worship the leviathon? What a terrifying possibility.',
  },
  observatoryBuilt: {
    id: 'story-observatory-built',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    text: 'The Observatory stands. Through its lenses the sky opens up. You can see cool stuff. Cool.',
  },
  monumentFirstProgress: {
    id: 'story-monument-first-progress',
    text: 'story-monument-first-progress',
  },
  monumentFirstComplete: {
    id: 'story-monument-first-complete',
    text: 'story-monument-first-complete',
  },
} as const satisfies Record<string, StoryBeat>;

/** Text for the rebirth log entry. */
export const rebirthStoryText = (
  date: { year: number; seasonName: string; day: number },
  speciesInVillage: readonly string[],
): string =>
  `You performed a rebirth on Year ${date.year}, ${date.seasonName}, Day ${date.day}.`
  + ` Species in village: ${speciesInVillage.join(', ')}`;
