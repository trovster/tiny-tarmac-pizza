import { ADDRESSES, at, bayOf, COLS, DIRS, isOpen, PIZZERIA, regionAt, ROWS, TILE } from './County'
import { apart, clamp } from './Ground'
import type { Ground, Post, Surface, Wall } from './Ground'
import { seeded } from './Shapes'

export const LANE = 1.6 // how far left of the middle of the road to drive (m)
export const KERB = 3.5 // half the width of a carriageway (m)
export type Tile = readonly [col: number, row: number]
export interface Point { x: number; z: number }
export const centre = ([col, row]: Tile): Point => ({ x: col * TILE, z: row * TILE })
export const tileAt = (x: number, z: number): Tile => [Math.round(x / TILE), Math.round(z / TILE)]
export const headingOf = (d: number) => Math.atan2(DIRS[d][0], DIRS[d][1])
/** Nearest compass direction to a heading (atan2(x, z)). */
export const dirOf = (yaw: number) => DIRS.reduce((best, [x, z], d) =>
  x * Math.sin(yaw) + z * Math.cos(yaw) > DIRS[best][0] * Math.sin(yaw) + DIRS[best][1] * Math.cos(yaw) ? d : best, 0)
export const open = (col: number, row: number) => isOpen(at(col, row))
export const tiles: Tile[] = Array.from({ length: ROWS }, (_, r) => Array.from({ length: COLS }, (_, c): Tile => [c, r])).flat().filter(t => open(...t))
/** Ways out of a tile. */
export const exits = ([c, r]: Tile) => [0, 1, 2, 3].filter(d => open(c + DIRS[d][0], r + DIRS[d][1]))
const bar = (x0: number, z0: number, x1: number, z1: number, r = 0.05): Wall => ({ x0, z0, x1, z1, r })

/** Something that gives way when it is hit. `facing`: the way a lamp's arm points. */
export interface Thing extends Post { kind: 'lamp' | 'cone' | 'gnome' | 'bin' | 'cactus'; facing: number }
const thing = (kind: Thing['kind'], x: number, z: number, facing = 0): Thing => ({ kind, x, z, facing, r: kind === 'cone' ? 0.3 : kind === 'gnome' || kind === 'cactus' ? 0.45 : kind === 'bin' ? 0.55 : 0.12, dx: 0, dz: 0, down: false, wobble: 0, soft: kind !== 'lamp' })
/** Something solid standing in the open, `r` metres across the middle. */
export interface Prop extends Point { kind: 'clock' | 'fire' | 'tent' | 'log' | 'rock' | 'stall'; r: number; yaw: number }
export const PROPS: Prop[] = [
  { kind: 'clock', x: 240, z: 120, r: 1.9, yaw: 0 },
  { kind: 'stall', x: 235, z: 115, r: 1.5, yaw: 0 }, { kind: 'stall', x: 245, z: 125, r: 1.5, yaw: 0 },
  // A camp in the woods, and rocks out on the sand.
  { kind: 'fire', x: 355, z: 80, r: 1.3, yaw: 0 }, { kind: 'tent', x: 363, z: 76.5, r: 1.5, yaw: -0.8 }, { kind: 'log', x: 351, z: 84.5, r: 0.5, yaw: 1.2 },
  { kind: 'rock', x: 45, z: 35, r: 1.6, yaw: 1 }, { kind: 'rock', x: 45, z: 45, r: 1, yaw: 2 }, { kind: 'rock', x: 55, z: 145, r: 1.5, yaw: 0 },
]

/** Every address, the pizzeria included: nothing that falls over is put in front of one. */
const BAYS = [...ADDRESSES, PIZZERIA].map(bayOf)
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

