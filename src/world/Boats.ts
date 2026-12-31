import { Batch, shade } from './Shapes'
import type { Colour, Place } from './Shapes'

// Boats, from Harbour Run.
const DARK = 0x26272d, STEEL = 0x8f949c, GLASS = 0x2c3f4d
type XZ = [number, number]
const WHITE = 0xf4f3ee, WOOD = 0xb98a57
/** The outline of a hull seen from above, bow along +z: `w` wide and `l` long. blunt: how square the bow is, 0 to 1. */
const hull = (w: number, l: number, blunt = 0): XZ[] => {
  const h = w / 2, half: XZ[] = [[h * 0.82, -l / 2], [h, -l * 0.2], [h, l * 0.12], [h * 0.8, l * 0.3], [h * (0.36 + blunt * 0.2), l * 0.44]]
  return [...half, [0, l / 2], ...half.map(([x, z]): XZ => [-x, z]).reverse()]
}
const scaled = (list: XZ[], x: number, z = x): XZ[] => list.map(([a, b]) => [a * x, b * z])
/** A hull with its deck let in below the rail: `deep` from the keel to the rail. */
function body(b: Batch, w: number, l: number, deep: number, { side, stripe, rail, deck, blunt = 0, sunk = 0.3 }: { side: Colour; stripe: Colour; rail: Colour; deck: Colour; blunt?: number; sunk?: number }, place: Place = {}) {
  const out = hull(w, l, blunt), y = place.y ?? 0, base = scaled(out, 0.74, 0.8)
  b.prism(stripe, base, deep * 0.45, { ...place, y }, 1.2)
  b.prism(side, scaled(out, 0.88, 0.89), deep * 0.55, { ...place, y: y + deep * 0.45 }, 1.1, deck)
  const inner = scaled(out, 0.84, 0.9), rim = scaled(out, 1.0)
  // The rail, all the way round, a little proud of the deck.
  out.forEach((_, i) => {
    const j = (i + 1) % out.length, [ax, az] = rim[i], [bx, bz] = rim[j], [cx, cz] = inner[i], [dx, dz] = inner[j], mx = (ax + bx + cx + dx) / 4, mz = (az + bz + cz + dz) / 4, len = Math.hypot(bx - ax, bz - az)
    b.box(rail, w * 0.09, sunk, len * 1.02, { x: (place.x ?? 0) + mx, y: y + deep, z: (place.z ?? 0) + mz, ry: Math.atan2(bx - ax, bz - az) })
  })
}
/** A trawler tied up alongside, bow along +z: a wheelhouse aft, a gantry, a net drum and a deck full of crates. The origin is at the waterline. */
export function trawler(colour: number) {
  const b = new Batch(), y = 1.5
  body(b, 4.4, 14, 2.6, { side: colour, stripe: 0xa3392e, rail: WHITE, deck: 0x9a7550, blunt: 0.6, sunk: 0.5 }, { y: -1.1 })
  for (let i = 0; i < 7; i++) b.box(shade(0x9a7550, 0.86 + (i % 3) * 0.09), 0.46, 0.02, 9.5, { x: -1.5 + i * 0.5, y, z: 0.2 })
  // Wheelhouse, with its windows looking forward.
  b.box(WHITE, 2.9, 1.9, 3, { y, z: -4 }).box(GLASS, 2.95, 0.7, 2.4, { y: y + 1, z: -3.75 }).box(colour, 3.2, 0.2, 3.4, { y: y + 1.9, z: -4 }).box(shade(WHITE, 0.92), 2.7, 0.06, 2.9, { y: y + 2.1, z: -4 })
  b.cylinder(0xe5772e, 0.4, 1.1, { x: -0.7, y: y + 2.1, z: -4.8 }, 10).cylinder(DARK, 0.42, 0.25, { x: -0.7, y: y + 3.2, z: -4.8 }, 10).box(WHITE, 1.3, 0.12, 0.28, { x: 0.5, y: y + 2.6, z: -3.9, ry: 0.5 }).cylinder(STEEL, 0.07, 0.6, { x: 0.5, y: y + 2.1, z: -3.9 }, 6)
  b.cylinder(0xe5772e, 0.42, 0.12, { x: 1.5, y: y + 0.9, z: -4.6, rz: -Math.PI / 2 }, 12).cylinder(WHITE, 0.2, 0.14, { x: 1.5, y: y + 0.9, z: -4.6, rz: -Math.PI / 2 }, 10)
  // Mast, boom and stays.
  b.cylinder(0xd8a24a, 0.13, 6.2, { y, z: -2 }, 8, 0.08).box(0xd8a24a, 0.14, 0.14, 5, { y: y + 3.4, z: 0.3, rx: -0.22 }).box(0xe9dfc6, 0.04, 0.04, 8.2, { y: y + 3.1, z: 1.9, rx: 0.68 })
  b.cylinder(STEEL, 0.55, 2.3, { x: -1.15, y: y + 0.55, z: -6, rz: -Math.PI / 2 }, 12).cylinder(0x3f8f6a, 0.8, 1.7, { x: -0.85, y: y + 0.55, z: -6, rz: -Math.PI / 2 }, 12) // the net, on its drum
  for (const [x, z] of [[-1, 0.3], [0.1, 0.1], [1.1, 0.4], [-0.9, 2], [0.3, 1.9]]) b.box(colour, 1, 0.5, 0.75, { x, y, z, ry: x * 0.1 }).box(0xe9f6fa, 0.85, 0.06, 0.6, { x, y: y + 0.5, z, ry: x * 0.1 })
  b.cylinder(0xe9dfc6, 0.5, 0.2, { x: 0, y, z: 4.3 }, 10).cylinder(DARK, 0.18, 0.5, { x: 0, y, z: 5.4 }, 8)
  for (const s of [-1, 1]) for (const z of [-4, -1, 2]) b.cylinder(DARK, 0.42, 0.24, { x: s * 2.2 - 0.12, y: 0.55, z, rz: -Math.PI / 2 }, 10) // fenders
  return b
}
/** Something small on a mooring, bow along +z: a rowing boat, a day boat or a yacht with its sails down. */
export function moored(kind: number, colour: number) {
  const b = new Batch()
  if (kind === 0) {
    body(b, 1.7, 4, 0.8, { side: colour, stripe: shade(colour, 0.7), rail: WOOD, deck: 0x8a6a48, sunk: 0.14 }, { y: -0.3 })
    for (const z of [-1.1, 0, 0.9]) b.box(0xd9b98a, 1.3, 0.08, 0.36, { y: 0.56, z })
    for (const s of [-1, 1]) b.box(0xd9b98a, 0.08, 0.06, 2.6, { x: s * 0.4, y: 0.66, z: -0.2, ry: s * 0.08 })
  } else if (kind === 1) {
    body(b, 2.3, 5.8, 1.1, { side: WHITE, stripe: colour, rail: colour, deck: 0xd9b98a, sunk: 0.16 }, { y: -0.35 })
    b.box(WHITE, 1.4, 0.9, 1.5, { y: 0.75, z: 0.5 }).box(GLASS, 1.45, 0.4, 1.2, { y: 1.1, z: 0.6 }).box(colour, 1.6, 0.1, 1.8, { y: 1.65, z: 0.5 }).box(DARK, 0.5, 0.6, 0.5, { y: 0.7, z: -2.9 }).box(0xe5772e, 0.7, 0.3, 0.7, { x: -0.3, y: 0.75, z: -1.4 })
  } else {
    body(b, 2.4, 7.4, 1.2, { side: colour, stripe: 0x9b3b30, rail: WHITE, deck: 0xc79a62, sunk: 0.14 }, { y: -0.4 })
    b.taper(WHITE, 1.4, 0.5, 2.6, 1.2, 2.4, { y: 0.8, z: 0.3 }).box(GLASS, 1.42, 0.2, 1.9, { y: 0.95, z: 0.3 }).cylinder(0xe9e4d8, 0.09, 8, { y: 0.8, z: 0.9 }, 7).box(shade(colour, 1.1), 0.32, 0.32, 2.9, { y: 2, z: -0.8 }).box(DARK, 1.2, 0.03, 1.4, { y: 0.83, z: -2.3 })
  }
  return b
}

