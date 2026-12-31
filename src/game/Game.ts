import { Group, Mesh, MeshBasicMaterial, Scene, Vector3, WebGLRenderer } from 'three'
import { Haptics } from '../Haptics'
import { boxMesh, openMesh, person, PRINTS, Truck } from '../models'
import { dispose, Scenery } from '../world/Scenery'
import { address, bayOf, DIRS, doorOf, PIZZERIA } from '../world/County'
import { Batch } from '../world/Shapes'
import { Light } from '../world/Light'
import { TrafficModel, vehicleMood } from '../world/Vehicles'
import { billed, UI, unlocked } from '../ui/UI'
import { Bot } from './Bot'
import { Overhead } from './Camera'
import { headlights, Puffs, SkidMarks } from './Effects'
import { Input } from './Input'
import { MOODS } from './Mood'
import { BAY, SHIFTS, Shift } from './Shift'
import type { Box, ShiftEvent, ShiftId } from './Shift'
import { Sound } from './Sound'
import { loadBest, loadMuted, saveBest, saveMuted } from './Storage'
import { CAPACITY } from './Vehicle'

const STEP = 1 / 120, WHITE = 0xfff6e4, YELLOW = 0xffbe3d, INK = 0x24262c, DUST = 0xd8cdb8, RED = 0xdf3b30
/** Milliseconds on, off, on… for a phone that can be felt. */
const FEEL = { load: [30, 30], bump: [90, 40, 60, 40], crash: [300, 50, 140, 60, 90, 70, 50], happy: [40, 60, 40, 60, 120, 40], glum: [200, 100] }
const MOTES = [0xc98a42, 0xffd05a, 0xc8412b]

interface Flight { mesh: Mesh; from: Vector3; to: () => Vector3; age: number; length: number; height: number; spin: number; done: () => void }
interface Customer { root: Group; age: number; even: number }

/** A dashed ring on the road, with a dark edge so it shows on anything. */
function ring(radius: number, colour: number) {
  const g = new Batch(), n = Math.round(radius * 3) * 2, r = (a: number, d: number): [number, number] => [Math.cos(a) * d, Math.sin(a) * d]
  for (const [tint, grow, y] of [[INK, 0.1, 0], [colour, 0, 0.012]]) for (let i = 0; i < n; i += 2) {
    const e = grow / radius, a = i / n * Math.PI * 2 - e, b = (i + 1.3) / n * Math.PI * 2 + e
    g.poly(tint, [r(a, radius - 0.42 - grow), r(b, radius - 0.42 - grow), r(b, radius + grow), r(a, radius + grow)], { y })
  }
  return new Mesh(g.geometry(), new MeshBasicMaterial({ vertexColors: true }))
}

