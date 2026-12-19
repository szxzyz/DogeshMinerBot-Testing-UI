# Dogesh Miner — Summer Engine Prompt Pack

Original 3D cartoon tycoon idle mining simulator, to build inside the
**Summer Engine desktop app** with its built-in agent. This is a separate
game project from the React Telegram Mini App in this repo (which stays
the production bot). Everything here is original — do not copy any
existing game's layout, characters or assets.

How Summer works (from the docs): describe the *result* in plain words,
one idea per message, then press **Play** and look at the game before the
next prompt. Paste a screenshot or use **Design mode (Ctrl+Shift+D)** when
something looks wrong. Generation is metered (credits) — reuse concepts,
change one detail at a time, and check the Asset Store (239k+ assets)
before generating props. Lock the look early: ask the agent to write the
visual style into `.summer/GameSoul.md` so every later asset matches.

Prompt formula that works: `[Subject] + [Style] + [Mood/lighting] + [Framing]`,
and always say what you don't want (`no text, plain background`).

---

## 0. Master brief (paste first, optionally via `/game-design`)

```text
Build an original 3D cartoon tycoon idle mining simulator called Dogesh Miner.
Portrait mobile layout. A colorful fantasy mining island: a large glowing
golden crystal in the center, cute chibi 3D miner workers mining around it,
grass hills, trees, a mine cart and drill props, floating gold Bitcoin coins.
Premium polished mobile-game look: soft 3D shadows, warm sunlight, vibrant
colors, glossy game UI. This is a miners-and-crystal tycoon game, not a
crypto dashboard. All economy numbers are visual placeholders for now
(0 balance, no real workers) — do not invent fake earnings logic.
```

Then say: `Lock this visual style (colorful 3D cartoon tycoon, soft lighting,
chibi proportions) into GameSoul.md so all future assets match.`

## 1. Project + island world (greybox → polished)

```text
Create a new 3D project, portrait orientation. Build the main scene: a
floating fantasy island made of a grassy top plateau and a rocky underside
cone, soft blue sky with drifting clouds and a warm sun, distant purple
fantasy mountains. Add a few low-poly stylized trees, flowers, rocks and a
dirt path winding to the center. Camera framed like a mobile idle game:
slightly high angle looking at the island center, UI-safe margins top and
bottom. Playable greybox first, then make materials colorful and polished.
```

Check after Play: island readable at phone aspect, no giant empty sky. Fix prompt if needed: `Move the camera closer and lower the island in frame so the crystal area has room above it for HUD.`

## 2. Golden crystal centerpiece + machinery

```text
Add the centerpiece: a large faceted golden crystal cluster (use the
organic-model style crystal, or import a crystal from the asset store and
retexture it gold) standing in the center of the island on a rocky base,
with a mine entrance tunnel at its foot. It glows warmly and slowly pulses.
Around it place: a wooden mine cart filled with gold nuggets, a small
A-frame drill rig, stacked crates and two glowing lanterns. Add gentle
floating sparkle particles around the crystal and soft shadows everywhere.
No text anywhere.
```

Asset-store shortcuts (ask the agent): `Import a low-poly crystal, a mine
cart, wooden crates and a lantern, and place them around the center.`

## 3. Workers — concept → 3D → rig → animation (ONE at a time)

Summer's character pipeline: clean concept picture → image-to-3D → auto-rig →
animation clips (Idle/Walk/Run/Jump) on the same job. Do Farmer first, check
it, then repeat with one detail changed per character (retarget the same
anim clips to the others if the agent offers it).

Concept prompts (Summer Studio → Create → Image, plain background, full body,
feet visible, T-pose with arms slightly out for clean rigging):

```text
Cute chibi 3D farmer miner character, glossy 3D cartoon render, straw hat,
blue denim overalls, cream shirt, brown boots, holding a pitchfork,
cheerful round face, big eyes, full body facing forward, arms slightly out,
plain very light blue background, soft studio light, no text, no watermark
```

```text
Cute chibi 3D digger miner character, glossy 3D cartoon render, yellow hard
hat with headlamp, orange safety vest over blue overalls, holding a shovel,
cheerful round face, full body facing forward, arms slightly out, plain
very light blue background, no text
```

```text
Cute chibi 3D ragged laborer miner character, glossy 3D cartoon render,
messy brown hair, worn tan shirt, blue work pants, holding a pickaxe,
full body facing forward, arms slightly out, plain very light blue
background, no text
```

Then in chat, one character at a time:

```text
Turn my Farmer concept image into a rigged 3D character with Idle and Work
(pickaxe swing) animations, low-poly friendly style. Place him left of the
crystal mining in a loop.
```

```text
Make the Digger the same way (hard hat + shovel). Place him right of the
crystal. Reuse the Farmer's animation rig/clips if possible.
```

```text
Make the ragged Laborer ("Slave" class) the same way with a pickaxe swing.
Place him behind the crystal, smaller in frame.
```

Future classes (same recipe, one detail each): Miner (helmet+pouch),
Engineer (headset+tablet), Hero (cape+golden pickaxe), Premium (crown hat).
For dialogue/UI portraits ask for a `character-portrait` bust from the same
concept so cards match the 3D models.

## 4. Coins, effects, ambience

```text
Add floating golden Bitcoin coins that bob and spin gently above the
crystal area, tiny sparkle particles, and a soft wind sway on the trees.
Add a cheerful looping background music and soft UI click sounds only when
the scene looks right (keep them subtle).
```

## 5. HUD (game UI overlay)

