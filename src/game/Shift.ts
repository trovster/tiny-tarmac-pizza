import { address, ADDRESSES, bayOf, PIZZERIA, TILE } from '../world/County'
import { apart, angle, clamp } from '../world/Ground'
import { seeded } from '../world/Shapes'
import { Traffic } from '../world/Traffic'
import { exits, headingOf, tileAt, World } from '../world/World'
import type { Point, Thing } from '../world/World'
import { COLD, DROPPED, SAID, SIDE } from './Lines'
import { felt, fresh, GRIP, push, side, spread, verdict } from './Toppings'
import type { Slide, Verdict } from './Toppings'
import { CAPACITY, TUNING, Vehicle } from './Vehicle'
import type { DriveInput } from './Vehicle'

export type JobKind = 'rush' | 'party' | 'swap'
export interface JobDef {
  kind: JobKind
  /** House numbers: up to six for a dinner rush, one for a party, two that have each other's for a swap. */
  to: number[]
  /** A rush: seconds from oven to stone cold for each. */
  cool?: number[]
  /** A party: seconds until they give up and go to the pub. A swap: seconds until somebody takes a bite. */
  clock?: number
}
export type ShiftId = 'opening' | 'lunch' | 'woods' | 'tide' | 'christmas'
export interface ShiftDef { id: ShiftId; name: string; place: string; jobs: JobDef[]; traffic: number; seed: number; par: number }
/** par: the bot's time (s), a little rounded up, and checked by the tests. Beat it for the second star. */
export const SHIFTS: ShiftDef[] = [
  { id: 'opening', name: 'Opening Night', place: 'Town', traffic: 2, seed: 3, par: 180, jobs: [{ kind: 'rush', to: [9, 22, 5], cool: [110, 130, 160] }, { kind: 'rush', to: [16, 27, 1], cool: [120, 90, 160] }] },
  { id: 'lunch', name: 'Lunch at the Gulch', place: 'Desert', traffic: 4, seed: 5, par: 145, jobs: [{ kind: 'rush', to: [39, 40, 42], cool: [130, 120, 150] }, { kind: 'party', to: [38], clock: 100 }] },
  { id: 'woods', name: 'Wrong Turn', place: 'Forest', traffic: 4, seed: 7, par: 140, jobs: [{ kind: 'rush', to: [43, 45, 46], cool: [140, 120, 160] }, { kind: 'swap', to: [44, 48], clock: 90 }] },
  { id: 'tide', name: 'Tide’s In', place: 'Harbour', traffic: 5, seed: 9, par: 260, jobs: [{ kind: 'rush', to: [31, 34, 36, 33], cool: [160, 110, 150, 100] }, { kind: 'swap', to: [32, 35], clock: 100 }, { kind: 'party', to: [36], clock: 90 }] },
  { id: 'christmas', name: 'Christmas Eve', place: 'Everywhere', traffic: 6, seed: 11, par: 360, jobs: [{ kind: 'rush', to: [3, 44, 33, 39], cool: [130, 180, 150, 200] }, { kind: 'swap', to: [12, 29], clock: 125 }, { kind: 'party', to: [48], clock: 120 }] },
]
export const PARTY = 12 // boxes
export const HOLDS = 6 // boxes in a dinner rush
export const BAY = 5 // metres from the middle of the road in front of a door
export const LAND = 0.9 // seconds something dropped spends in the air
const PRICE = 8, PARTY_PRICE = 4 // the most a tip can be, for a box
const COLD_LIMIT = 3 // cold pizzas before the boss rings
export const BILLS = {
  cone: { cost: 5, why: 'A cone' }, gnome: { cost: 25, why: 'A gnome' }, bin: { cost: 40, why: 'A wheelie bin' },
  cactus: { cost: 60, why: 'A rare cactus' }, lamp: { cost: 250, why: 'A lamppost' },
} as const
export type Bill = keyof typeof BILLS