/** The arrow round the truck, the marker over where to go, and whatever is lying about. A dinner rush gets no arrow: only the pizzeria is marked. */
class Pointers {
  readonly root = new Group()
  private arrow = new Group()
  private marker = new Group()
  /** One for each place there is something to do: the counter, and every door there is a pizza on board for. */
  private rings = Array.from({ length: 7 }, () => ring(BAY, WHITE))
  private tint = new MeshBasicMaterial({ color: WHITE, depthTest: false, transparent: true })
  private loose = new Map<number, Group>()
  constructor() {
    const arrow = (grow: number): [number, number][] => [[0, 1.5 + grow * 1.5], [1.25 + grow * 1.3, -0.35 - grow * 0.4], [0.5 + grow, -0.35 - grow * 0.4], [0.5 + grow, -1.2 - grow], [-0.5 - grow, -1.2 - grow], [-0.5 - grow, -0.35 - grow * 0.4], [-1.25 - grow * 1.3, -0.35 - grow * 0.4]]
    const dark = new MeshBasicMaterial({ color: INK, depthTest: false, transparent: true })
    const outline = new Mesh(new Batch().poly(INK, arrow(0.24)).geometry(), dark), face = new Mesh(new Batch().poly(WHITE, arrow(0)).geometry(), this.tint)
    outline.renderOrder = 20; face.renderOrder = 21
    this.arrow.add(outline, face)
    const cone = new Mesh(new Batch().cone(WHITE, 1, 1.5, { y: 1.5, rx: Math.PI }, 4).geometry(), this.tint), shell = new Mesh(new Batch().cone(INK, 1.32, 1.95, { y: 1.72, rx: Math.PI }, 4).geometry(), dark)
    shell.renderOrder = 18; cone.renderOrder = 19
    this.marker.add(shell, cone)
    this.root.add(this.arrow, this.marker, ...this.rings)
  }
  update(run: Shift, truck: Vector3, time: number, visible: boolean) {
    const t = run.target ?? (run.dropped.length || !run.orders.some(o => o.state === 'aboard') || run.orders.some(o => o.state === 'ready') && run.atCounter ? run.goals[0] : undefined)
    const show = visible && !!t && !run.done
    this.marker.visible = show && !run.busy && t!.kind !== 'box' && Math.hypot(t!.x - truck.x, t!.z - truck.z) > 7
    this.arrow.visible = show && !!run.target && Math.hypot(t!.x - truck.x, t!.z - truck.z) > 16
    const stops = visible && !run.done ? run.goals.filter(g => g.kind !== 'box') : []
    this.rings.forEach((r, i) => {
      const g = stops[i]
      r.visible = !!g
      if (g) { r.position.set(g.x, 0.16, g.z); r.rotation.y = -time * 0.4; r.scale.setScalar(1 + Math.sin(time * 5) * 0.03); r.material.color.set(g.kind === 'home' ? 0xffc85a : 0xffffff) }
    })
    if (t) {
      const distance = Math.hypot(t.x - truck.x, t.z - truck.z) || 1, dx = (t.x - truck.x) / distance, dz = (t.z - truck.z) / distance
      this.tint.color.set(t.kind === 'counter' || t.kind === 'box' || t.kind === 'collect' ? WHITE : YELLOW)
      this.arrow.position.set(truck.x + dx * 6.4, 4 + run.onboard * 0.3, truck.z + dz * 6.4)
      this.arrow.rotation.y = Math.atan2(dx, dz); this.arrow.scale.setScalar(1.05 + Math.sin(time * 6) * 0.06)
      this.marker.position.set(t.x, (t.kind === 'box' ? 2 : 4.4) + Math.abs(Math.sin(time * 4)) * 0.9, t.z); this.marker.rotation.y = time * 2
    }
    for (const [id, m] of this.loose) if (!run.dropped.some(b => b.id === id)) { m.removeFromParent(); this.loose.delete(id) }
    for (const d of run.dropped) {
      let m = this.loose.get(d.id)
      if (!m) {
        m = new Group(); m.add(boxMesh(PRINTS[run.orders.indexOf(d.box.order)] ?? RED), ring(2.2, WHITE))
        this.loose.set(d.id, m); this.root.add(m)
      }
      m.visible = d.age > 0.9
      m.position.set(d.x, 0.05, d.z); m.children[0].rotation.y = d.id * 1.3; m.children[1].rotation.y = -time
    }
  }
  clear() { for (const m of this.loose.values()) m.removeFromParent(); this.loose.clear() }
}

type Mode = 'title' | 'playing' | 'paused' | 'chart' | 'results'

