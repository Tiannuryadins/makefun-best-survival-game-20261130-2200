# EMBERFALL: Survive 5 nights, gather → craft → light the beacon, rescue at dawn — day-night cycle, hunger/thirst/warmth, 8 crafts, wolf packs, weather, campfire light

[![make.fun](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/Tiannuryadins/makefun-best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/Tiannuryadins/makefun-best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

An original survival game for the [Make the best survival game](https://make.fun/bounty/best-survival-game-20261130-2200) bounty on make.fun.

## The game

You wash up on Emberfall Isle with nothing. Survive **5 nights**, then build and light the **Signal Beacon** at dawn of Day 5 — a rescue boat turns toward the island and you go home. Every night the wolves come out; every day you race the clock to gather what the night will demand.

## The systems (all visible in the screenshots)

- **Day-night cycle that changes what is safe** — 78 seconds of daylight, 42 of night; darkness is real (a light model with firelight pools), wolves only hunt after dark, and warmth drains at night.
- **4 survival meters** — health, hunger, thirst, warmth. Hunger and thirst drain always; cold drains at night and in rain; eat, drink at the pond, and stay near firelight or all three kill you in different ways (starve / thirst / freeze).
- **Gathering → crafting that answers a danger** — chop trees, break rocks, pick berries, mushrooms and flax; 8 recipes: Stone Axe (wolves), Wooden Spear (reach), Pine Torch (portable light + warmth), Campfire (warmth, cooking, wolves will not cross its light), Cooked Meat (needs a fire), Moss Bandage, Palisade wall (wolves chew through it), and the Signal Beacon that wins the game.
- **Wolf packs with behaviour** — they stalk, circle, and charge; they pace at the edge of campfire light and snarl instead of crossing it; they go enraged when hurt or when you are. A kill drops meat and hide.
- **Weather** — clear, rain (eats campfire fuel, chills you), fog (cuts visibility), storm; rolled fresh each day from the seed.
- **A world with a mood of its own** — pine and oak, berry bushes, a freshwater pond, beaches, grass and flowers, drifting smoke, fireflies of embers, rain streaks, dusk skies.
- **Progression you can see** — an objective list that ticks off as you play (gather → axe → campfire → survive the nights → beacon), a day counter with a clock dial and a night arc, an event feed, and a win screen with your full run stats.
- **A game you can win or lose** — rescued at dawn if the beacon burns, or dead by wolves, hunger, thirst or cold, with the cause named.

## Controls

**WASD / arrows** move · **Shift** run (stamina) · **E** hold to gather · **Space** attack · **Q** craft panel (click a recipe) · **1–4** eat berry / mushroom / cooked meat / raw meat · **F** drink at the pond · **R** restart after death or rescue. Mouse clicks every crafting button.

## Play

Static files only — no network, no libraries, no audio. Serve `game/` (e.g. `node serve.ts`) and open `http://localhost:8080`, or open `game/index.html` directly in a desktop browser.

Deterministic where it matters: the island, the weather and the nights all grow from one seed (`?sim=1&seed=N` runs a full headless auto-play and reports win/lose with stats — the same seed always gives the same result). Staged screenshots use `?shot=title|gather|night|beacon`.