/** One box, and what has happened to the pizza in it. */
export interface Box { id: number; order: Order; slide: Slide; /** How well this one's cheese holds. */ grip: number; fell: boolean }
export interface Order {
  id: number
  /** The house number it is for. */
  to: number
  kind: JobKind
  /** 1 straight from the oven, 0 stone cold. */
  heat: number
  cool: number
  /** ready: at the pizzeria. wrong: at another house, waiting to be collected. */
  state: 'ready' | 'wrong' | 'aboard' | 'done'
  /** A swap: the house that has it. */
  at?: number
  boxes: Box[]
}
export interface Result { to: number; even: number; heat: number; tip: number; verdict: Verdict; said: string; slide: Slide; spoiled: boolean; boxes: number }
/** Something lying about. from: where it was thrown from. */
export interface Loose extends Point { id: number; age: number; box: Box; from: Point }
export interface ShiftEvent {
  type: 'job' | 'load' | 'unload' | 'deliver' | 'collect' | 'notours' | 'cold' | 'wobble' | 'knock' | 'pickup' | 'bill' | 'bump' | 'honk' | 'warn' | 'full' | 'fail' | 'done'
  at: Point; power?: number; order?: Order; box?: Box; loose?: Loose; bill?: Bill; result?: Result; number?: number; /** Which place in the pile. */ slot?: number
}
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
/** The house number in front of each tile. */
const ADDRESS_BY_BAY = new Map(ADDRESSES.map(a => { const p = bayOf(a); return [`${p.x / TILE},${p.z / TILE}`, a.number] }))

/** One shift: the whole game without any drawing. */
export class Shift {
  readonly def: ShiftDef
  readonly world: World
  readonly vehicle = new Vehicle()
  readonly traffic: Traffic
  events: ShiftEvent[] = []
  time = 0
  running = false
  done = false
  /** Why the shift ended early. */
  failed = ''
  /** Index of the job being done. */
  job = 0
  /** Pulled up while boxes are handed over: the truck can't be driven. */
  busy = false
  horn = false
  orders: Order[] = []
  /** On the truck, from the bottom up. The last is the first to fall off. */
  stack: Box[] = []
  dropped: Loose[] = []
  /** Every pizza handed over this shift. */
  results: Result[] = []
  /** Seconds left on the party or the swap. */
  clock?: number
  tips = 0
  /** Boxes that fell off. */
  lost = 0
  /** Pizzas that went cold, whether or not they got there. */
  colds = 0
  /** How far over the pile is, positive to the driver's left. It falls at 1. */
  sway = 0
  /** The box shown in the corner: picked by tapping its ticket. */
  peeked?: number
  /** What the toppings are feeling, for the box in the corner. */
  push = { x: 0, z: 0 }
  readonly hits: Record<Bill, number> = { cone: 0, gnome: 0, bin: 0, cactus: 0, lamp: 0 }
  private swaying = 0
  private grace = 0
  private wait = 0
  private toppled = 0
  private told = 0
  private warned = 0
  private ids = 0
  private pull = { x: 0, z: 0 }
  private rand: () => number

  constructor(def: ShiftDef) {
    this.def = def
    this.world = new World(def.id === 'christmas')
    const start = bayOf(PIZZERIA)
    this.vehicle.reset(start.x - 30, start.z, Math.PI / 2)
    this.traffic = new Traffic(def.traffic, this.vehicle.position.x, this.vehicle.position.z)
    this.rand = seeded(def.seed * 331 + 7); this.rand()
    this.begin()
  }
  get kind(): JobKind { return this.def.jobs[Math.min(this.job, this.def.jobs.length - 1)].kind }
  get onboard() { return this.stack.length }
  get owed() { return (Object.keys(BILLS) as Bill[]).reduce((sum, b) => sum + this.hits[b] * BILLS[b].cost, 0) }
  /** Pizzas not fit to be seen: the third star wants none, and nothing dropped. */
  get spoiled() { return this.results.filter(r => r.spoiled).length }
  /** Stopped in front of the pizzeria. */
  get atCounter() { return !this.done && this.near(bayOf(PIZZERIA), 1.6) }
  private near(p: Point, speed = 1.3) { return far(this.vehicle.position, p) < BAY && this.vehicle.speed < speed }
  /** The box shown in the corner: the one picked, or the first one loaded. */
  get peek(): Box | undefined { return this.stack.find(b => b.order.id === this.peeked) ?? this.stack[0] }
  /** Where there is something to do, nearest the job's own order. Empty only when the job is over. */
  get goals(): (Point & { kind: 'box' | 'counter' | 'home' | 'collect'; number: number })[] {
    if (this.dropped.length) return this.dropped.map(d => ({ x: d.x, z: d.z, kind: 'box', number: d.box.order.to }))
    const to = (number: number, kind: 'home' | 'collect') => ({ ...bayOf(address(number)), kind, number })
    const counter = { ...bayOf(PIZZERIA), kind: 'counter' as const, number: 0 }
    const aboard = this.orders.filter(o => o.state === 'aboard')
    if (this.kind === 'swap') {
      // Hand over what you have, or fetch from whoever still has the wrong one.
      const wrong = this.orders.filter(o => o.state === 'wrong')
      return aboard.length ? aboard.map(o => to(o.to, 'home')) : wrong.map(o => to(o.at!, 'collect'))
    }
    const ready = this.orders.filter(o => o.state === 'ready')
    return [...aboard.map(o => to(o.to, 'home')), ...ready.length ? [counter] : []]
  }
  /** Where the arrow points. There is none in a dinner rush: that's what the numbers are for. */
  get target() {
    if (this.kind === 'rush' || this.done) return undefined
    const from = this.vehicle.position
    return [...this.goals].sort((a, b) => far(a, from) - far(b, from))[0]
  }
  private emit(type: ShiftEvent['type'], more: Partial<ShiftEvent> = {}) { this.events.push({ type, at: { x: this.vehicle.position.x, z: this.vehicle.position.z }, ...more }) }

