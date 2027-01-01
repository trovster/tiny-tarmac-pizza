![Tiny Tarmac: Pizza Delivery: a red truck with a leaning tower of pizza boxes in a small town street](public/assets/img/og-image.jpg)

# Tiny Tarmac: Pizza Delivery

> **It was round when we left.**

[![Play Tiny Tarmac: Pizza Delivery](play-the-game.svg)](https://tiny-tarmac-pizza.games.trovster.com)
<br>
[Find out more](https://games.trovster.com/tiny-tarmac/pizza/)

Too many pizzas, all going cold, and no arrow to follow. Pick your own way round town, the desert, the woods and the harbour, and keep the toppings on.

One of the Odd Jobs in [Tiny Tarmac](https://games.trovster.com/tiny-tarmac/). You drive for Dough & Behold, seen from above, in a big wobbly red truck.

## How to play

The county has a town in the middle, desert to the west, forest to the east and a harbour along the south. It has three kinds of job.

- **Dinner rush.** Several orders, each cooling at its own speed. Stop at the pizzeria, tap the tickets to choose what to load (up to six), then work out your own route. There is no arrow: there are house numbers on the roofs and doors, street names on the road, a ring on the road outside each door, and a map that stops the clock while you read it.
- **Office party.** Twelve boxes in one tower, one address and a countdown. Swing it too far and the top box goes over the side; drive over it to pick it up.
- **Wrong order.** Two homes have each other's pizza. Collect one, swap it, and take the other back before somebody takes a bite.

**The toppings slide.** Turn left and they drift to the right, brake hard and they pile up at the front, and a swerve the other way brings them back. Drive gently and they stay where they are. The open box in the corner shows the next pizza as it is now. At the door the customer lifts the lid, and tips on how evenly it is still spread, how hot it is, and whether it stayed on the truck.

A pizza that goes stone cold is spoiled, and the third one ends the shift. So does running out of time on a party or a wrong order. Cones, gnomes, bins, cacti and lampposts go on a bill.

## Shifts

| Shift | Where and when | Jobs | Par |
| --- | --- | --- | --- |
| Opening Night | Town, a golden evening | Two dinner rushes | 3:00 |
| Gulch Lunch | Desert, midday | Dinner rush, office party | 2:25 |
| Wrong Turn | Forest, a rainy night | Dinner rush, wrong order | 2:20 |
| Tide's In | Harbour, a misty morning | Dinner rush, wrong order, office party | 4:20 |
| Christmas Eve | All over, at night in the snow | Dinner rush, wrong order, office party | 6:00 |

Three stars a shift: finish it, beat par, and lose or spoil nothing. Finishing one opens the next. Progress is kept in your browser.

## Controls

| | Keyboard | Touch |
| --- | --- | --- |
| Drive, brake and reverse | Up and down, or W and S | Drive and Brake |
| Steer | Left and right, or A and D | Arrows, or a thumbstick (set in the pause menu) |
| Handbrake | Space | Hand button |
| Load a box | 1 to 6, or Enter for all | Tap a ticket |
| Map | M or Tab | Map button |
| Horn | H | Tap the road |
| Headlamps | L | |
| Back on the road | R | Reset button |
| Pause, sound | P or Escape, N | Buttons at the top |

`?shift=1` to `?shift=5` starts a shift straight away, `?unlock` opens them all, and `?touch=1` shows the touch controls on a desktop.

## How it is built

Vite, TypeScript and three.js, with every model, picture and sound made in code. It works offline once loaded.

```sh
npm install
npm run dev
npm test
npm run build
```

- `src/world/` is the county: the map (`County.ts`, with its alphabet of tiles at the top), routing, scenery, traffic and light. It knows nothing about pizza.
- `src/game/` is the pizza rules (`Shift.ts`, `Toppings.ts`), the truck, a bot that can finish every shift, and everything that joins them to the screen. `Shift` draws nothing, so the tests play whole shifts in Node.
- `tests/play.mjs` prints how the bot gets on: `node tests/play.mjs [shift]`.

See [docs/artwork.md](docs/artwork.md) for the icons, logo and social card.