/** Lamps, bins, gnomes, cones and cacti. The same every time. */
function things(): Thing[] {
  const list: Thing[] = [], rand = seeded(2207)
  const clear = (p: Point, r = 6) => BAYS.every(b => far(b, p) > r) && PROPS.every(o => far(o, p) > o.r + 1.5)
  tiles.forEach(([c, r], i) => {
    const k = at(c, r), x = c * TILE, z = r * TILE, sides = [0, 1, 2, 3].filter(d => !open(c + DIRS[d][0], r + DIRS[d][1]))
    const straight = sides.length === 2 && (sides[0] + sides[1]) % 2 === 0
    if ((k === '.' || k === 'q') && (straight || sides.length === 1) && i % 2 === 0) {
      const d = sides[(i >> 1) % sides.length], [u, v] = DIRS[d], p = { x: x + u * (KERB + 0.5), z: z + v * (KERB + 0.5) }
      if (clear(p)) list.push(thing('lamp', p.x, p.z, Math.atan2(-u, -v)))
    }
    if (k === ',' && regionAt(c, r) === 'desert') for (let n = 0; n < 2; n++) { const p = { x: x + (rand() < 0.5 ? -1 : 1) * (2.5 + rand() * 2), z: z + (rand() < 0.5 ? -1 : 1) * (2.5 + rand() * 2) }; if (clear(p)) list.push(thing('cactus', p.x, p.z)) }
    if (k === ':' && straight && rand() < 0.1) { const [u, v] = DIRS[sides[0]]; const p = { x: x + u * 3.8, z: z + v * 3.8 }; if (clear(p)) list.push(thing('cactus', p.x, p.z)) }
  })
  // By the doors: a bin here, a gnome there.
  ADDRESSES.forEach((a, i) => {
    const [u, v] = DIRS[a.face], p = bayOf(a), side = i % 2 ? 1 : -1
    const spot = { x: p.x - u * 4.1 + v * side * 4, z: p.z - v * 4.1 + u * side * 4 }
    if (i % 3 !== 2) list.push(thing(i % 3 ? 'gnome' : 'bin', spot.x, spot.z, Math.atan2(u, v)))
  })
  for (const [x, z] of [[47, 196], [47, 204], [123, 203.6], [205, 196.4], [296, 203.5], [303, 203.5], [389, 196.6], [180, 57], [180, 63]] as const) list.push(thing('cone', x, z))
  return list
}

/** Runs of closed tiles along each side of an open row (or column) become one long wall. */
function edges(): Wall[] {
  const walls: Wall[] = [], h = TILE / 2
  for (const [across, length, width] of [[false, COLS, ROWS], [true, ROWS, COLS]] as const) {
    const free = (i: number, j: number) => across ? open(j, i) : open(i, j)
    for (let j = 0; j < width; j++) for (const s of [-1, 1]) {
      let start = -1
      for (let i = 0; i <= length; i++) {
        const edge = i < length && free(i, j) && !free(i, j + s)
        if (edge && start < 0) start = i
        if (!edge && start >= 0) {
          const a = start * TILE - h, b = i * TILE - h, k = j * TILE + s * h
          walls.push(across ? bar(k, a, k, b) : bar(a, k, b, k))
          start = -1
        }
      }
    }
  }
  // Nothing leaves the map, even where the sea or the sand runs up to its edge.
  const x1 = COLS * TILE - h, z1 = ROWS * TILE - h
  walls.push(bar(-h, -h, x1, -h), bar(-h, z1, x1, z1), bar(-h, -h, -h, z1), bar(x1, -h, x1, z1))
  return walls
}
const WALLS = [...edges(), ...PROPS.map(p => { const l = p.kind === 'log' ? 1.4 : 0, u = Math.sin(p.yaw) * l, v = Math.cos(p.yaw) * l; return bar(p.x - u, p.z - v, p.x + u, p.z + v, p.r) })]
/** Room between a line and the nearest thing that never moves (m). */
export const room = (a: Point, b: Point) => WALLS.reduce((d, w) => Math.min(d, apart(a.x, a.z, b.x, b.z, w)), Infinity)

/** The county as the truck feels it. `movers` holds whatever is solid and moves. */
export class World implements Ground {
  readonly things: Thing[] = things()
  readonly walls = WALLS
  movers: Wall[] = []
  private kinds: Record<string, Surface>
  private sand: Surface
  private grass: Surface
  constructor(snow = false) {
    const grip = snow ? 0.75 : 1, drag = snow ? 1.15 : 1, of = (g: number, d: number): Surface => ({ grip: g * grip, drag: d * drag })
    const paved = of(1, 1), track = of(0.85, 1.6)
    this.kinds = { '.': paved, m: paved, q: paved, '=': paved, ':': track, ';': track, w: of(0.65, 1), s: of(0.7, 9), f: of(0.7, 12) }
    this.sand = of(0.65, 8); this.grass = of(0.75, 9)
  }
  surfaceAt(x: number, z: number) { const [c, r] = tileAt(x, z), k = at(c, r); return k === ',' ? regionAt(c, r) === 'desert' ? this.sand : this.grass : this.kinds[k] ?? this.kinds['.'] }
  heightAt() { return 0 }
  postsNear(x: number, z: number) { return this.things.filter(p => !p.down && Math.abs(p.x - x) < 7 && Math.abs(p.z - z) < 7) }
  wallsNear(x: number, z: number, reach = 5) {
    const near = (w: Wall) => x > Math.min(w.x0, w.x1) - w.r - reach && x < Math.max(w.x0, w.x1) + w.r + reach && z > Math.min(w.z0, w.z1) - w.r - reach && z < Math.max(w.z0, w.z1) + w.r + reach
    return [...this.walls, ...this.movers].filter(near)
  }
  /** Middle of the closest roomy tile that is at least `min` metres away and passes the test: where the truck is put back, and where dropped things land. */
  clearNear(x: number, z: number, min = 0, ok: (p: Point) => boolean = () => true): Point {
    let best: Point = bayOf(PIZZERIA), distance = Infinity
    for (const t of tiles) {
      const p = centre(t), d = Math.hypot(p.x - x, p.z - z)
      if (d >= min && d < distance && room(p, p) > 3.4 && exits(t).length > 1 && ok(p)) { best = p; distance = d }
    }
    return best
  }
}