```text
Add a mobile game HUD overlay: top-left round player avatar placeholder
with a level badge under it, next to it a long dark rounded pill with a
gold Bitcoin coin icon and big orange balance text showing 0.00000000
(placeholder only). Below it two small dark pills: a heart icon with —
and a diamond icon with —. Glossy game-button style, readable at phone
size, nothing overlaps the island center.
```

## 6. Banner + side menus

```text
Add a glossy purple-to-gold daily reward banner under the HUD: cute miner
character holding a gift on the left, "Check-in Pass" title, "Claim Daily
Reward" subtitle, gold coin +0.20 reward pill on the right. Make the whole
banner one Claim button.
On the left edge add 4 round game buttons with icons and tiny labels:
Settings (gear), FAQs (document), Alerts (megaphone), Rate Us (star).
On the right edge add 7 smaller round buttons: Daily (calendar), Free
(character face), Starter (red gift), Value Power (blue gift), Demon King
(purple demon face), Angel (blonde angel face), Hero (hero face). All 11
must stay fully visible inside the screen, never under other panels.
```

Icon help: `Generate a set of glossy 3D-style game icons on plain dark
rounded squares: gear, document, megaphone, star, calendar, gift box red,
gift box blue, demon face, angel face, hero face — consistent style, no text.`
(Remove backgrounds / import as sprites.)

## 7. Hashrate + worker collection

```text
Below the island add a compact dark game panel: a gold hexagon icon and
big orange text "Total: 0 GH/s". Below it a worker collection row: first a
grey "Free Recruit" card with a big plus, then three inventory cards side
by side. Each card: light top area with the worker's 3D portrait, name
(Farmer / Digger / Slave), rarity gem (COMMON grey, RARE blue, EPIC purple
withmatching top border), level badge showing —, a timer pill showing
"— Soon", and an orange bottom strip "# — GH/s". Compact game inventory
cards, consistent size, no overlap with the right-side buttons.
```

```text
Make the worker cards a scrolling grid placeholder that can grow to many
workers later. Every card is a button that plays a little bounce and shows
"Coming soon" for now.
```

## 8. Bottom navigation + placeholder screens

```text
Add a fixed bottom navigation bar with 5 glossy game buttons: Shop
(storefront icon), Recruit (person with plus), Withdraw (big orange center
button with a green wallet icon), Task (clipboard check), VIP (golden
crown). Tapping each opens a simple full-screen placeholder panel in the
same tycoon style: Shop shows equipment sketches, Recruit shows the worker
collection, Tasks shows a quest list sketch, Wallet shows a balance card
sketch, VIP shows a crown membership sketch. All are visual placeholders —
no real purchases, balances or timers yet.
```

## 9. Polish + mobile check + publish prep

```text
Polish pass: warm sunlight shadows, gentle camera sway, workers bob while
mining, crystal sparkles, clouds drifting. Test at portrait phone size:
nothing overlaps, no text is clipped, bottom nav respects the safe area.
Then walk me through publishing this project.
```

Screenshot loop: Play → screenshot/Design-mode mark the problem → short
follow-up (`Make the right buttons smaller`, `Raise the crystal glow`) →
Play again. One change per message keeps the agent accurate.

---

## Asset prompt library (Summer Studio → Create)

Formula: subject + style + mood/lighting + framing; add `no text`.

| Asset | Tab | Paste this |
|---|---|---|
| Golden crystal | 3D (image→3D from a clean concept) | `Faceted golden crystal cluster, stylized low-poly 3D game prop, flat base, one object centered, plain light background, warm glossy reflections, no text` |
| Mine cart | 3D / Asset Store | `Wooden mine cart filled with gold nuggets, stylized low-poly 3D game prop, flat base, plain light background, no text` |
| Drill rig | 3D / Asset Store | `Wooden A-frame mining drill rig with hanging drill bit, stylized low-poly 3D game prop, plain light background, no text` |
| Tree / rocks | 3D organic-model | `Stylized low-poly round green tree, cartoon mobile game, plain light background, no text` |
| Worker concepts | Image → 3D (see §3) | One per class, T-pose, plain light blue bg |
| Worker portraits | Image (character-portrait) | `Bust portrait of the same farmer miner, glossy 3D cartoon, plain light blue background, facing forward, no text` |
| Icon set | Image | See §6 icon prompt; then Remove background |
| Banner character | Image | `Cute chibi 3D miner mascot holding a wrapped gift box, glossy render, plain purple background, no text` |
| Music/SFX | Audio | `Cheerful looping island tycoon background music, light marimba and bells` / `Soft game UI click and coin sparkle sound effects` |

Before generating any of these, ask the agent: `Search the asset store for
a low-poly crystal / tree / cart first` — imported library assets are free
and cheaper than generation credits.

## Guardrails for this project

- Original art and layout only — no copying any shipped game's UI/sprites.
- Economy is visual placeholder only in Summer: balances show `0.00000000`,
  workers show `— GH/s`. Do not wire fake earnings/withdrawals.
- Keep meshes low-poly and animations transform-only for phone performance.
- The React Telegram Mini App in this repo remains the production bot;
  the Summer project is the separate 3D game version.

## Acceptance checklist (tick with screenshots)

- [ ] Island + golden crystal read instantly at portrait phone size
- [ ] Farmers/digger/laborer visibly distinct, animated mining loops
- [ ] HUD: avatar+level, BTC pill, heart/diamond `—`, nothing invented
- [ ] Banner fully visible, mascot + reward pill aligned
- [ ] All 11 side shortcuts visible, none under panels
- [ ] Hashrate panel compact; worker cards compact with rarity design
- [ ] Bottom nav 5 items, Withdraw central, safe-area respected
- [ ] No clipped text or overlapping controls at 360px and 430px widths
