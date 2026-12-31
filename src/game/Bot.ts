import { bayOf, address, DIRS, PIZZERIA, TILE } from '../world/County'
import { angle, apart, clamp } from '../world/Ground'
import { byRoad, centre, dirOf, exits, LANE, lane, route, tileAt } from '../world/World'
import type { Point, Tile } from '../world/World'
import type { Order, Shift } from './Shift'
import { CAPACITY } from './Vehicle'
import type { DriveInput } from './Vehicle'

const WIDE = 1.2
/** The bot takes this many of a dinner rush at a time. */
const LOADS = 4

const orderings = <T>(list: T[]): T[][] => list.length < 2 ? [list] : list.flatMap((v, i) => orderings(list.filter((_, j) => j !== i)).map(rest => [v, ...rest]))
/** The best order to deliver these in from here: nothing late if it can be helped, then the shortest way round. */
export function plan(from: Point, orders: Order[]) {
  let best = orders, least = Infinity
  for (const way of orderings(orders)) {
    let at = from, time = 0, cost = 0
    for (const o of way) {
      const p = bayOf(address(o.to))
      time += byRoad(at, p) / 7 + 2; at = p
      cost += Math.max(0, time - o.heat * o.cool * 0.6) * 20
    }
    if (cost + time < least) { least = cost + time; best = way }
  }
  return best
}

/** Drives a shift smoothly, and never touches the horn. It proves every shift can be finished, sets the par times and drives behind the title screen. */
export class Bot {
  private line: Point[] = []
  private corners: Point[] = []
  private goal = ''
  private route: Order[] = []
  private i = 0
  private slow = 0
  private back = 0
  private steer = 0
  private shift: Shift
  constructor(shift: Shift) { this.shift = shift }

  /** Where to go next. In a dinner rush it has to work that out for itself, as the player does. */
  private next() {
    const s = this.shift, goals = s.goals, from = s.vehicle.position
    if (s.dropped.length) return goals[0]
    if (s.kind === 'rush') {
      const aboard = s.orders.filter(o => o.state === 'aboard')
      if (s.atCounter && !aboard.length) {
        for (const o of plan(from, s.orders.filter(o => o.state === 'ready')).slice(0, LOADS)) s.toggle(o.id)
        this.route = plan(from, s.orders.filter(o => o.state === 'aboard'))
      }
      const order = this.route.find(o => o.state === 'aboard' && s.orders.includes(o))
      if (order) return { ...bayOf(address(order.to)), kind: 'home' as const, number: order.to }
      return goals.find(g => g.kind === 'counter') ?? { ...bayOf(PIZZERIA), kind: 'counter' as const, number: 0 }
    }
    return [...goals].sort((a, b) => byRoad(from, a) - byRoad(from, b))[0]
  }

  private drive(target: Point, stop: boolean) {
    const { vehicle: v } = this.shift, facing = dirOf(v.yaw)
    // From the next tile if it is too late to turn in this one.
    let from = tileAt(v.position.x, v.position.z)
    const [x, z] = DIRS[facing]
    for (let d = 5 - v.speed * 0.9; d < 0 && exits(from).includes(facing); d += TILE) from = [from[0] + x, from[1] + z]
    const to = tileAt(target.x, target.z), states: [Tile, number][] = route(from, to, facing) ?? route(from, to, exits(from)[0] ?? 0) ?? []
    this.line = lane(states, LANE); this.i = 0
    states.forEach(([, into], i) => { // swing wide round a left turn, to miss the corner
      const out = states[i + 1]?.[1]
      if (out === (into + 3) % 4) for (let k = -2; k < 8; k++) { const p = this.line[i * 6 + k], w = WIDE * Math.sin(Math.PI * (k + 2.5) / 10); if (p) { p.x += (DIRS[into][0] - DIRS[out][0]) * w; p.z += (DIRS[into][1] - DIRS[out][1]) * w } }
    })
    if (stop) this.line = [...this.line.filter(p => Math.hypot(p.x - target.x, p.z - target.z) > 6), target]
    this.corners = states.flatMap(([t, into], i) => (i < states.length - 1 ? states[i + 1][1] !== into : !exits(t).includes(into)) ? [centre(t)] : []) // or a wall
  }

