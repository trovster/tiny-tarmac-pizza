import { Group, Mesh, MeshBasicMaterial } from 'three'
import type { BufferGeometry, Object3D } from 'three'
import { box, BOX, DEEP, openBox } from './cargo'
import { CAPACITY, TUNING } from './game/Vehicle'
import type { Vehicle } from './game/Vehicle'
import type { Slide } from './game/Toppings'
import { Batch, shade } from './world/Shapes'
import { CREAM, DARK, GLASS, lamps, paint, solid, STEEL, wheel } from './world/Vehicles'

const RED = 0xdf3b30
/** How far the bed and cab stand above the chassis (m), and the underside of the bed in the body's own frame. */
const RAISE = 0.4, UNDER = 0.85, WHEEL = 0.52
/** The colour printed on each order's box, and on its ticket. */
export const PRINTS = [0xdf3b30, 0x2f8f5b, 0x3b82d6, 0xf2a22c, 0x8456b8, 0x1f9a9a]
/** Where a box sits: the office party in one tower, everything else in two short stacks, filled from the bottom. */
export const place = (i: number, tower: boolean): [number, number, number] => tower ? [0, 1.1 + i * DEEP, -1.2] : [0, 1.1 + (i >> 1) * DEEP * 1.08, i % 2 ? -2.5 : -0.05]
const boxes = new Map<number, BufferGeometry>()
export function boxGeometry(print: number) {
  let g = boxes.get(print)
  if (!g) boxes.set(print, g = box(new Batch(), {}, print).geometry())
  return g
}
export const boxMesh = (print: number) => { const m = new Mesh(boxGeometry(print), paint); m.castShadow = m.receiveShadow = true; return m }
/** The box the customer holds up, lid back, the truck's front away from them. */
export const openMesh = (slide: Slide) => { const m = solid(openBox(new Batch(), {}, { x: -slide.x, z: slide.z })); m.scale.setScalar(1.6 / BOX * 1.4); return m }

