import type { Component } from 'solid-js';

/**
 * The dialog's Tips tab: free-form strategy notes. Add a paragraph by adding
 * a `<p>` below; use `<h3>` for a sub-heading.
 */
const TipsView: Component = () => (
  <div class="tips-view">
    <h3>Tips</h3>
    <p>Spoilers incoming. You&apos;ve been warned :)</p>
    <p>Hint: clicking or tapping on a resource in that panel brings up a dedicated tab focused on consumption/production of that resource, both in terms of jobs and buildings, and sometimes more. I've found it very convenient. Last chance to avoid spoilers...</p>
    <p>First loop: first buy a hut, lumberjack post/quarry, and farm. Huts increase your population cap; it&apos;ll take some time for new population to be born, but ultimately they&apos;ll greatly increase your productive capacity and every life contributes a bit of research as a result of day-to-day discoveries. Research like hierarchy is your early research/s boost; the paper making -&gt; library line gets you increased research cap for more expensive technologies. Keep everything in decent balance and you&apos;ll proceed through to the iron age. When you research explorer+bronze machete, it&apos;s worth staffing that job up until you discover Riverrun. Beyond that isn&apos;t necessary (unless you&apos;re ITRTG&apos;s Arty, who&apos;s playstyle isn&apos;t (yet!) supported). They&apos;ll want a bit of play production to make them friendly (play auto-produces cultural influence). In my playtesting I can get the iron techs, village1 friendly, and start building the first monument at around the 1 hour mark. With first monument completed at around the 1h 30min mark. As soon as that&apos;s complete, you can rebirth; you&apos;ll want to do so ASAP.</p>
    <p>First loop FP buys: I recommend "Foundation - Steel" (unlocks new content, acting as a intro guide to a common mechanic) and "Foundation Productivity" (10% production boost for many resources). Life 2 is balanced around this assumption; though there&apos;s nothing stopping you from time traveling extra to accumulate additional FP/power even at this point, my balancing doesn&apos;t require it. I kept climbing higher.</p>
    <p>Second loop: do accept the default allocation of 4 humans, 1 elf. The elf, whose DNA you collected in Life 1, has far better stats than your humans, and you&apos;ll have a chance to get more every time a new birth is rolled. In this life, job order on that tab becomes relevant - the job on the top of the job order list will take species that perform best at the job; then the job below it picks the best species; on and on until all jobs have a species allocation. In my playtesting for example, in this life I put ceramist first (I always needed more clay) and paper maker second, so that elves would staff these jobs before anything else and boost those jobs&apos; productions compared to human staffers.</p>
    <p>That serves as an introduction to the species mechanic; we&apos;ll have plenty more species to work with later, meaningfully specializing in different roles. Otherwise, in the second loop: keep building, keep staffing jobs, and keep researching. Villages 1-3 are all within reach of exploration + making friendly this birth; village 1 via explorer and 2/3 potentially via astronomer. Village 2 will enable trading coffee - buying some of this will help you staff salon hosts, producing enough discourse to power a few extra Victorian-era researchers. This is worth it - you&apos;ll want to build monument 2 to help you make village3 friendly, and monument 2 requires a significant amount of research. Once monuments 1 and 2 are built, and villages 1-3 are friendly, you&apos;ve got a new mechanic/FP buy available - early uses of world aether.</p>
    <p>Second loop FP buys: I recommend "Foundation - Shamanist Aether Rituals" (this will improve your ability to make monuments) and "Craftsmanship (1)" (I think this has better ROI than early storage; your mileage may vary).</p>
    <p>Third loop: have fun! Always keep a shaman staffed, they&apos;re cheap and powerful, and you have no other early use of aether anyway. Climb away!</p>
  </div>
);

export default TipsView;