export class Game {
  readonly renderer: WebGLRenderer
  readonly input = new Input()
  readonly ui: UI
  run!: Shift
  mode: Mode = 'title'
  private scene = new Scene()
  private view = new Overhead()
  private light: Light
  private scenery?: Scenery
  private truck = new Truck()
  private beams = headlights()
  private pointers = new Pointers()
  private skids = new SkidMarks()
  private puffs = new Puffs()
  private flights: Flight[] = []
  private customers: Customer[] = []
  private traffic: TrafficModel[] = []
  private haptics: Haptics
  private sound?: Sound
  private muted = loadMuted()
  private bot?: Bot
  private index = 0
  private shown = 0
  private accumulator = 0
  private last = 0
  private time = 0
  private ending = 0
  private ratio = Math.min(devicePixelRatio, 2)
  private slow = 0
  private controller = new AbortController()
  private canvas: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement, parent: HTMLElement) {
    this.canvas = canvas
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.light = new Light(this.scene, this.renderer)
    this.scene.add(this.truck.root, this.pointers.root, this.beams, this.skids.mesh, this.puffs.mesh)
    const { signal } = this.controller
    this.ui = new UI(parent, this.input, {
      start: i => this.start(i), resume: () => this.pause(), restart: () => this.start(this.index), menu: () => this.title(), pause: () => this.pause(), mute: () => this.mute(), preview: i => this.mood(SHIFTS[i].id),
      map: () => this.map(), ticket: id => { if (this.mode === 'playing') this.run.toggle(id) }, all: () => { if (this.mode === 'playing') for (const o of this.run.orders) if (o.state === 'ready' && this.run.kind === 'rush') this.run.toggle(o.id) },
    }, signal)
    this.ui.muted(this.muted)
    this.haptics = new Haptics(...this.ui.root.querySelectorAll<HTMLElement>('.pad, .stick'))
    this.ui.root.querySelectorAll<HTMLElement>('.big, .tools button').forEach(b => this.haptics.button(b))
    const sizer = new ResizeObserver(() => this.resize())
    sizer.observe(canvas); signal.addEventListener('abort', () => sizer.disconnect())
    addEventListener('blur', () => { if (this.mode === 'playing') this.pause() }, { signal })
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.mode === 'playing') this.pause() }, { signal })
    // Tapping the road sounds the horn.
    canvas.addEventListener('pointerdown', e => { if (this.mode === 'playing') this.input.press('horn', 'tap' + e.pointerId) }, { signal })
    for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const) canvas.addEventListener(type, e => this.input.release('horn', 'tap' + e.pointerId), { signal })
    // Sound needs a tap or key press first, which ?shift= skips.
    const wake = () => { if (this.mode === 'playing') this.wake() }
    addEventListener('pointerdown', wake, { signal }); addEventListener('keydown', wake, { signal })
    this.title()
    this.resize()
    this.renderer.setAnimationLoop(() => this.frame())
  }
  private resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight
    if (!w || !h) return
    this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(w, h, false)
    this.view.resize(w, h); this.view.update(this.run.vehicle, this.run.vehicle.position, 0, this.aside, true)
    this.draw()
  }
  private get aside() { return this.mode === 'title' ? this.canvas.clientWidth > this.canvas.clientHeight ? 0.2 : 0.0001 : 0 }
  private wake() {
    try { this.sound ??= new Sound(this.muted); this.sound.setActive(true) } catch { /* sound is optional */ }
  }
  /** The truck's headlamps. They come on by themselves after dark, and L switches them. */
  private lights(on: boolean) { this.beams.visible = on; this.truck.lights(on) }
  private mood(id: ShiftId) {
    const { light, weather } = MOODS[id]
    this.light.set(light); this.scenery?.mood(light, weather); vehicleMood(light.glow)
    document.body.dataset.mood = id
    this.lights(light.glow > 0.3)
    this.beams.material.opacity = id === 'christmas' ? 0.4 : 0.85 // snow is bright already
  }
  private load(run: Shift) {
    this.run = run
    if (this.scenery) { this.scenery.root.removeFromParent(); dispose(this.scenery.root) }
    this.scenery = new Scenery(run.world)
    for (const t of this.traffic) t.root.removeFromParent()
    this.traffic = []
    this.scene.add(this.scenery.root)
    this.flights.forEach(f => f.mesh.removeFromParent()); this.flights = []
    for (const c of this.customers) c.root.removeFromParent(); this.customers = []
    this.pointers.clear(); this.skids.clear(); this.ui.fresh()
    this.shown = run.onboard; this.accumulator = 0; this.ending = 0; this.last = performance.now()
    this.input.clear(); this.haptics.stop()
    this.mood(run.def.id)
  }
  title() { this.mode = 'title'; this.sound?.setActive(false); this.demo(); this.ui.title() }
  /** The bot drives the latest shift behind the title, over and over. */
  private demo() {
    const i = Math.max(0, SHIFTS.findLastIndex((_, i) => unlocked(i)))
    this.load(new Shift(SHIFTS[i])); this.bot = new Bot(this.run)
    for (let t = 0; t < 40 && !(this.run.onboard && this.run.vehicle.speed > 6); t += STEP) this.run.step(STEP, this.bot.input(STEP)) // start with something on board, and on the move
    this.run.events = []; this.shown = this.run.onboard
    this.view.update(this.run.vehicle, this.run.vehicle.position, 0, this.aside, true)
  }
  start(i: number) {
    this.mode = 'playing'; this.index = i; this.bot = undefined
    this.wake(); this.sound?.play('tap')
    this.load(new Shift(SHIFTS[i])); this.ui.play(this.run)
    this.view.update(this.run.vehicle, this.run.vehicle.position, 0, 0, true)
    this.later(0.5)
  }
  pause() {
    if (this.mode === 'playing') { this.mode = 'paused'; this.ui.pause(this.index); this.sound?.setActive(false); this.haptics.stop() }
    else if (this.mode === 'paused' || this.mode === 'chart') this.resume()
    this.input.clear()
  }
  private resume() { this.mode = 'playing'; this.ui.play(this.run); this.sound?.setActive(true); this.last = performance.now() }
  /** The map of the county. The clocks stop while you look. */
  map() {
    if (this.mode === 'playing') { this.mode = 'chart'; this.ui.chart(this.run); this.sound?.setActive(false); this.haptics.stop() }
    else if (this.mode === 'chart') this.resume()
    this.input.clear()
  }
  private mute() { this.muted = !this.muted; saveMuted(this.muted); this.sound?.setMuted(this.muted); this.ui.muted(this.muted) }
  /** Says what the job is. */
  private brief() {
    const { kind, orders } = this.run
    this.ui.toast(kind === 'rush' ? `Dinner rush: ${orders.length} orders. Load up at Dough & Behold` : kind === 'party' ? `Office party at ${address(orders[0].to).place ?? `No. ${orders[0].to}`}. Twelve boxes!` : `Wrong order! Nos. ${orders[0].to} and ${orders[1].to} have each other’s`)
  }
  /** Gives the last thing that was said time to be read before the next job. */
  private later(seconds: number) { const s = this.run, job = s.job; setTimeout(() => { if (this.run === s && s.job === job && this.mode === 'playing' && !s.done) this.brief() }, seconds * 1000) }
  private finish() {
    const s = this.run, { def, time, tips } = s, ok = !s.failed
    const stars = [ok, ok && time <= def.par, ok && !s.lost && !s.spoiled]
    const saved = ok ? saveBest(def.id, time, stars, tips) : { best: loadBest(def.id), record: false }
    this.mode = 'results'
    this.ui.results(this.index, s, stars, saved.best, saved.record, i => this.sound?.play('star', i))
    this.input.clear(); this.haptics.stop()
  }

  private fly(print: number, from: Vector3, to: () => Vector3, length: number, height: number, done: () => void = () => {}, spin = 0) {
    const mesh = boxMesh(print); mesh.position.copy(from); this.scene.add(mesh)
    this.flights.push({ mesh, from, to, age: 0, length, height, spin, done })
  }
  private react(e: ShiftEvent) {
    const s = this.run, quiet = this.mode === 'title', { x, z } = e.at, near = Math.max(0, 1 - Math.hypot(x - s.vehicle.position.x, z - s.vehicle.position.z) / 70)
    const say = (text: string, warn = false) => { if (!quiet) this.ui.toast(text, warn) }, sound = (...a: Parameters<Sound['play']>) => { if (!quiet) this.sound?.play(...a) }
    const feel = (p: number[]) => { if (!quiet) this.haptics.play(p) }
    const tower = e.order?.kind === 'party', print = PRINTS[Math.max(0, s.orders.indexOf(e.order!))]
    const lands = (slot: number) => () => { this.shown = Math.max(this.shown, Math.min(slot + 1, s.onboard)) }
    const door = (n: number) => { const p = doorOf(address(n)); return new Vector3(p.x, 0, p.z) }
    switch (e.type) {
      case 'load': case 'collect': {
        if (e.type === 'collect') { say(`Got it. Now No. ${e.order!.to}`); break }
        const from = e.order!.kind === 'swap' ? door(e.order!.at!) : new Vector3(PIZZERIA.col * 10, 0, PIZZERIA.row * 10 + 4)
        from.y = 1.4
        this.fly(print, from, () => this.truck.slot(e.slot!, tower), 0.32, 2.5 + e.slot! * 0.1, lands(e.slot!))
        sound('load', e.slot! % 8); feel(FEEL.load); break
      }
      case 'full': say('All twelve. Gently does it'); break
      case 'unload': this.shown = Math.min(this.shown, s.onboard); sound('tap'); break
      case 'pickup': {
        const slot = e.slot!
        this.fly(print, new Vector3(e.loose!.x, 0.2, e.loose!.z), () => this.truck.slot(slot, tower), 0.34, 2.6, lands(slot))
        this.puffs.burst(e.loose!.x, 0.6, e.loose!.z, [YELLOW, WHITE], 8, 0.2, 5); sound('load', 6); break
      }
      case 'deliver': {
        const r = e.result!, n = r.to, a = address(n), to = door(n)
        this.shown = s.onboard
        this.fly(print, this.truck.slot(0, false), () => to.clone().setY(1.6), 0.5, 3)
        const root = new Group(), who = person(n), open = openMesh(r.slide)
        const [u, v] = DIRS[a.face]
        who.position.set(to.x - u * 0.3, 0, to.z - v * 0.3); open.position.set(to.x + u * 1.3, 1.5, to.z + v * 1.3)
        who.rotation.y = Math.atan2(u, v); open.rotation.x = 0.25
        root.add(who, open); this.scene.add(root); this.customers.push({ root, age: 0, even: r.even })
        if (!quiet) this.ui.lid(r)
        if (r.verdict === 'perfect' || r.verdict === 'good') { this.puffs.burst(to.x, 2.4, to.z, [YELLOW, WHITE, RED], 18, 0.2, 6); sound('happy'); feel(FEEL.happy) }
        else { this.puffs.burst(to.x, 2.4, to.z, MOTES, 10, 0.18, 3); sound('glum'); feel(FEEL.glum) }
        break
      }
      case 'job': this.later(3.5); break
      case 'notours': say(`No. ${e.number} didn’t order anything`, true); sound('wrong'); break
      case 'cold': say(`No. ${e.order!.to}’s pizza has gone stone cold`, true); sound('wrong'); break
      case 'warn': say(s.kind === 'party' ? `${e.power} seconds, or they’re off to the pub` : `${e.power} seconds before somebody bites`, true); sound('warn'); break
      case 'wobble': say('Steady! The tower’s going', true); sound('wobble'); break
      case 'knock': {
        this.shown = Math.min(this.shown, s.onboard)
        const d = e.loose!
        this.fly(print, this.truck.slot(e.slot! - 1, tower), () => new Vector3(d.x, 0.1, d.z), 0.9, 5, () => { this.puffs.burst(d.x, 0.3, d.z, MOTES, 12, 0.24, 5); sound('land') }, 9)
        sound('knock'); feel(FEEL.crash); if (!quiet) this.view.shake(0.8)
        say('A box has gone over the side! Go back for it', true); break
      }
      case 'bump': sound('bump', e.power, near); if (e.power! > 2) { feel(FEEL.bump); if (!quiet) this.view.shake(e.power! * 0.09) } break
      case 'honk': sound('honk', 1, near); break
      case 'bill':
        this.puffs.burst(x, 1, z, e.bill === 'lamp' ? [0x8f949c, 0xffe3a6] : e.bill === 'gnome' ? [RED, 0x3f7fc1, WHITE] : e.bill === 'bin' ? [0x37a058, 0x3d4a44, WHITE] : e.bill === 'cactus' ? [0x3f8f4e, 0x74b98a] : [0xf07a22, WHITE], e.bill === 'cone' ? 6 : 16, 0.22, 6)
        sound(e.bill === 'lamp' ? 'felled' : 'knock'); feel(FEEL.bump); if (!quiet) this.view.shake(e.bill === 'cone' ? 0.15 : 0.5)
        say(billed(e.bill!), true); break
      case 'done': this.puffs.burst(x, 2, z, [YELLOW, WHITE, 0x4fb0c9, RED], 40, 0.28, 11); sound('done'); this.ending = 3.2; break
      case 'fail': say(s.failed, true); sound('fail'); this.ending = 2.6; break
    }
  }

  private frame() {
    const now = performance.now(), raw = (now - this.last) / 1000, dt = Math.min(0.1, raw)
    this.last = now
    if (this.input.consume('mute')) this.mute()
    if (this.input.consume('map')) this.map()
    if (this.input.consume('pause')) this.pause()
    if (this.mode === 'paused' || this.mode === 'chart' || document.hidden) return
    if (this.input.consume('lights') && this.mode === 'playing') { this.lights(!this.beams.visible); this.sound?.play('tap') }
    if (this.input.consume('reset') && this.mode === 'playing') { this.run.recover(); this.view.update(this.run.vehicle, this.run.vehicle.position, 0, 0, true) }
    const s = this.run, v = s.vehicle
    this.time += dt; this.accumulator += dt
    while (this.accumulator >= STEP) {
      this.input.update(STEP, v.yaw)
      s.step(STEP, this.bot ? this.bot.input(STEP) : this.input)
      this.accumulator -= STEP
    }
    for (const e of s.events.splice(0)) this.react(e)

    const at = this.truck.root.position
    this.truck.update(v, this.accumulator / STEP, dt, s.stack.slice(0, this.shown).map((b: Box) => PRINTS[b.order.kind === 'party' ? b.id % 3 ? 0 : 1 : s.orders.indexOf(b.order)]), s.kind === 'party', this.time, s.sway)
    this.beams.position.set(at.x, 0, at.z); this.beams.rotation.y = v.yaw
    this.scenery!.update(dt, this.view.focus, this.view.reach)
    s.traffic.movers.forEach((m, i) => {
      if (!this.traffic[i]) this.scene.add((this.traffic[i] = new TrafficModel(m)).root)
      this.traffic[i].update(m, dt)
    })
    this.skids.update(v)
    this.smoke(dt)
    this.puffs.update(dt)
    this.fliers(dt)
    this.view.update(v, at, dt, this.aside)
    this.pointers.update(s, at, this.time, this.mode === 'playing')
    if (this.mode === 'playing') {
      this.sound?.update(v, this.input.throttle, this.input.isHeld('horn'), Math.abs(s.sway))
      this.ui.update(s)
      if (s.done && (this.ending -= dt) <= 0) this.finish()
    } else this.sound?.update(v, 0, false, 0)
    if (this.mode === 'title' && s.done && (this.ending -= dt) <= 0) this.demo()
    this.draw()
    this.adapt(raw)
  }
  /** Boxes in the air, and customers on their doorsteps: hopping if it was good, shaking if it wasn't. */
  private fliers(dt: number) {
    const landed: Flight[] = []
    this.flights = this.flights.filter(f => {
      f.age += dt
      const t = Math.min(1, f.age / f.length)
      f.mesh.position.lerpVectors(f.from, f.to(), t); f.mesh.position.y += Math.sin(Math.PI * t) * f.height
      f.mesh.rotation.set(f.spin * t * 0.7, f.spin * t, 0)
      if (t < 1) return true
      f.mesh.removeFromParent(); landed.push(f); return false
    })
    for (const f of landed) f.done()
    this.customers = this.customers.filter(c => {
      c.age += dt
      const [who, box] = c.root.children
      if (c.even >= 0.6) who.position.y = Math.abs(Math.sin(c.age * 8)) * 0.7
      else who.position.y = Math.abs(Math.sin(c.age * 3)) * 0.1, who.rotation.z = Math.sin(c.age * 22) * 0.16
      box.position.y = 1.5 + who.position.y * 0.5
      if (c.age < 5) return true
      c.root.removeFromParent(); return false
    })
  }
  private smoke(dt: number) {
    const v = this.run.vehicle, f = v.forward, { x, z } = v.position
    v.wheels.forEach((w, i) => {
      const side = i % 2 ? 1 : -1, grass = w.surface.drag > 1
      if ((w.skid > 0.25 || grass && v.speed > 3) && w.grounded && Math.random() < dt * 20) this.puffs.add(w.point.x, 0.2, w.point.z, grass ? 0x7d6a42 : DUST, 0.25 + Math.random() * 0.3, 0.6, v.velocity.x * 0.18 + side * f.z * 0.6, 0.7, v.velocity.z * 0.18 - side * f.x * 0.6)
    })
    if (Math.random() < dt * (this.input.throttle && this.mode === 'playing' ? 9 : 2.5)) // exhaust, from the stack behind the cab
      this.puffs.add(x + f.x * 1.68 - f.z * 1.22, 3.3, z + f.z * 1.68 + f.x * 1.22, 0x8d8a88, 0.2 + Math.random() * 0.14, 0.7, 0, 1.4, 0)
  }
  private draw() { this.light.follow(this.view.focus, this.view.reach); this.renderer.render(this.scene, this.view.camera) }
  /** Lowers the resolution, a step at a time, if the device can't keep up. */
  private adapt(raw: number) {
    this.slow = raw > 0.2 ? this.slow : this.slow * 0.98 + raw * 0.02
    if (this.slow > 1 / 45 && this.ratio > 1) { this.ratio = Math.max(1, this.ratio - 0.25); this.slow = 1 / 60; this.renderer.setPixelRatio(this.ratio); this.draw() } // not resize(), which makes the camera jump
  }
  /** For development and artwork: puts this many boxes on board. */
  boxes(n: number) {
    const order = this.run.orders[0]
    this.run.stack = Array.from({ length: Math.min(CAPACITY, n) }, (_, i) => ({ ...order.boxes[0], id: 900 + i }))
    this.run.vehicle.setBoxes(n); this.shown = this.run.onboard
  }
  /** For development and artwork: puts the truck on an address's bit of road. */
  visit(n: number) { const p = bayOf(address(n)); this.run.vehicle.reset(p.x, p.z, Math.PI / 2); this.view.update(this.run.vehicle, this.run.vehicle.position, 0, this.aside, true) }
  dispose() { this.controller.abort(); this.renderer.setAnimationLoop(null); this.input.dispose(); this.sound?.dispose(); if (this.scenery) dispose(this.scenery.root); this.renderer.dispose(); this.ui.root.remove() }
}
