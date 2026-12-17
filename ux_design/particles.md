# Particles: tips and tricks

How to use `@tsparticles/engine` + `@tsparticles/slim` to add particle
"pop" to UI elements. The worked example is
`src/components/game/StoryButtonGlow.tsx` — a yellow swirly glow behind
the header story button that appears when there are unread story entries
and disappears once they're read.

Read this alongside that file; it's the reference implementation for
everything below.

## Dependencies

```
@tsparticles/engine  ^4.6.0   # the engine + tsParticles singleton
@tsparticles/slim     ^4.6.0   # a minimal preset bundle (move, opacity, size, twinkle…)
```

`slim` is enough for almost any UI glow. It ships the move, opacity,
size, color, and twinkle plugins — and the `spin` orbital motion —
without the full `@tsparticles/preset_*` zoo. Only reach for a heavier
bundle if you need shapes, links, or absorbers.

## The Solid 2 lifecycle trap (read this first)

This is the single most important thing, and it cost us a reactivity
crash (`[CLEANUP_IN_FORBIDDEN_SCOPE]`):

**In Solid 2.0, `onSettled` (the replacement for `onMount`) cannot call
`onCleanup`. It must *return* a cleanup function.**

```ts
// WRONG — halts the reactive system at runtime:
onSettled(() => {
  onCleanup(() => instance?.destroy());   // ❌ CLEANUP_IN_FORBIDDEN_SCOPE
  void (async () => { instance = await tsParticles.load({...}); })();
});

// RIGHT — return the cleanup:
onSettled(() => {
  let instance: { destroy: () => void } | undefined;
  void (async () => { instance = await tsParticles.load({...}); })();
  return () => instance?.destroy();        // ✅
});
```

Why the shared `let instance` ref? Because `tsParticles.load` is
**async** — the cleanup function is registered synchronously when
`onSettled` returns, but the instance isn't assigned until the awaited
load resolves later. The returned cleanup closes over the *ref*, not its
value, so:

- If disposal happens **after** load finishes → `instance` holds the
  container → `destroy()` runs.
- If disposal **races** the load → `instance` is still `undefined` →
  `?.destroy()` is a safe no-op.

This pattern (return-a-cleanup + shared ref for async resources) is the
general recipe for any async-initialized resource owned by a Solid 2
component.

## Mount/unmount with `<Show>`

The glow should start and stop with a condition (unread entries). Don't
manually call `destroy()` / re-`load()` from an effect — let Solid's
`<Show>` mount and unmount the whole component:

```tsx
const StoryButtonGlowGate: Component = () => {
  const unread = () => gameState.hasUnreadStory();
  return (
    <Show when={unread()}>
      <StoryButtonGlow />
    </Show>
  );
};
```

When `unread()` flips to `false`, Solid unmounts `StoryButtonGlow`,
which runs the returned cleanup → `instance.destroy()`. The particles
stop. No manual bookkeeping.

**Gotcha that broke this:** the `<Show>` only re-evaluates if the
underlying reactive leaf actually changes. Our `hasUnreadStory()` reads
each entry's `read` flag, and the store's `syncStoryLog` short-circuits
when the log's head id + length are unchanged — which is exactly the case
when `markAllStoryRead` only flips `read` flags. The fix was a
`forceStoryLogSync` that unconditionally rewrites the log. **Lesson:**
verify the reactive leaf you gate `<Show>` on is actually being written,
not skipped by an optimization. See `general-ui.md` → "Reactivity
reminders."

## Loading the slim bundle once

`loadSlim(tsParticles)` registers plugins on the singleton. It's
idempotent but not free, so cache it at module scope:

```ts
let slimLoaded = false;
// inside onSettled:
if (!slimLoaded) { await loadSlim(tsParticles); slimLoaded = true; }
```

Don't put the flag on the component instance — the module is the right
scope, since `tsParticles` itself is a module singleton.

## The options that matter for a UI glow

A small, contained glow wants the opposite of the default (which assumes
a full-screen canvas). The key options:

| Option | What it does | UI-glow value |
|--------|--------------|---------------|
| `fullScreen.enable` | Make the canvas cover the viewport | **`false`** — always |
| `background.color` | Canvas background | **`'transparent'`** — always, so it overlays |
| `particles.number.value` | Count | 12–20; more gets noisy on a small target |
| `particles.color.value` | Color | Match the accent (`#ffcc33` yellow here) |
| `particles.size.value` | Radius range | `{ min: 1.5, max: 4 }` for a visible-but-tidy sparkle |
| `particles.opacity.animation` | Fade in/out | `enable: true, sync: false` so they twinkle independently |
| `move.outModes.default` | Edge behavior | `'none'` = ignore edges; `'out'` = drift off and die; `'bounce'` = rebound |
| `move.spin` | Orbital motion | `enable: true` + a center for a swirly vortex |
| `twinkle` | Blink effect | `frequency: 0.4` reads as a soft pulse |

## Making it "bleed" past the element

Two CSS moves, not particle options:

1. **Size the overlay larger than the button** with negative insets:
   ```css
   .story-glow { position: absolute; inset: -10px; }
   ```
   The particle canvas extends 10px beyond the button on every side.

