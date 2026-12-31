import type { Batch, Place } from './world/Shapes'

/** How wide a pizza box is, and how high (m). */
export const BOX = 2.35, DEEP = 0.38
const CARD = 0xe9dcc0, FOLD = 0xc9b48c, RED = 0xdf3b30, CREAM = 0xf7efdc
const CRUST = 0xc98a42, BAKED = 0xe0a85c, SAUCE = 0xc8412b, CHEESE = 0xffd05a

/** A closed box, with a pizza printed on the lid. */
export function box(b: Batch, { x = 0, y = 0, z = 0, ry = 0 }: Place = {}, print = RED) {
  b.box(CARD, BOX, DEEP, BOX, { x, y, z, ry }).box(FOLD, BOX * 1.012, 0.05, BOX * 1.012, { x, y: y + DEEP * 0.62, z, ry })
  b.box(print, BOX * 0.92, 0.012, BOX * 0.92, { x, y: y + DEEP, z, ry }).box(CREAM, BOX * 0.86, 0.016, BOX * 0.86, { x, y: y + DEEP, z, ry })
  b.cylinder(print, BOX * 0.34, 0.02, { x, y: y + DEEP, z }, 18).cylinder(CREAM, BOX * 0.29, 0.026, { x, y: y + DEEP, z }, 18)
  for (let i = 0; i < 3; i++) b.box(print, BOX * 0.6, 0.03, 0.06, { x, y: y + DEEP, z, ry: ry + i * Math.PI / 3 })
  return b
}
/** Where the toppings start, in parts of the way to the crust: pepperoni, then mushrooms, then basil. */
export const TOPPINGS: [x: number, z: number, kind: 0 | 1 | 2][] = [
  [0, 0.1, 0], [0.55, 0.18, 0], [-0.5, 0.3, 0], [0.1, -0.58, 0], [-0.38, -0.36, 0], [0.42, -0.4, 0], [0.12, 0.62, 0],
  [0.3, 0.42, 1], [-0.2, 0.6, 1], [-0.7, -0.05, 1], [0.7, -0.14, 1], [-0.12, -0.28, 1], [-0.26, 0.1, 2], [0.28, -0.12, 2], [-0.06, 0.38, 2], [0.36, 0.7, 2],
]
/** A pizza, `r` across the middle. `slid` is how far the toppings have moved, from -1 to 1 each way: they stop at the crust and pile up. */
export function pizza(b: Batch, r: number, { x = 0, y = 0, z = 0 }: Place = {}, slid = { x: 0, z: 0 }) {
  b.cylinder(CRUST, r, 0.1, { x, y, z }, 22).cylinder(BAKED, r * 0.97, 0.15, { x, y, z }, 22, r * 0.93).cylinder(SAUCE, r * 0.86, 0.165, { x, y, z }, 22).cylinder(CHEESE, r * 0.82, 0.18, { x: x + slid.x * r * 0.06, y, z: z + slid.z * r * 0.06 }, 16)
  TOPPINGS.forEach(([tx, tz, kind], i) => {
    let u = tx + slid.x * 0.9, v = tz + slid.z * 0.9
    const far = Math.hypot(u, v) / 0.74
    if (far > 1) { u /= far; v /= far }
    const at = { x: x + u * r, y: y + 0.17 + (far > 1 ? 0.03 + (i % 4) * 0.035 : i * 0.002), z: z + v * r, ry: i }
    if (kind === 0) b.cylinder(0xa92e22, r * 0.15, 0.05, at, 10).cylinder(0xd9533f, r * 0.12, 0.06, at, 10)
    else if (kind === 1) b.box(0xf1e6d2, r * 0.17, 0.06, r * 0.12, at).box(0x9b8468, r * 0.05, 0.065, r * 0.13, at)
    else b.box(0x4f8f3e, r * 0.17, 0.07, r * 0.08, at)
  })
  return b
}
/** A box with its lid up, and what is left of the pizza. The hinge is along -z. */
export function openBox(b: Batch, { x = 0, y = 0, z = 0 }: Place = {}, slid = { x: 0, z: 0 }) {
  const h = BOX / 2
  b.box(CARD, BOX, 0.05, BOX, { x, y, z }).box(CREAM, BOX * 0.95, 0.06, BOX * 0.95, { x, y, z })
  for (const s of [-1, 1]) b.box(FOLD, 0.07, DEEP, BOX, { x: x + s * h, y, z }).box(FOLD, BOX, DEEP, 0.07, { x, y, z: z + s * h })
  b.box(CARD, BOX, 0.06, BOX, { x, y: y + DEEP + 0.8, z: z - h - 0.85, rx: -0.75 })
  return pizza(b, BOX * 0.44, { x, y: y + 0.06, z }, slid)
}
/** The office party: a tower of `n` boxes, each a little further out of line than the one below. */
export function tower(b: Batch, n: number, { x = 0, y = 0, z = 0 }: Place = {}, lean = 0) {
  for (let i = 0; i < n; i++) box(b, { x: x + lean * (i / 8) ** 2 + Math.sin(i * 2.4) * 0.07, y: y + i * DEEP, z: z + Math.cos(i * 1.7) * 0.07, ry: Math.sin(i * 3.1) * 0.09 }, i % 3 === 1 ? 0x2f8f5b : RED)
  return b
}
