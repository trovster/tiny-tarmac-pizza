import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { modules } from './harness.mjs'

const { server, result: [C, W, S, T, { Bot }, { Traffic }] } = await modules(['world/County', 'world/World', 'game/Shift', 'game/Toppings', 'game/Bot', 'world/Traffic'])
after(() => server.close())
const DT = 1 / 120, idle = { steer: 0, throttle: 0, brake: 0, handbrake: 0 }
/** A shift of these jobs and nothing else, with nobody about. */
const shift = (...jobs) => new S.Shift({ id: 'opening', name: '', place: '', jobs, traffic: 0, seed: 1, par: 99 })
const place = (s, p) => s.vehicle.reset(p.x, p.z, Math.PI / 2)
const wait = (s, seconds, input = idle) => { for (let t = 0; t < seconds; t += DT) s.step(DT, input) }
const bay = n => C.bayOf(C.address(n))
const events = s => s.events.splice(0).map(e => e.type)

test('map: every address is beside a road and can be driven to, and every house number is its own', () => {
  assert(C.MAP.every(r => r.length === C.COLS) && C.MAP.length === C.ROWS)
  const start = W.tileAt(C.bayOf(C.PIZZERIA).x, C.bayOf(C.PIZZERIA).z)
  assert.equal(new Set(C.ADDRESSES.map(a => a.number)).size, C.ADDRESSES.length)
  for (const a of [...C.ADDRESSES, C.PIZZERIA]) {
    const to = W.tileAt(C.bayOf(a).x, C.bayOf(a).z)
    assert(W.open(...to), `${a.number} isn't on a road`)
    assert(C.streetOf(a), `${a.number} has no street`)
    if (a !== C.PIZZERIA) assert(W.route(start, to, 1), `no way to ${a.number}`)
  }
})
test('map: the shifts between them visit all four places', () => {
  const places = new Set(S.SHIFTS.flatMap(s => s.jobs.flatMap(j => j.to)).map(n => C.regionAt(C.address(n).col, C.address(n).row)))
  assert.deepEqual([...places].sort(), ['desert', 'forest', 'harbour', 'town'])
})

test('toppings: gentle driving leaves them be; a turn, the brakes and a swerve back move them', () => {
  const s = T.fresh(), push = (x, z, t = 1) => { for (let i = 0; i < t / DT; i++) T.push(s, x, z, DT) }
  push(T.GRIP - 0.2, 0, 5); assert.equal(T.spread(s), 1)
  // Heading +z and turning left, the truck is pulled towards +x, and the toppings go to the right.
  const turning = T.felt(6, 0, 0); assert(turning.x > 0 && Math.abs(turning.z) < 1e-9)
  push(turning.x, 0); assert(s.x > 0.2 && T.side(s) === 'right')
  const stays = s.x; push(0, 0, 3); assert.equal(s.x, stays)
  push(-turning.x, 0); assert(Math.abs(s.x) < 0.01, 'the other way should bring them back')
  const braking = T.felt(0, -8, 0); push(braking.x, braking.z); assert(s.z > 0.3 && T.side(s) === 'front')
  push(0, 99, 5); assert(Math.hypot(s.x, s.z) <= 1.0001)
})

test('dinner rush: boxes are only loaded at the pizzeria, there is no arrow, and each one cools', () => {
  const s = shift({ kind: 'rush', to: [9, 22], cool: [100, 50] })
  s.running = true
  assert.equal(s.toggle(s.orders[0].id), false, 'not there yet')
  place(s, C.bayOf(C.PIZZERIA)); wait(s, 0.5)
  for (const o of s.orders) assert(s.toggle(o.id))
  assert.equal(s.onboard, 2); assert.equal(s.target, undefined)
  wait(s, 10)
  assert(s.orders[1].heat < s.orders[0].heat && s.orders[0].heat < 1)
  assert(s.toggle(s.orders[0].id)); assert.equal(s.onboard, 1)
})
test('dinner rush: pulling up at the door delivers, and what the lid shows decides the tip', () => {
  const tips = [0, 0.8].map(slid => {
    const s = shift({ kind: 'rush', to: [9], cool: [100] })
    place(s, C.bayOf(C.PIZZERIA)); wait(s, 0.5); s.toggle(s.orders[0].id)
    s.stack[0].slide.x = slid
    place(s, bay(9)); wait(s, 2)
    assert(s.done && !s.failed)
    assert.equal(s.spoiled, slid ? 1 : 0)
    return s.tips
  })
  assert(tips[0] > tips[1] * 3, `${tips}`)
})
test('dinner rush: the wrong door says so, and three stone cold pizzas end the shift', () => {
  const s = shift({ kind: 'rush', to: [9, 22, 5], cool: [5, 5, 5] })
  place(s, C.bayOf(C.PIZZERIA)); wait(s, 0.5); s.toggle(s.orders[0].id); s.running = true
  place(s, bay(16)); wait(s, 1); assert(events(s).includes('notours'))
  wait(s, 20); assert(s.done && s.failed && s.colds === 3)
})