const COST: Record<string, number> = { ',': 2.6, s: 3, w: 1.5, m: 1.4, f: 1.6, ':': 1.15, ';': 1.1 }
/** Best way from one tile to another without turning round. `dir` is the way the driver is facing. `length` is in tiles, roughly. */
export function route(from: Tile, to: Tile, dir: number): [Tile, number][] | undefined {
  interface State { tile: Tile; dir: number; cost: number; last?: State }
  const key = (t: Tile, d: number) => (t[1] * COLS + t[0]) * 4 + d, best = new Map<number, number>([[key(from, dir), 0]]), heap: State[] = [{ tile: from, dir, cost: 0 }]
  const push = (s: State) => { let i = heap.push(s) - 1; while (i && heap[(i - 1) >> 1].cost > s.cost) { heap[i] = heap[(i - 1) >> 1]; i = (i - 1) >> 1 } heap[i] = s }
  const pop = () => {
    const top = heap[0], last = heap.pop()!
    for (let i = 0; heap.length;) { let k = i * 2 + 1; if (k + 1 < heap.length && heap[k + 1].cost < heap[k].cost) k++; if (k >= heap.length || heap[k].cost >= last.cost) { heap[i] = last; break } heap[i] = heap[k]; i = k }
    return top
  }
  while (heap.length) {
    const s = pop(), { tile: t, dir: d } = s
    if (s.cost > best.get(key(t, d))!) continue
    if (t[0] === to[0] && t[1] === to[1]) {
      const path: [Tile, number][] = []
      for (let q: State | undefined = s; q; q = q.last) path.unshift([q.tile, q.dir])
      return path
    }
    for (const n of exits(t)) {
      if (n === (d + 2) % 4) continue
      const next: Tile = [t[0] + DIRS[n][0], t[1] + DIRS[n][1]]
      const cost = s.cost + (COST[at(...next)] ?? 1) + (n === d ? 0 : 0.4)
      if (cost < (best.get(key(next, n)) ?? Infinity)) { best.set(key(next, n), cost); push({ tile: next, dir: n, cost, last: s }) }
    }
  }
}

/** A smooth line through a list of [tile, direction entered], `off` metres left of the middle of the road. */
export function lane(path: [Tile, number][], off: number, loop = false): Point[] {
  const points: Point[] = [], last = path.length - 1
  path.forEach(([tile, into], i) => {
    const out = i < last ? path[i + 1][1] : loop ? path[0][1] : into, c = centre(tile)
    const [ix, iz] = DIRS[into], [ox, oz] = DIRS[out], h = TILE / 2
    // Left of a direction (x, z) is (z, -x).
    const a = { x: c.x - ix * h + iz * off, z: c.z - iz * h - ix * off }, b = { x: c.x + ox * h + oz * off, z: c.z + oz * h - ox * off }
    const m = into === out ? { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 } : { x: c.x + (iz + oz) * off, z: c.z - (ix + ox) * off }
    for (let k = 0; k < 6; k++) {
      const t = k / 6, u = 1 - t
      points.push({ x: u * u * a.x + 2 * u * t * m.x + t * t * b.x, z: u * u * a.z + 2 * u * t * m.z + t * t * b.z })
    }
    if (i === last && !loop) points.push(b)
  })
  return points
}
/** How far it is by road between two places (m), setting off whichever way is shortest. */
export function byRoad(a: Point, b: Point) {
  const from = tileAt(a.x, a.z), to = tileAt(b.x, b.z)
  const lengths = exits(from).flatMap(d => { const p = route(from, to, d); return p ? [p.length - 1] : [] })
  return clamp(Math.min(...lengths, 999), 0, 999) * TILE
}