  private box(order: Order): Box { return { id: ++this.ids, order, slide: fresh(), grip: GRIP * (0.93 + this.rand() * 0.16), fell: false } }
  /** Sets up the current job. */
  private begin() {
    const { kind, to, cool, clock } = this.def.jobs[this.job]
    this.clock = clock; this.wait = 0; this.peeked = undefined; this.busy = false
    this.orders = to.map((number, i) => {
      const order: Order = { id: ++this.ids, to: number, kind, heat: kind === 'swap' ? 0.85 : 1, cool: cool?.[i] ?? (kind === 'party' ? clock! * 1.6 : clock! * 2.2), state: kind === 'swap' ? 'wrong' : 'ready', boxes: [] }
      if (kind === 'swap') order.at = to[1 - i]
      order.boxes = Array.from({ length: kind === 'party' ? PARTY : 1 }, () => this.box(order))
      return order
    })
  }
  private finish() {
    this.job++
    this.done = this.job === this.def.jobs.length
    if (!this.done) this.begin()
    else this.clock = undefined
    this.emit(this.done ? 'done' : 'job')
  }
  private fail(why: string) { this.done = true; this.failed = why; this.busy = false; this.emit('fail') }

  private add(order: Order) {
    for (const box of order.boxes) { this.stack.push(box); this.emit('load', { box, order, slot: this.stack.length - 1 }) }
    order.state = 'aboard'
    this.vehicle.setBoxes(this.onboard)
  }
  private remove(order: Order) {
    this.stack = this.stack.filter(b => b.order !== order)
    this.vehicle.setBoxes(this.onboard)
  }
  /** At the pizzeria in a dinner rush: put an order's box on the truck, or take it back off. */
  toggle(id: number) {
    const order = this.orders.find(o => o.id === id)
    if (!order || this.done) return false
    if (order.kind !== 'rush' || !this.atCounter) { if (order.state === 'aboard') this.peeked = id; return false }
    if (order.state === 'ready') {
      if (this.onboard >= HOLDS) return false
      this.add(order)
    } else if (order.state === 'aboard') {
      this.remove(order); order.state = 'ready'
      this.emit('unload', { order })
    } else return false
    return true
  }