2. **Don't clip it.** The anchor button must **not** have
   `overflow: hidden`, or the bleed is cut off:
   ```css
   .story-history-toggle { position: relative; }  /* no overflow:hidden */
   ```

Pair with `outModes: 'none'` so particles don't bounce off the
enlarged canvas edges — they drift freely into the bleed zone, reading
as a halo.

## Swirly motion with `spin`

`move.spin` orbits each particle around a center point, giving a loose
vortex instead of a straight-line drift:

```ts
move: {
  enable: true,
  speed: { min: 0.4, max: 1.2 },
  direction: 'none',      // 'none' so spin controls direction
  random: true,
  straight: false,
  outModes: { default: 'none' },
  spin: {
    enable: true,
    acceleration: 0.02,   // gentle ramp; higher = snappier
    position: { x: 50, y: 50, mode: 'percent' },  // center of the canvas
  },
}
```

- `direction: 'none'` + `straight: false` lets `spin` own the motion.
  With `direction: 'top'` set, you'd get upward drift fighting the orbit.
- `position` in `percent` mode is relative to the canvas, so `50, 50` is
  the center regardless of overlay size.
- `acceleration` is the knob for swirl intensity. `0.02` is a lazy swirl;
  bump to `0.05`+ for a faster vortex.

`tsparticles/slim` ships `spin` — no extra plugin needed (verified
against `@tsparticles/engine`'s `IMove.spin: ISpin` type).

## The overlay element

The component renders a single absolutely-positioned div as the particle
container:

```tsx
return <div class="story-glow" ref={container} />;
```

- `ref={container}` captures the element so `tsParticles.load` can paint
  into it. The `ref` is a plain `let` (Solid assigns it), typed
  `HTMLDivElement | undefined`.
- `pointer-events: none` on `.story-glow` so the particles never swallow
  clicks meant for the button beneath.
- `z-index: 0` with the button's icon at `z-index: 1` keeps the glow
  behind the icon, not over it.

## Full reference shape

The minimal reusable structure, copied from `StoryButtonGlow.tsx`:

```tsx
import { onSettled, Show } from 'solid-js';
import type { Component } from 'solid-js';
import { tsParticles } from '@tsparticles/engine';
import { loadSlim } from '@tsparticles/slim';

let slimLoaded = false;

const Glow: Component = () => {
  let container: HTMLDivElement | undefined;

  onSettled(() => {
    let instance: { destroy: () => void } | undefined;
    void (async () => {
      if (!slimLoaded) { await loadSlim(tsParticles); slimLoaded = true; }
      if (!container) return;
      instance = await tsParticles.load({
        id: 'unique-id',
        element: container,
        options: {
          fullScreen: { enable: false },
          background: { color: 'transparent' },
          particles: { /* …see options table… */ },
        },
      });
    })();
    return () => instance?.destroy();   // Solid 2: return, don't onCleanup
  });

  return <div class="glow-overlay" ref={container} />;
};

// Gate the whole thing on a reactive condition so mount/unmount
// starts and stops the particles automatically.
export default (() => (
  <Show when={someCondition()}>
    <Glow />
  </Show>
)) satisfies Component;
```

## Checklist for a new particle effect

1. **`fullScreen: false`, `background: transparent`** — or it takes over
   the page.
2. **`onSettled` returns the cleanup** — never `onCleanup` inside it.
3. **Shared `let instance` ref** for the async load.
4. **Gate with `<Show>`** on a reactive leaf you've verified actually
   updates (not skipped by a mirror optimization).
5. **`pointer-events: none`** on the overlay so it doesn't block clicks.
6. **`z-index`** the overlay behind the element's content.
7. **Bleed**: negative `inset` + no `overflow: hidden` on the anchor.
8. **Unique `id`** per `tsParticles.load` call — two glows with the same
   id will clobber each other.

## Aether particles (canvas, not tsparticles)

`src/components/game/AetherParticles.tsx` is a generic effect: a few dozen
very small blue dots streaming from a ring into a point (`direction="in"`,
the default) or out of it (`direction="out"`). The math lives in
`src/utils/aetherParticles.ts`.

- **Centered on its own position.** It renders a zero-size
  `.aether-anchor` (absolutely positioned at 50%/50% of its parent) with a
  canvas centered on it. Put it inside a positioned element that marks the
  point: `<span class="aether-dot"><AetherParticles /></span>`.
- **Props:** `direction`, `radius` (px, default 14), `count` (default 40),
  `color` (default `#4da6ff`).
- **Plain canvas + `requestAnimationFrame`.** Tiny dots in the dozens don't
  need the tsparticles engine. The cleanup is returned from `onSettled`,
  as above.
- **`prefers-reduced-motion`:** nothing is drawn, and it reacts if the
  setting changes while mounted.
- **Gate with `<Show>`** like the other glows. The Buildings tab shows it
  next to a district's name while shamans are working and boosting that
  district (`getShamanBoost().boost > 1`).
- **Tooltip on the dot.** A `Tooltip` wraps a `.aether-hover` element: a
  32px circle (`border-radius: 50%`, no visual) centered on the dot, covering
  the particle radius. It shows the current boost as `×1.42`. The anchor and
  canvas stay `pointer-events: none`; only the hover circle takes the pointer.
- **Tech buttons.** A technology with `aetherTech: true` (see
  `data/technologies.ts`) renders `<span class="aether-corner"><AetherParticles
  direction="in" radius={11} /></span>` inside its research button until it is
  researched. `.research-btn .aether-corner` offsets the effect 5px right and
  5px down from the corner, and the radius is 11px.
  `.aether-corner` is a zero-size, `pointer-events: none` span at the parent's
  top-left; the parent must be `position: relative` and must not clip overflow,
  so the particles bleed past the corner. The class is generic and works on
  any positioned element.
- **Job rows.** A job with `aetherTech: true` (see `data/jobs.ts`; the shaman)
  renders a `.aether-pill` after its category pills: an invisible,
  `position: relative`, `pointer-events: none` 56×18px slot that takes layout
  space like a pill. It holds `<AetherParticles direction="in" radius={11}
  count={20} />`, two thirds of the default radius and half the default count.

## Steam particles (canvas)

`src/components/game/SteamParticles.tsx` is the steam-tech counterpart to the
aether dots: a billowing cloud of soft puffs. The math lives in
`src/utils/steamParticles.ts`.

- **Motion.** Each puff starts below the anchor, rises, swings out to one side
  and back around (a partial loop plus a steady climb), grows from about a
  seventh to two fifths of the radius, and fades in quickly and out slowly.
  Curl direction, speed (3.2-5.4s a trip) and reach are random per puff.
- **Theme color.** The color is the CSS variable `--steam-color`, set on
  `body` (white) and `body.light-mode` (dark gray) in `main.css`. The
  component reads it at mount and rebuilds its sprite when `<body>`'s class
  changes. The `color` prop overrides it.
- **Cheap.** One radial-gradient sprite is rendered once, then stamped with
  `drawImage` per puff, at a 30fps cap. Props: `radius` (default 14), `count`
  (default 12). `prefers-reduced-motion` draws nothing.
- **Tech buttons.** A technology with `steamtech: true` (see
  `data/technologies.ts`) renders `<span class="steam-corner"><SteamParticles
  radius={14} count={12} /></span>` inside its research button until it is
  researched. Same positioning rules as `.aether-corner`.
- **Job rows.** A job with `steamtech: true` (the steam fitter and steam
  engineer) renders a `.steam-pill` slot (40×18px, invisible) after its
  category pills holding `<SteamParticles radius={14} count={10} />`.
- **Building buttons.** A building button whose job the steam engineers are
  powering (`getGameState().isJobSteamPowered(jobId)`: an engineer is working
  and a researched, switched-on target tech boosts that job) gets the
  `building-btn-steam` class, which widens it, and a `.steam-pill-building`
  slot (28px wide) on each side of the name holding `<SteamParticles
  radius={11} count={7} />`.

## Divine particles (canvas)

`src/components/game/DivineParticles.tsx` is the faith and monument
counterpart to the steam and aether effects; its motion math is in
`src/utils/divineParticles.ts`.

- **Look.** A handful of soft, fairly bright light beams (default 5) fan out diagonally from
  one corner, from nearly flat to nearly straight down. Each sways slowly and
  pulses in brightness without ever going dark; a dozen-ish motes (default 10) drift
  outward along the beams. Two pre-rendered sprites (a beam, a mote) are
  stamped per frame, at a 30fps cap. `prefers-reduced-motion` draws nothing.
  Props: `radius` (beam reach, default 14), `rays`, `motes`, `side`
  (`'left'`, the default, points the beams down and right; `'right'` mirrors
  them) and `color`.
- **Theme color.** The CSS variable `--divine-color` on `body`: warm gold
  (`#ffd36b`) on the dark theme, deeper amber (`#d98f00`) on the light one.
  The sprites are rebuilt when the `<body>` class changes.
- **Placement.** Like the aether and steam effects it renders a zero-size
  `.divine-anchor` with a centered canvas. Put it in a `.divine-corner`
  wrapper (a zero-size box at the host's upper-left) so the light comes from
  that corner.
- **Tech buttons.** A technology with `divinetech: true` (see
  `data/technologies.ts`; today Monuments and Influence Compaction) renders `<span
  class="divine-corner"><DivineParticles radius={16} /></span>` inside its
  research button until it is researched (an infinite tech is never finished, so
  it keeps the effect).
- **Job rows.** A job with `divinetech: true` renders a `.divine-pill` slot
  (40×18px, invisible) after its category pills holding the corner effect.
  Today only the compactor carries it.
- **Building buttons.** A building whose job holds a temple boost slot that
  is in effect (`getGameState().isJobTempleBoosted(jobId)`, from
  `getJobTempleBoostState` above 1) renders `<span class="divine-corner">
  <DivineParticles radius={16} /></span>` inside its button, at the same
  upper-left offset as a tech card (`.building-btn .divine-corner`). The
  button does not widen. A building that is also steam-powered keeps its
  steam slots and widening; the divine light overlays its upper-left corner.
