/**
 * Every story beat in one place.
 *
 * The story log (`WorldState.storyLog`) survives rebirth, so an entry with a
 * stable `id` fires once *ever*: the engine dedupes on the log. The rebirth
 * entry is meant to repeat, so it is not in this catalog by id; only its text
 * is (`rebirthStoryText`).
 *
 * An entry still waiting for real copy uses its own story id as its text, with a
 * `// TODO BRIAN` comment after it.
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
    text: 'Earth was in peril. A leviathon, some supposedly "psionic" (as if!) creature of nightmares, appeared above the planet with an ultimatum. In response, sponsored by every black ops budget you could get your hands on, you and your research team invented the most impressive technology in all human history - a time machine. After limited small-scale test runs, you were ready to scale it up. But it appeared your sponsor had second thoughts. Or got compromised. You had to make a quick decision, and so you did - you pumped up the machine far higher than it\'s ever gone. You saw some anomalous sensor readings while powering up, but it didn\'t matter. You had one shot. Now, you find yourself stranded, with no maps to the surrounding land. How did that happen...and more importantly, where are you?',
  },
  village1: {
    id: 'story-village-1',
    text: '(Riverrun) You find some poor peoples, living a simple agrarian life near your village. They have sharp ears, tall, with a proud bearing, like the elves in stories you read during your childhood. Odd. Impossible? There should\'ve been some sign of these people in the archaeological record, or still living, or... Regardless, it seems to you like they\'re oddly productive at farming; perhaps you could trade with them for some surplus. Barter is simple enough even if you can\'t meaningfully communicate yet.',
    hint: 'HINT: initially, villages can be befriended by producing cultural influence via plays (or later cultural products). The first cultural influence landmark is not steep; the cost is worth the benefit.',
  },
  village1Friendly: {
    id: 'story-village-1-friendly',
    text: '(Riverrun) Your people, as simple as their plays are, have impressed these elves; you feel...empowered, somehow. Ignoring that, you start trading with them. You also take the opportunity, in the chaos of these initial celebrations, to collect some elvish DNA samples. You expect you might be able to clone them, later, if you can adapt enough of it to your existing vats.\n\n"Nice prize you\'ve got there, son". An old man remarks to you. You send him a quick, suspicious look. You meant to grab the hair, and dust - gold mines of DNA - in private. "No harm meant, good sir. We are looking forward to seeing your gifts in our world." You stand confused - we? Who is we? Who\'s watching? Uneasy, you look away for just a second, and the old man is gone.\n\nTroubling.',
  },
  village1FriendlySecondLife: {
    id: 'story-village-1-friendly-second-life',
    text: '(Riverrun) A little more prepared for a confusing encounter, you collect more DNA from the same village of elves your people impressed early in the prior timeline. But - no old man, no young woman, no one out of place that suspects a thing.\n\nSomehow...also frustrating. Your job, your essence, your pride is being able to discover new information. Make sense of the confusing. Tame the wild. But here, with these people, you have no means of gaining knowledge. Frustrating.',
  },
  astronomy: {
    id: 'story-astronomy',
    text: 'Finally, you\'re getting somewhere on this poor planet. Your people know enough to build an observatory; with that and paper, you think you might be able to find _when_ you are, by comparing to the constellations you recall.',
  },
  village2: {
    id: 'story-village-2',
    text: '(Hephaestia) These peoples...you find more of the sharp-eared "elves". But these are richer, more numerous, more developed. And they have a decent temple in the center of their town; none of your people are allowed access, but you can tell they hold great reverence for it. Surely it\'s a superstition, but...maybe...no. You have work to do, you must carry on.',
    hint: 'HINT: the cultural influence to make Hephaestia friendly is designed to be impractical to generate in your first loop. You do you, but I expect you\'ll be bored if you sit around that long as the content is designed to time travel sooner than that.',
  },
  observatoryBuilt: {
    id: 'story-observatory-built',
    text: 'The Observatory stands tall. As your people begin charting the stars, you put them together, and refuse to accept it. Surely, they\'re misrecording the data? These are no constellations you\'re familiar with. Sure they have yet to disobey any of your orders, but they are acting oddly. So far you have the exact control you expected, from your cloning and inborn training programs. So why...\n\nDays later, your people report a troubling development. "A great beast in the sky", they say. You take a look yourself, and it\'s still far off, but you cannot forget what you see. A leviathon. The harbinger of the end from your own time. From, you\'re slowly coming to realize, your own world. It is here, as well. Why? How? You also think back to that elvish monument. Do they...worship this being? It\'s focused to that section of the sky, now that you can compare. "Proud", hpmh. You suddenly realize - they\'re simpletons seeking shelter in a storm. There must be some way of developing more power and capability on this rock; YOU built that time machine with your drive, your vision, your knowledge. There IS a way.\n\nAfter firming your resolve, you begin to head back to your lab; but there\'s a young woman inside the building with you, hand on the foundation of the telescope. "Marvelous machine; how did you ever come up with such a...\'unique\' concept? Melting sand to focus rays of light into a tight spot." You react quickly, this time; ever since the visit from the old man you\'ve always walked around with a primitive weapon. You grab your spear, and turn back to her - but she, too, is already gone. How did she get in? You are reminded of the old man, making some vague comment and disappearing. Are they connected?\n\nFrustrating. This is the second time you\'ve been surprised here, and you have no recourse you can think of.',
  },
  monumentFirstProgress: {
    id: 'story-monument-first-progress',
    text: 'You have organized your people to begin construction on a great work; you believe it will inspire them to greater works. This will take some time and significant effort, but you hope the effect is worth it.',
  },
  monumentFirstComplete: {
    id: 'story-monument-first-complete',
    text: 'The structure is complete. You don\'t often come out of your lab, _your_ domain, to be amongst your people as they do their work, but today calls for it. You begin the inspection - windows functional; motifs appropriate; forges ventilated; all appears to be in order.\n\nThere\'s one final alignment to perform, as the star shining on this world aligns - focusing the glass apex onto a dais of your most beautiful pottery, loosely encased in bars worked of bronze and iron. The light strikes, and...\n\nYou feel a rush. You...have never felt anything like this before. Never with your old lovers. Never from a eureka moment. Your people look upon you, stars in their eyes, as you throw out your arms and scream - this energy is...amazing. You feel you could do anything. You feel...you need to work with this energy in your lab. Minutes have passed, and you\'re coming down from the high, but it must mean something. This, you know to the deepest core of your being. You must work with this. You also consider - you\'ve seen no sign of the old man, the young woman, but you feel they must be watching anyway. You don\'t trust them. But your time machine is charged by now; perhaps, just perhaps, you could sneak right under their eyes if you begin again with this new energy.',
  },
  firstRebirth: {
    id: 'story-first-rebirth',
    text: 'You have done it. Every dictator, every president, every capitalist in your old world would be envious of you now. You\'ve exercised this great power, from the faith your people put in you. You don\'t know how you know, but you know your people will work more smoothly for your works, now.\n\nAnd your other projects have worked out excellently. Whatever these elves are, however they are, you\'ve successfully used their DNA; your people are not just human anymore. These elves seem strong and skilled; you should prioritize key jobs going to them instead of your own.',
    hint: 'HINT: befriending each village gains you more faith power. The cost to befriend Hephaestia is more easily reachable after you re-build the Temple of the Grand Forge, with a prior-loop World Influence (WI(1)) in the tank.',
  },
  village2Friendly: {
    id: 'story-village-2-friendly',
    text: '(Hephaestia) Productive traders, these people are - it seems like the coffee they source could be an amusing commodity for your people. You consider tasking several of your merchants to obtain a steady supply of it. If only they had tea...',
  },
  village3: {
    id: 'story-village-3',
    text: '(Ásgarth) These elves seem immediately aware of your status as a being of some instinctive power, endowed from your people\'s trust. It seems it will take more effort to earn their trust. You expect it\'s worth it - they seem yet more organized, disciplined, intelligent...and you see odd flashes of light in the distance. They have great capabilities they\'re clearly not sharing with strangers.',
  },
  village3Friendly: {
    id: 'story-village-3-friendly',
    text: '(Ásgarth) Finally. With a second monument in place - a grand nexus of science after your own heart - your people\'s works are all the more appealing. They agree to interchange ideas, and share a few "parlor tricks".\n\nAnd oh, what parlor tricks - there\'s latent energy, call it aether, infusing the air. Aristotle\'s revenge - the heavenly bodies are entirely real here. (You quietly muse to yourself - you, Dr Aether - surely, nominative determinism only goes so far. You shake your head; you have real work to do.)\n\nYou can barely use any trick to observe or measure it, but your own elves seem to have some natural skill in manipulating it, when guided and pressed to do so. Your mind whirls with ideas - perhaps if you go back in time yet again, you could work this aether in from the very start of your society.',
  },
  electricity: {
    id: 'story-electricity',
    text: 'Your people are continuing to develop well, reaching new heights in productivity. Your newly professionalized explorers can find rarer resources, such as zinc, to make a simple voltaic pile. With that you figure it\'s time to develop the most generalized technology for energy transmission - electric wires, centralized power stations, all the good things powering modernity. Laying wire should be slow with the size of your civilization as it is, but plausible. You gather some parts from your lab for a demonstration, and task your people with making some wire and gathering other materials. You\'re ready. You connect the wires, preparing to demonstrate a simple spark, a representation of the possible.\n\nIt doesn\'t work. You freeze.\n\nWhat? How? No spark. No measurable effect at all. How?\n\nYou take the device back to your lab, increasingly what you think of as your domain. It works. Back outside. It fails.\n\nNO. You refuse. This is nonsense. This defies all common sense - how could wood and coal burn, how could any chemistry work, how could any biological being function in a universe where electrons cannot charge down a wire. How?\n\nIt takes days, you run every experiment you can imagine, but you find no evidence to the contrary. Electric "doesn\'t work". You...simply must carry on, with alternatives.',
  },
  village4: {
    id: 'story-village-4',
    text: '(Per-Thoth) Your explorers find a village of, seemingly, gnomes. How odd, that yet more fantastical species from your world exist here. No matter. Here, they seem to be of great mind and some fair dexterity. But with that mind, aloof. And they\'re very cautious of a small device in one of their buildings. Curious...',
  },
  village4Friendly: {
    id: 'story-village-4-friendly',
    text: '(Per-Thoth) You have impressed yet another people; they feel your influence permeating the land, they willingly submit to your authority, even unto sharing all they know about the device. They were tasked with guarding it by their former "liege", who you gather is some kind of...demigod? Like yourself. You are unsure if they\'ll make an appearance, but you commit yourself to making great gains in collaborating with these gnomes. You collect DNA; you collect the device; you start running experiments and exploring the functions of this..."influence converter". With this as a foundation, you know you can gauge the depths of this faith, this demi-natural power infusing the world, granted by your people\'s belief in you.',
  },
  village5: {
    id: 'story-village-5',
    // TODO BRIAN
    text: '(Srivijaya) story-village-5 TODO. Loop 4 - the planned loop for this village - is not worked out yet. More aether and influence works to come!',
  },
  village5Friendly: {
    id: 'story-village-5-friendly',
    // TODO BRIAN
    text: '(Srivijaya) story-village-5-friendly',
  },
  protoDivinersStaff: {
    id: 'story-proto-diviners-staff',
    // TODO BRIAN
    text: 'story-proto-diviners-staff TODO. Meaningful loop 4 content, like the diviner, is yet to come!',
  },
  divineOil: {
    id: 'story-divine-oil',
    text: 'story-divine-oil', // TODO BRIAN: placeholder story text.
  },
  village6: {
    id: 'story-village-6',
    text: '(Atlantis) story-village-6', // TODO BRIAN: placeholder story text.
  },
  village6Friendly: {
    id: 'story-village-6-friendly',
    text: '(Atlantis) story-village-6-friendly', // TODO BRIAN: placeholder story text.
  },
  rocketStudy: {
    id: 'story-rocket-study',
    text: 'story-rocket-study', // TODO BRIAN: placeholder story text.
  },
  rocketLaunch: {
    id: 'story-rocket-launch',
    text: 'story-rocket-launch', // TODO BRIAN: placeholder story text.
  },
} as const satisfies Record<string, StoryBeat>;

/** Id prefix of the log entries written when the avatar gains a skill. */
export const SKILL_ENTRY_ID_PREFIX = 'skill-gained-';

/** The hint text of a catalog beat, or undefined when it has none. */
export const getStoryHint = (storyId: string): string | undefined =>
  (Object.values(STORIES) as readonly StoryBeat[]).find((b) => b.id === storyId)?.hint;

/** Text for the rebirth log entry. */
export const rebirthStoryText = (
  date: { year: number; seasonName: string; day: number },
  speciesInVillage: readonly string[],
): string =>
  `You traveled through time on Year ${date.year}, ${date.seasonName}, Day ${date.day}.`
  + ` Species in village: ${speciesInVillage.join(', ')}`;