export function person(n: number, child = false) {
  const b = new Batch(), gown = [0x8456b8, 0x3b82d6, 0xd8483c, 0x2f8f5b, 0xe98a7a][n % 5], skin = [0xf0c9a8, 0x8a5a3c, 0xd9a47c, 0x6b4430][n % 4], hair = [0x5a3a22, 0xd8d4cc, 0x26272d, 0xc98a3c][(n + 1) % 4]
  b.cylinder(gown, 0.46, 1.2, { y: 0.1 }, 9, 0.3).box(shade(gown, 1.3), 0.12, 1.1, 0.1, { y: 0.15, z: 0.38, rx: -0.12 }).cylinder(CREAM, 0.38, 0.1, { y: 0.72 }, 9).blob(skin, 0.33, { y: 1.62, z: 0.04 }, 2).blob(hair, 0.35, { y: 1.72, z: -0.1, sy: 0.85 }, 1).blob(DARK, 0.05, { x: -0.12, y: 1.68, z: 0.34 }).blob(DARK, 0.05, { x: 0.12, y: 1.68, z: 0.34 })
  for (const s of [-1, 1]) b.box(gown, 0.8, 0.22, 0.24, { x: s * 0.55, y: 1.15, rz: s * (child ? 0.9 : s * 0.35) }).box(0xe98a7a, 0.26, 0.12, 0.44, { x: s * 0.18, y: 0, z: 0.25 })
  if (!child) for (const s of [-1, 1]) b.cylinder(0x4fb0c9, 0.09, 0.3, { x: s * 0.22 - 0.15, y: 1.86, z: -0.06, rz: -Math.PI / 2 }, 7) // curlers
  const m = solid(b), size = child ? 0.95 : 1.3
  m.scale.setScalar(size); return m
}
export class Truck {
  readonly root = new Group()
  private body = new Group()
  private wheels: Object3D[] = []
  private pile = new Group()
  private boxes: Mesh[]
  private beacons: Mesh
  private head: Mesh
  private tail: Mesh
  private spin = 0
  private shown = 0
  constructor() {
    const base = new Batch(), b = new Batch(), head = new Batch(), tail = new Batch(), lift = -0.92
    // Chassis: stays with the wheels while the body sways above it.
    base.box(DARK, 0.3, 0.16, 0.7, { y: 0.45, z: -3.8 }).box(DARK, 1.5, 0.3, 7, { y: 0.45 }).box(DARK, 2.7, 0.34, 0.3, { y: 0.4, z: 3.55 }).box(STEEL, 0.5, 0.45, 1.2, { x: 1.1, y: 0.35, z: 0.2 }).box(STEEL, 0.5, 0.45, 1.2, { x: -1.1, y: 0.35, z: 0.2 })
    // Bed: planks, side rails and a headboard.
    b.box(0x9b3029, 2.9, 0.22, 5.3, { y: 0.85, z: -1.1 })
    for (let i = 0; i < 9; i++) b.box(shade(0x9a7550, 0.9 + (i % 3) * 0.08), 0.29, 0.06, 5.1, { x: -1.24 + i * 0.31, y: 1.06, z: -1.1 })
    for (const s of [-1, 1]) {
      b.box(RED, 0.12, 0.5, 5.3, { x: s * 1.44, y: 1.05, z: -1.1 }).box(shade(RED, 0.72), 0.16, 0.08, 5.3, { x: s * 1.44, y: 1.55, z: -1.1 })
      for (let i = 0; i < 5; i++) b.box(shade(RED, 0.72), 0.17, 0.5, 0.14, { x: s * 1.45, y: 1.05, z: -3.6 + i * 1.25 })
    }
    b.box(RED, 2.9, 0.5, 0.12, { y: 1.05, z: -3.7 }).box(CREAM, 1.6, 0.26, 0.06, { y: 1.16, z: -3.78 })
    b.box(shade(RED, 0.8), 2.9, 1.5, 0.14, { y: 1.05, z: 1.5 })
    // Cab: a fat, round-shouldered box with a big windscreen.
    b.taper(RED, 2.94, 1.15, 2.1, 2.94, 2.1, { y: 0.7, z: 2.68 }).taper(GLASS, 2.84, 0.78, 2.1, 2.5, 1.0, { y: 1.85, z: 2.58 })
    b.taper(0x7fa3b0, 2.3, 0.64, 2.14, 2.06, 1.16, { y: 1.93, z: 2.62 }) // sky in the windscreen
    b.taper(RED, 2.58, 0.24, 1.24, 2.4, 1.02, { y: 2.6, z: 2.42 }).box(CREAM, 0.5, 0.03, 0.96, { y: 2.83, z: 2.42 }).box(CREAM, 2.96, 0.16, 2.12, { y: 1.5, z: 2.68 })
    for (const s of [-1, 1]) {
      b.box(RED, 0.12, 0.85, 0.12, { x: s * 1.32, y: 1.84, z: 3.52, rx: -0.6 }).box(RED, 0.12, 0.85, 0.12, { x: s * 1.3, y: 1.84, z: 1.75 })
      b.box(DARK, 0.4, 0.07, 0.07, { x: s * 1.62, y: 2.1, z: 3.3 }).box(DARK, 0.1, 0.5, 0.34, { x: s * 1.78, y: 1.8, z: 3.3 })
      head.box(0xffffff, 0.5, 0.3, 0.1, { x: s * 1.02, y: 0.98, z: 3.72 })
      tail.box(0xffffff, 0.42, 0.18, 0.08, { x: s * 1.15, y: 0.88, z: -3.78 })
    }
    b.box(DARK, 1.3, 0.42, 0.08, { y: 0.88, z: 3.73 }).cylinder(STEEL, 0.13, 2.1, { x: -1.22, y: 1.1, z: 1.68 }, 8).cylinder(DARK, 0.16, 0.2, { x: -1.22, y: 3.2, z: 1.68 }, 8)
    b.box(DARK, 1.5, 0.08, 0.34, { y: 2.84, z: 2.08 })
    b.box(DARK, 2, RAISE, 6.6, { y: UNDER - RAISE, z: -0.2 }) // the frame, never taller than the bed's floor
    const lights = new Batch()
    for (const s of [-1, 1]) lights.cylinder(0xff9d2e, 0.17, 0.2, { x: s * 0.55, y: 2.92, z: 2.08 }, 8)
    this.beacons = lights.mesh(new MeshBasicMaterial({ vertexColors: true }), false)
    this.head = head.mesh(lamps.head.clone(), false); this.tail = tail.mesh(lamps.tail.clone(), false)
    this.boxes = Array.from({ length: CAPACITY }, () => new Mesh(undefined, paint))
    for (const m of this.boxes) m.castShadow = m.receiveShadow = true
    this.pile.add(...this.boxes)
    this.body.add(solid(b), this.head, this.tail, this.beacons, this.pile)
    const chassis = solid(base), g = wheel(WHEEL, 0.44, CREAM)
    this.wheels = [[-1, TUNING.rearAxle], [1, TUNING.rearAxle], [-1, TUNING.frontAxle], [1, TUNING.frontAxle]].map(([s, z]) => {
      const pivot = new Group(), m = new Mesh(g, paint)
      m.castShadow = true; pivot.add(m); pivot.position.set(s * TUNING.wheelX, 0, z); return pivot
    })
    chassis.position.y = lift; this.body.position.y = lift + RAISE
    this.root.add(chassis, this.body, ...this.wheels)
  }
  /** World position of a place in the pile, for things hopping on and off. */
  slot(i: number, tower: boolean) {
    this.root.updateMatrixWorld()
    return this.body.localToWorld(this.root.position.clone().set(...place(i, tower)))
  }
  /** Headlamps on or off. */
  lights(on: boolean) { (this.head.material as MeshBasicMaterial).color.set(on ? 0xfff2cf : 0x8f8b80) }
  /**
   * The highest a wheel's middle can be drawn: just under the bed as it leans. A hard sway would carry the wheels up through
   * the planks, so past this they sink into the road instead, which can't be seen from above. See "wheels" in tests/sim.test.mjs.
   */
  private ceiling(x: number) {
    const a = this.body.rotation.z, low = x - Math.sign(a) * 0.25 // the edge of the tyre that the bed comes down on
    return this.body.position.y + UNDER * Math.cos(a) + (low + UNDER * Math.sin(a)) * Math.tan(a) - WHEEL - 0.02
  }
  /** load: the print on each box, from the bottom up. sway: how far over the tower is; it falls at 1. */
  update(v: Vehicle, alpha: number, dt: number, load: number[], tower: boolean, time: number, sway = 0) {
    const { position, rotation } = v.interpolated(alpha)
    this.root.position.copy(position); this.root.quaternion.copy(rotation)
    this.body.rotation.z = v.roll - v.lean
    this.shown += (sway + v.lean * 0.4 - this.shown) * Math.min(1, dt * 14)
    this.boxes.forEach((m, i) => {
      m.visible = i < load.length
      if (!m.visible) return
      m.geometry = boxGeometry(load[i])
      const [x, y, z] = place(i, tower), high = tower ? (i / 7) ** 2 : 0
      // The tower is stacked by somebody in a hurry, so that from above it can be seen to be twelve.
      const skew = tower ? 1 : 0
      m.position.set(x + this.shown * high + skew * Math.sin(i * 2.4) * 0.17, y, z + Math.cos(i * 1.7) * (0.05 + skew * 0.22))
      m.rotation.set(0, Math.sin(i * 3.1) * (0.07 + skew * 0.22), -this.shown * high * 0.25)
    })
    this.spin += v.signedSpeed * dt / WHEEL
    this.wheels.forEach((w, i) => {
      w.position.y = Math.min(v.wheels[i].mount.y - v.wheels[i].length + 0.09, this.ceiling(w.position.x))
      w.rotation.set(0, i > 1 ? -v.steerAngle : 0, 0); w.children[0].rotation.x = this.spin
    })
    ;(this.tail.material as MeshBasicMaterial).color.set(v.reversing ? 0xffffff : v.braking ? 0xff4a3a : 0x7a1d1a)
    ;(this.beacons.material as MeshBasicMaterial).color.setScalar(load.length || v.reversing ? 0.55 + 0.6 * Math.max(0, Math.sin(time * 9)) : 0.6)
  }
}