  input(dt: number): DriveInput {
    const s = this.shift, { vehicle: v, world } = s, p = v.position, target = this.next()
    if (!target) return { steer: 0, throttle: 0, brake: 0, handbrake: 1 }
    const stop = target.kind !== 'box', goal = `${target.kind}${target.x},${target.z}`
    const from = (q: Point) => Math.hypot(q.x - p.x, q.z - p.z)
    if (goal !== this.goal || !this.line.length || from(this.line[this.i]) > 9) { this.goal = goal; this.drive(target, stop) }
    while (this.i < this.line.length - 1 && from(this.line[this.i + 1]) <= from(this.line[this.i])) this.i++
    if (this.i >= this.line.length - 1 && !stop) this.drive(target, stop)
    let k = this.i
    const look = 4.4 + v.speed * 0.3
    while (k < this.line.length - 1 && from(this.line[k]) < look) k++
    const aim = this.line[k] ?? target, yaw = v.yaw, error = from(aim) < 1.5 ? 0 : angle(Math.atan2(aim.x - p.x, aim.z - p.z) - yaw) // positive to the left
    let want = 11.5
    const gently = 1 - 0.28 * s.onboard / CAPACITY // round corners, with a tall load
    for (const c of this.corners) {
      const ahead = (c.x - p.x) * Math.sin(yaw) + (c.z - p.z) * Math.cos(yaw)
      if (ahead > -3 && from(c) < 40) want = Math.min(want, Math.sqrt((4 * gently) ** 2 + 4 * Math.max(0, from(c) - 7)))
    }
    if (Math.abs(error) > 0.55) want = Math.min(want, 4 * gently)
    if (stop && from(target) < 26) want = Math.min(want, from(target) < 2.4 || s.busy ? 0 : Math.sqrt(4 * Math.max(0.35, from(target) - 1.8)))
    // Anything in the way within braking distance?
    let blocked = false
    // Ease off past anything close ahead, in case it is about to pull across.
    for (const m of s.traffic.movers) {
      const dx = m.x - p.x, dz = m.z - p.z, on = dx * Math.sin(yaw) + dz * Math.cos(yaw), side = Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw))
      if (on > 0 && on < 24 && side < 6) want = Math.min(want, 6 + Math.max(0, on - 14) * 0.5)
    }
    for (let j = this.i, d = 0; j < this.line.length - 1 && d < 8 + v.speed * 2; j++) {
      const q = this.line[j]; d = from(q)
      if (d > 3 && world.movers.some(w => apart(q.x, q.z, q.x, q.z, w) < 1.7)) { want = Math.min(want, Math.sqrt(5 * Math.max(0, d - 7))); blocked = d < 9; break }
    }
    // Stuck against something: back up for a moment with the wheels turned the other way.
    this.slow = v.speed < 0.4 && s.running && !s.busy && want > (blocked ? -1 : 0.5) ? this.slow + dt : 0
    if (this.slow > (blocked ? 5 : 1.5)) { this.back = 1.8; this.slow = 0 }
    if (stop && Math.abs(error) > 1.1 && from(target) < 7 && from(target) > 2.4 && this.back <= 0) this.back = 1.2 // too close to turn in to it
    const wheel = clamp(-error * 2.2, -1, 1)
    this.steer += clamp(wheel - this.steer, -5 * dt, 5 * dt)
    if ((this.back -= dt) > 0) return { steer: Math.sign(error), throttle: 0, brake: 0.6, handbrake: 0 }
    const speed = v.signedSpeed, still = !want && speed < 0.4
    return { steer: this.steer, throttle: speed < want ? clamp((want - speed) * 0.5, 0.15, 0.6) : 0, brake: !want && !still ? 0.45 : speed > want + 0.4 ? clamp((speed - want) * (blocked ? 0.4 : 0.16), 0.08, blocked ? 0.8 : 0.28) : 0, handbrake: still ? 1 : 0 }
  }
}