test('office party: twelve boxes load themselves, and the clock runs out', () => {
  const s = shift({ kind: 'party', to: [12], clock: 20 })
  place(s, C.bayOf(C.PIZZERIA)); wait(s, 4)
  assert.equal(s.onboard, S.PARTY); assert.equal(s.target.number, 12)
  s.running = true; wait(s, 25); assert(s.done && s.failed)
})
test('office party: a tower that is swung about loses a box, which can be picked up again', () => {
  const s = shift({ kind: 'party', to: [12], clock: 200 })
  place(s, C.bayOf(C.PIZZERIA)); wait(s, 4)
  s.sway = 1.2; wait(s, 2)
  assert.equal(s.lost, 1); assert.equal(s.onboard, S.PARTY - 1)
  const d = s.dropped[0]; place(s, d); wait(s, 0.5)
  assert.equal(s.onboard, S.PARTY)
})
test('wrong order: collect both, swap them over, before somebody bites', () => {
  const s = shift({ kind: 'swap', to: [9, 22], clock: 60 })
  const visit = n => { place(s, bay(n)); wait(s, 1.5) }
  visit(22); assert.equal(s.onboard, 1); assert.equal(s.stack[0].order.to, 9)
  visit(9); assert.equal(s.results.length, 1); assert.equal(s.stack[0].order.to, 22)
  visit(22); assert(s.done && !s.failed && s.results.length === 2)
  const late = shift({ kind: 'swap', to: [9, 22], clock: 5 }); late.running = true; wait(late, 6); assert(late.failed)
})

test('the bot gets through every shift inside par, with nothing lost or spoiled, and earns tips', () => {
  for (const def of S.SHIFTS) {
    const s = new S.Shift(def), bot = new Bot(s)
    for (let t = 0; t < def.par + 30 && !s.done; t += DT) { s.step(DT, bot.input(DT)); s.events.length = 0 }
    assert(s.done && !s.failed, `${def.name}: ${s.failed || 'never finished'}`)
    assert(s.time <= def.par, `${def.name}: ${s.time.toFixed(0)}s, par ${def.par}`)
    assert.equal(s.lost + s.spoiled, 0, def.name)
    assert(s.tips > s.results.length * 3, `${def.name}: £${s.tips}`)
  }
})

test('storage: the best time, the most tips and every star ever earned are kept, under this game’s own name', async () => {
  const kept = new Map()
  globalThis.localStorage = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) }
  const { server: other, result: [St] } = await modules(['game/Storage'])
  St.saveBest('opening', 100, [true, true, false], 20)
  const { best, record } = St.saveBest('opening', 120, [true, false, true], 30)
  assert.deepEqual(best, { time: 100, stars: [true, true, true], tips: 30 }); assert.equal(record, false)
  assert([...kept.keys()].every(k => k.startsWith('tt-pizza:')))
  await other.close(); delete globalThis.localStorage
})

test('traffic: a car met nose to nose backs off, however long the truck stands there', () => {
  const traffic = new Traffic(1, 240, 120), [car] = traffic.movers
  const facing = car.path.at(car.s + 12), truck = { position: { x: facing.x, z: facing.z }, yaw: car.yaw + Math.PI, speed: 0 }
  const gap = () => Math.hypot(car.x - facing.x, car.z - facing.z)
  let nearest = Infinity, after = 0
  for (let t = 0; t < 14 * 120; t++) { traffic.step(1 / 120, truck); if (gap() < nearest) { nearest = gap(); after = 0 } after = Math.max(after, gap()) }
  assert(nearest < 10, 'it came up to the truck'); assert(after > nearest + 8, 'and went back')
})