  step(dt: number, input: DriveInput) {
    const v = this.vehicle, { world, traffic } = this
    if (this.busy || this.done) input = { steer: 0, throttle: 0, brake: 0, handbrake: 1 }
    else if (input.throttle || input.brake) this.running = true
    if (this.running && !this.done) this.time += dt
    world.movers = traffic.movers.map(m => m.wall)
    const before = { x: v.velocity.x, z: v.velocity.z }
    v.step(dt, input, world)
    // What the toppings feel: the change in velocity, smoothed so that the springs' jitter is left out.
    const k = 1 - Math.exp(-12 * dt)
    this.pull.x += ((v.velocity.x - before.x) / dt - this.pull.x) * k; this.pull.z += ((v.velocity.z - before.z) / dt - this.pull.z) * k
    this.push = felt(this.pull.x, this.pull.z, v.yaw)
    traffic.step(dt, v)
    for (const m of traffic.honks) this.emit('honk', { at: { x: m.x, z: m.z } })
    this.toppled = v.up.y < 0.4 ? this.toppled + dt : 0
    if (this.toppled > 1.5 || !Number.isFinite(v.position.x)) this.recover()
    this.grace -= dt; this.warned -= dt; this.told -= dt
    for (const b of this.dropped) b.age += dt
    if (this.done) return

    for (const box of this.stack) push(box.slide, this.push.x, this.push.z, dt, box.grip)
    const { wall, bump, post } = v.events, felled = v.events.felled as Thing[]
    for (const p of felled) { this.hits[p.kind]++; this.emit('bill', { bill: p.kind, at: { x: p.x, z: p.z } }) }
    if (wall > 1) {
      this.emit('bump', { power: wall })
      if (wall > 3) for (const box of this.stack) box.slide.mess = Math.min(1, box.slide.mess + (wall - 3) * 0.035)
      for (const m of traffic.movers) if (far(m, v.position) < 8) m.leanSpeed += wall * 0.12
    } else if (post > 1 && !felled.length) this.emit('bump', { power: post })
    else if (bump > 0.8) this.emit('bump', { power: bump * 0.5 })
    this.lean(dt, wall)
    if (wall > 5 || felled.some(p => p.kind === 'lamp') || Math.abs(this.sway) > 1) this.knock()

    this.collect()
    if (this.running) this.cooling(dt)
    if (this.done) return
    this.serve(dt)
  }

  private cooling(dt: number) {
    for (const o of this.orders) {
      if (o.state === 'done' || o.heat <= 0) continue
      const rate = o.state === 'aboard' ? this.dropped.some(d => d.box.order === o) ? 1.5 : 1 : 0.5
      o.heat = Math.max(0, o.heat - dt * rate / o.cool)
      if (o.heat) continue
      this.colds++; this.emit('cold', { order: o })
      if (this.colds >= COLD_LIMIT) { this.fail('Three stone cold pizzas. The boss has rung.'); return }
    }
    if (this.clock === undefined) return
    const was = this.clock
    this.clock = Math.max(0, this.clock - dt)
    for (const mark of [30, 10]) if (was > mark && this.clock <= mark) this.emit('warn', { power: mark })
    if (!this.clock) this.fail(this.kind === 'party' ? 'They gave up and went to the pub.' : 'Somebody took a bite. Of the wrong pizza.')
  }

