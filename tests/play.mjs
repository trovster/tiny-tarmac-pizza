// Lets the bot play whole shifts and prints how it got on: node tests/play.mjs [shift number]. V=1 lists what happened.
import { modules } from './harness.mjs'
const { server, result: [{ Shift, SHIFTS }, { Bot }] } = await modules(['game/Shift', 'game/Bot'])
const DT = 1 / 120, only = process.argv[2]
for (const def of only ? [SHIFTS[only - 1]] : SHIFTS) {
  const shift = new Shift(def), bot = new Bot(shift), n = {}
  let worst = 0, sway = 0
  for (let t = 0; t < 600 && !shift.done; t += DT) {
    shift.step(DT, bot.input(DT)); sway = Math.max(sway, Math.abs(shift.sway))
    worst = Math.max(worst, Math.hypot(shift.push.x, shift.push.z))
    for (const e of shift.events.splice(0)) {
      n[e.type] = (n[e.type] ?? 0) + 1
      if (process.env.V && !['honk', 'load', 'bump'].includes(e.type) || process.env.V === '2') console.log(shift.time.toFixed(1), e.type, e.bill ?? e.number ?? e.power?.toFixed(1) ?? '', e.result ? `${e.result.verdict} ${(e.result.even * 100).toFixed(0)}% heat ${(e.result.heat * 100).toFixed(0)}% £${e.result.tip}` : '', `${e.at.x.toFixed(0)},${e.at.z.toFixed(0)}`, shift.clock?.toFixed(0) ?? '')
    }
  }
  const { x, z } = shift.vehicle.position, r = shift.results
  console.log(def.name.padEnd(19), shift.done && !shift.failed ? 'done ' : shift.failed || `STUCK at ${x.toFixed(0)},${z.toFixed(0)} for ${JSON.stringify(shift.goals[0])}`, `${shift.time.toFixed(1)}s of ${def.par}`, `even ${r.map(r => (r.even * 100).toFixed(0)).join(' ')}`, `tips £${shift.tips}`, `spoiled ${shift.spoiled}`, `lost ${shift.lost}`, `owed £${shift.owed}`, `push ${worst.toFixed(1)}`, `sway ${sway.toFixed(2)}`, `bumps ${n.bump ?? 0}`)
}
await server.close()