  /** The pile swings like an upside-down pendulum: a corner throws it outwards, and the more there is on it the further it goes. */
  private lean(dt: number, wall: number) {
    const v = this.vehicle, tall = this.onboard < 3 ? 0 : this.onboard / CAPACITY, throwing = clamp(-v.angularVelocity.y * v.signedSpeed, -12, 12)
    this.swaying += (throwing * 1.75 * tall ** 1.2 - this.sway * 11 - this.swaying * 2.6) * dt
    if (wall > 1) this.swaying += Math.sign(this.sway || 1) * Math.min(5, wall) * 0.5 * tall
    this.sway += this.swaying * dt
    if (Math.abs(this.sway) > 0.7 && this.warned < 0) { this.warned = 3; this.emit('wobble') }
  }
  /** Whatever can be done where the truck has pulled up. */
  private serve(dt: number) {
    const v = this.vehicle
    if (this.dropped.length) { this.busy = false; return }
    // The office party is loaded without being asked, one box after another.
    const waiting = this.kind === 'party' ? this.orders.find(o => o.state === 'ready') : undefined
    if (waiting) {
      if (!this.busy && !this.atCounter) return
      if (!this.busy) { this.busy = true; this.wait = 0.4 }
      if ((this.wait -= dt) > 0) return
      this.wait = 0.16
      const box = waiting.boxes[this.onboard]
      this.stack.push(box); v.setBoxes(this.onboard); this.emit('load', { box, order: waiting, slot: this.onboard - 1 })
      if (this.onboard < waiting.boxes.length) return
      waiting.state = 'aboard'; this.busy = false; this.emit('full', { order: waiting })
      return
    }
    // Somewhere with something for you, or something of yours?
    const theirs = this.orders.find(o => o.state === 'aboard' && this.near(bayOf(address(o.to))))
    const wrong = this.orders.find(o => o.state === 'wrong' && this.near(bayOf(address(o.at!))))
    if (!theirs && !wrong) {
      this.busy = false
      // Pulled up outside somebody who isn't expecting anything.
      if (v.speed < 0.3 && this.onboard && this.told < 0 && this.orders.some(o => o.state === 'aboard')) {
        const here = tileAt(v.position.x, v.position.z), door = ADDRESS_BY_BAY.get(here.join())
        if (door && !this.orders.some(o => o.to === door)) { this.told = 6; this.emit('notours', { number: door }) }
      }
      return
    }
    if (!this.busy) { this.busy = true; this.wait = 0.55; return }
    if ((this.wait -= dt) > 0) return
    this.busy = false
    if (theirs) this.deliver(theirs)
    if (wrong) { this.add(wrong); this.emit('collect', { order: wrong, number: wrong.at }) }
    if (this.orders.every(o => o.state === 'done')) this.finish()
  }
  /** The customer lifts the lid. */
  private deliver(order: Order) {
    const n = order.boxes.length, even = order.boxes.reduce((sum, b) => sum + spread(b.slide), 0) / n, heat = order.heat, fell = order.boxes.some(b => b.fell)
    const mean = order.boxes.reduce((s, b) => ({ x: s.x + b.slide.x / n, z: s.z + b.slide.z / n, mess: s.mess + b.slide.mess / n }), fresh())
    const warm = Math.min(1, heat * 1.6), price = order.kind === 'party' ? PARTY_PRICE * PARTY : PRICE
    const tip = Math.round(price * even ** 1.5 * (0.25 + 0.75 * warm) * (fell ? 0.6 : 1))
    const word = verdict(even), pick = (list: string[]) => list[Math.floor(this.rand() * list.length)]
    const said = !heat ? pick(COLD) : fell && even < 0.85 ? DROPPED : (word === 'lopsided' || word === 'ruined') && this.rand() < 0.5 ? SIDE[side(mean)] : pick(SAID[word])
    const result: Result = { to: order.to, even, heat, tip, verdict: word, said, slide: mean, spoiled: even < 0.5 || !heat, boxes: n }
    this.remove(order); order.state = 'done'
    this.tips += tip; this.results.push(result)
    this.emit('deliver', { order, result, number: order.to })
  }
  private collect() {
    const v = this.vehicle, f = v.forward
    for (const d of [...this.dropped]) {
      if (d.age < LAND || this.onboard === CAPACITY) continue
      const dx = d.x - v.position.x, dz = d.z - v.position.z
      if (Math.abs(dx * f.x + dz * f.z) > TUNING.halfLength + 0.9 || Math.abs(dx * f.z - dz * f.x) > TUNING.halfWidth + 0.9) continue
      this.dropped.splice(this.dropped.indexOf(d), 1)
      this.stack.push(d.box); v.setBoxes(this.onboard)
      this.emit('pickup', { loose: d, box: d.box, order: d.box.order, slot: this.onboard - 1 })
    }
  }
  /** Throws the top box on to a clear spot near by. It never comes down quite as it went up. */
  private knock() {
    if (this.grace > 0 || !this.onboard || this.busy) return
    const { x, z } = this.vehicle.position, box = this.stack.pop()!, slot = this.onboard
    this.vehicle.setBoxes(this.onboard)
    const spot = this.world.clearNear(x, z, 7, p => !this.dropped.some(d => far(d, p) < 3) && this.traffic.movers.every(m => apart(p.x, p.z, p.x, p.z, m.wall) > 4.2))
    const loose: Loose = { ...spot, id: ++this.ids, age: 0, from: { x, z }, box }
    box.fell = true; box.slide.mess = Math.min(1, box.slide.mess + 0.25)
    this.dropped.push(loose)
    this.grace = 1.2; this.lost++; this.swaying *= 0.2; this.sway *= 0.5
    this.emit('knock', { loose, box, order: box.order, slot })
  }
  /** Puts the truck back in the middle of the nearest clear spot, facing a way it can go. */
  recover(yaw = this.vehicle.yaw || 0) {
    const v = this.vehicle, x = Number.isFinite(v.position.x) ? v.position.x : bayOf(PIZZERIA).x, z = Number.isFinite(v.position.z) ? v.position.z : bayOf(PIZZERIA).z
    const p = this.world.clearNear(x, z, 0, q => this.traffic.movers.every(m => apart(q.x, q.z, q.x, q.z, m.wall) > 4.2))
    const turn = (a: number) => Math.abs(angle(a - yaw)), ways = exits(tileAt(p.x, p.z)).map(headingOf)
    v.reset(p.x, p.z, ways.reduce((a, b) => turn(b) < turn(a) ? b : a, ways[0] ?? 0))
    this.toppled = this.sway = this.swaying = 0; this.pull = { x: 0, z: 0 }
  }
}
