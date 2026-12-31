import { address, bayOf, streetAt, numbersOn } from '../world/County'
import { drawChart } from '../world/Chart'
import { tileAt } from '../world/World'
import { icons } from '../game/icons'
import type { Control, Input } from '../game/Input'
import { BILLS, SHIFTS } from '../game/Shift'
import type { Bill, Box, Result, Shift } from '../game/Shift'
import { loadBest, loadSteering, saveSteering } from '../game/Storage'
import type { Best, Steering } from '../game/Storage'
import { PRINTS } from '../models'
import { LOGO } from './logo'
import { drawPizza } from './pizza'

export const clockTime = (s: number) => { const t = Math.floor(s * 10 + 1e-6); return `${Math.floor(t / 600)}:${String(Math.floor(t / 10) % 60).padStart(2, '0')}.${t % 10}` }
const countdown = (s: number) => `${Math.floor(Math.ceil(s) / 60)}:${String(Math.ceil(s) % 60).padStart(2, '0')}`
const pounds = (n: number) => `£${n.toLocaleString('en-GB')}`
export const billed = (b: Bill) => `${BILLS[b].why}: −${pounds(BILLS[b].cost)}`
/** ?unlock opens every shift. Never saved. */
export const unlocked = (i: number) => i === 0 || new URLSearchParams(globalThis.location?.search).has('unlock') || !!loadBest(SHIFTS[i - 1].id)
const BREAKS = ['Tea break', 'Water break', 'Sheltering', 'Waiting for the tide', 'Mince pie']
const print = (shift: Shift, id: number) => '#' + PRINTS[shift.orders.findIndex(o => o.id === id) % PRINTS.length].toString(16).padStart(6, '0')
export interface Actions { start(i: number): void; resume(): void; restart(): void; menu(): void; pause(): void; mute(): void; preview(i: number): void; map(): void; ticket(id: number): void; all(): void }

const starRow = (stars: boolean[]) => `<span class="stars" aria-label="${stars.filter(Boolean).length} of 3 stars">${stars.map(s => `<i class="${s ? 'on' : ''}">${icons.star}</i>`).join('')}</span>`
const pad = (control: Control, label: string, icon: string, text = '') => `<button class="pad ${control}" data-control="${control}" aria-label="${label}">${icon}${text && `<span>${text}</span>`}</button>`

export class UI {
  readonly root = document.createElement('div')
  private $ = <T extends HTMLElement>(s: string) => this.root.querySelector<T>(s)!
  private clock = ''
  private key = ''
  private street = ''
  private ids: number[] = []
  private toastTimer = 0
  private lidTimer = 0
  private drawn = 0
  private steering: Steering = loadSteering()

  private actions: Actions
  constructor(parent: HTMLElement, input: Input, actions: Actions, signal: AbortSignal) {
    this.actions = actions
    this.root.className = 'ui'
    this.root.innerHTML = `
      <section class="title" aria-label="Title screen">
        <div class="lockup">${LOGO}</div>
        <div class="levels"></div>
        <p class="keys"><span><kbd>← → ↑ ↓</kbd> or <kbd>WASD</kbd> Drive</span><span><kbd>1–6</kbd> Load a box</span><span><kbd>N</kbd> Map</span><span><kbd>Space</kbd> Handbrake</span><span><kbd>H</kbd> Horn</span><span><kbd>R</kbd> Reset</span></p>
        <button class="link howto">How to play</button>
      </section>
      <section class="hud" aria-label="Shift">
        <div class="card time"><b>0:00.0</b><span class="tips">£0</span><span class="bill"></span></div>
        <div class="order">
          <div class="card clock"><span></span><b></b></div>
          <div class="tickets" aria-label="Order tickets"></div>
          <p class="hint"></p>
        </div>
        <figure class="peek" aria-label="Inside the next box"><canvas width="240" height="240"></canvas><figcaption></figcaption><span class="front">front</span></figure>
        <button class="sign" aria-label="Open the map"></button>
        <button class="mini" aria-label="Open the map"><canvas width="264" height="156"></canvas></button>
        <div class="toast" role="status" aria-live="polite"></div>
        <div class="lid" role="status"><canvas width="240" height="240"></canvas><div><b></b><p></p><small></small></div></div>
      </section>
      <nav class="tools" aria-label="Game controls"><button class="map" aria-label="Map">${icons.map}</button><button class="mute"></button><button class="pause" aria-label="Pause">${icons.pause}</button></nav>
      <div class="touch-controls">
        <div class="steer">${pad('left', 'Steer left', icons.left)}${pad('right', 'Steer right', icons.right)}</div>
        <div class="stick" aria-label="Thumbstick: push the way you want to go"><i></i></div>
        <div class="pedals">${pad('handbrake', 'Handbrake', icons.handbrake)}${pad('brake', 'Brake and reverse', icons.down, 'Brake')}${pad('throttle', 'Drive', icons.up, 'Drive')}</div>
        ${pad('reset', 'Reset the truck', icons.reset)}
      </div>
      <section class="sheet paused" aria-label="Paused" hidden><div>
        <h2></h2>
        <button class="big resume">${icons.play} Carry on</button>
        <button class="big plain restart">${icons.reset} Restart shift</button>
        <fieldset class="steering"><legend>Steering</legend>${(['buttons', 'stick'] as const).map(s => `<label><input type="radio" name="steering" value="${s}"><span>${s === 'stick' ? 'Thumbstick' : 'Buttons'}</span></label>`).join('')}</fieldset>
        <button class="link howto">How to play</button>
        <button class="link menu">Clock off</button>
      </div></section>
      <section class="sheet chart" aria-label="Map of the county" hidden><div>
        <div class="scroll"><canvas></canvas></div>
        <button class="big closemap">${icons.play} Back to the road</button>
      </div></section>
      <section class="sheet results" aria-label="Results" hidden><div>
        <h2></h2>
        <p class="why"></p>
        <ol class="won"></ol>
        <ul class="lids"></ul>
        <dl></dl>
        <button class="big next"></button>
        <button class="big plain restart">${icons.reset} Work it again</button>
        <button class="link menu">Clock off</button>
      </div></section>
      <section class="sheet how" aria-label="How to play" hidden><div>
        <h2>How to play</h2>
        <ul>
          <li><b>Dinner rush.</b> Load boxes at the pizzeria, in the order you fancy. Deliver by house number: there is no arrow, but there are street names and a map.</li>
          <li><b>Office party.</b> Twelve boxes, one address, not long. Swing the tower and it comes down.</li>
          <li><b>Wrong order.</b> Two homes have each other’s pizza. Swap them before somebody takes a bite.</li>
          <li><b>The toppings slide.</b> Turn left and they drift right, brake hard and they pile up at the front. Drive smoothly and they stay. Swerve the other way to slide them back.</li>
          <li><b>Three stars:</b> finish, beat the par time, and lose or spoil nothing.</li>
        </ul>
        <button class="big got">Got it</button>
      </div></section>`
    parent.append(this.root)
    this.root.querySelectorAll<HTMLElement>('[data-control]').forEach(el => input.bind(el, el.dataset.control as Control))
    input.bindStick(this.$('.stick'))
    const on = (s: string, f: () => void) => this.root.querySelectorAll(s).forEach(el => el.addEventListener('click', f))
    on('.resume', actions.resume); on('.map', actions.map); on('.closemap', actions.map); on('.sign', actions.map); on('.mini', actions.map)
    on('.howto', () => { this.$('.how').hidden = false; this.$('.how .got').focus({ preventScroll: true }) }); on('.got', () => { this.$('.how').hidden = true }); on('.restart', actions.restart); on('.menu', actions.menu); on('.pause', actions.pause); on('.mute', actions.mute)
    this.root.querySelectorAll<HTMLInputElement>('[name=steering]').forEach(el => { el.checked = el.value === this.steering; el.addEventListener('change', () => { this.steering = el.value as Steering; saveSteering(this.steering); this.applySteering() }) })
    this.applySteering()
    const touch = () => document.body.classList.add('touch')
    if (matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).get('touch') === '1') touch()
    addEventListener('touchstart', touch, { once: true, passive: true })
    this.root.addEventListener('contextmenu', e => e.preventDefault())
    // Number keys load a ticket, and Enter loads the lot.
    addEventListener('keydown', e => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || document.body.dataset.screen !== 'playing') return
      const n = Number(e.code.replace(/^(Digit|Numpad)/, ''))
      if (n > 0 && this.ids[n - 1] !== undefined) actions.ticket(this.ids[n - 1])
      else if (e.code === 'Enter') { e.preventDefault(); actions.all() }
    }, { signal })
  }
  private applySteering() { document.body.classList.toggle('sticks', this.steering === 'stick') }

  private screen(name: 'title' | 'playing' | 'paused' | 'chart' | 'results') {
    document.body.dataset.screen = name
    this.$('.paused').hidden = name !== 'paused'; this.$('.results').hidden = name !== 'results'; this.$('.sheet.chart').hidden = name !== 'chart'; this.$('.how').hidden = true
    this.$('.title').inert = name !== 'title'
  }
  title() {
    this.screen('title')
    const list = this.$('.levels')
    list.innerHTML = SHIFTS.map((s, i) => {
      const best = loadBest(s.id), free = unlocked(i)
      return `<button class="level ${s.id}" ${free ? '' : 'disabled'}><b>${s.name}</b><small>${free ? `${s.place} · ${best ? `best ${clockTime(best.time)}` : `beat ${clockTime(s.par)}`}` : `Finish ${SHIFTS[i - 1].name} first`}</small>${free ? starRow(best?.stars ?? [false, false, false]) : `<span class="lock">${icons.lock}</span>`}</button>`
    }).join('')
    list.querySelectorAll('button').forEach((el, i) => {
      el.addEventListener('click', () => this.actions.start(i))
      if (!el.disabled) for (const type of ['pointerenter', 'focus']) el.addEventListener(type, () => this.actions.preview(i))
    })
  }
  play(shift: Shift) { this.key = ''; this.street = ''; this.drawn = 0; this.update(shift); this.screen('playing'); if (document.activeElement instanceof HTMLElement) document.activeElement.blur() }
  /** A new shift: nothing left over from the last. */
  fresh() { this.toast(''); clearTimeout(this.lidTimer); this.$('.lid').classList.remove('show') }
  pause(index: number) { this.$('.paused h2').textContent = BREAKS[index]; this.screen('paused'); this.$('.resume').focus({ preventScroll: true }) }
  chart(shift: Shift) {
    this.screen('chart')
    const scroll = this.$('.chart .scroll'), canvas = scroll.querySelector('canvas')!, ratio = Math.min(2, devicePixelRatio)
    const t = Math.max(17, Math.floor(Math.min(scroll.clientWidth / 44, (innerHeight - 140) / 26))), v = shift.vehicle
    canvas.width = 44 * t * ratio; canvas.height = 26 * t * ratio; canvas.style.width = `${44 * t}px`
    drawChart(canvas, t * ratio, true, { x: v.position.x, z: v.position.z, yaw: v.yaw })
    scroll.scrollTo(v.position.x * t / 10 - scroll.clientWidth / 2, v.position.z * t / 10 - scroll.clientHeight / 2)
    this.$('.closemap').focus({ preventScroll: true })
  }
  results(index: number, shift: Shift, stars: boolean[], best: Best | null, record: boolean, onStar: (i: number) => void) {
    this.screen('results')
    const def = shift.def, failed = !!shift.failed, next = !failed && index + 1 < SHIFTS.length, el = this.$('.results')
    el.querySelector('h2')!.textContent = failed ? 'Shift over' : stars.every(Boolean) && !shift.owed ? 'Chef’s kiss!' : 'All delivered!'
    el.querySelector('.why')!.textContent = shift.failed
    el.querySelector('.won')!.innerHTML = ['Delivered', `Under ${clockTime(def.par)}`, 'Nothing spoiled'].map((t, i) => `<li class="${stars[i] ? 'on' : ''}" style="--i:${i}"><i>${icons.star}</i>${t}</li>`).join('')
    const lids = el.querySelector('.lids')!
    lids.innerHTML = shift.results.map(r => `<li><canvas width="112" height="112"></canvas><span>No. ${r.to}</span><b>${pounds(r.tip)}</b></li>`).join('')
    lids.querySelectorAll('canvas').forEach((c, i) => drawPizza(c, shift.results[i].slide))
    el.querySelector('dl')!.innerHTML = [
      ['Time', `${clockTime(shift.time)}${record ? ' <mark>New best</mark>' : ''}`], ...(!best || record || best.time === shift.time ? [] : [['Best', clockTime(best.time)]]),
      ['Tips', pounds(shift.tips)], ...(best && best.tips > shift.tips ? [['Most tips', pounds(best.tips)]] : []), ['Boxes dropped', shift.lost],
      ...(Object.keys(BILLS) as Bill[]).filter(b => shift.hits[b]).map(b => [BILLS[b].why, `${shift.hits[b]} hit${shift.hits[b] > 1 ? 's' : ''} · ${pounds(shift.hits[b] * BILLS[b].cost)}`]),
    ].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')
    const button = el.querySelector<HTMLButtonElement>('.next')!
    button.hidden = !next
    button.innerHTML = next ? `${icons.play} ${SHIFTS[index + 1].name}` : ''
    button.onclick = () => this.actions.start(index + 1)
    stars.forEach((s, i) => { if (s) setTimeout(() => { if (document.body.dataset.screen === 'results') onStar(i) }, 350 + i * 260) })
    el.querySelector<HTMLElement>(next ? '.next' : '.restart')!.focus({ preventScroll: true })
  }
  /** The customer lifts the lid. */
  lid(r: Result) {
    const el = this.$('.lid')
    drawPizza(el.querySelector('canvas')!, r.slide, r.heat)
    el.querySelector('b')!.textContent = r.tip ? `+${pounds(r.tip)} tip` : 'No tip'
    el.querySelector('p')!.textContent = r.said
    el.querySelector('small')!.textContent = `${r.boxes > 1 ? `${r.boxes} boxes, ` : ''}${Math.round(r.even * 100)}% spread · ${r.heat > 0.6 ? 'piping hot' : r.heat > 0.25 ? 'warm' : r.heat ? 'lukewarm' : 'stone cold'}`
    el.className = `lid ${r.verdict}`; void el.offsetWidth; el.classList.add('show')
    clearTimeout(this.lidTimer); this.lidTimer = window.setTimeout(() => el.classList.remove('show'), 4200)
  }
  muted(on: boolean) { const b = this.$('.mute'); b.innerHTML = on ? icons.muted : icons.sound; b.setAttribute('aria-label', on ? 'Unmute' : 'Mute') }
  toast(text: string, warn = false) {
    const el = this.$('.toast')
    clearTimeout(this.toastTimer)
    el.className = 'toast'; void el.offsetWidth
    el.textContent = text; if (!text) return
    el.classList.add('show'); el.classList.toggle('warn', warn)
    this.toastTimer = window.setTimeout(() => el.classList.remove('show'), 2600)
  }
  /** Called every frame; only touches the page when something has changed. */
  update(shift: Shift) {
    const time = clockTime(shift.time)
    if (time !== this.clock) this.$('.time b').textContent = this.clock = time
    const tips = pounds(shift.tips), bill = [shift.lost && `${shift.lost} dropped`, shift.owed && `−${pounds(shift.owed)}`].filter(Boolean).join(' · ')
    if (this.$('.tips').textContent !== tips) this.$('.tips').textContent = tips
    if (this.$('.bill').textContent !== bill) this.$('.bill').textContent = bill
    this.tickets(shift)
    const card = this.$('.card.clock'), left = shift.clock
    card.hidden = left === undefined
    if (left !== undefined) {
      card.querySelector('span')!.textContent = shift.kind === 'party' ? 'They leave in' : 'First bite in'
      card.querySelector('b')!.textContent = countdown(left)
      card.classList.toggle('low', left < 15)
    }
    const v = shift.vehicle, street = streetAt(...tileAt(v.position.x, v.position.z))
    if (street !== this.street) {
      this.street = street
      const numbers = numbersOn(street)
      this.$('.sign').innerHTML = street && `<b>${street}</b>${numbers && `<small>${numbers.includes(' ') ? 'Nos.' : 'No.'} ${numbers}</small>`}`
    }
    // The box in the corner, and the little map, a few times a second.
    const now = performance.now()
    if (now - this.drawn < 90) return
    this.drawn = now
    const box: Box | undefined = shift.peek, peek = this.$('.peek')
    peek.classList.toggle('empty', !box)
    if (box) {
      drawPizza(peek.querySelector('canvas')!, box.slide, box.order.heat)
      peek.querySelector('figcaption')!.textContent = box.order.kind === 'party' ? `${shift.onboard} boxes` : `No. ${box.order.to}`
      peek.style.setProperty('--print', print(shift, box.order.id))
    }
    peek.classList.toggle('wobble', Math.abs(shift.sway) > 0.6)
    const mini = this.$<HTMLButtonElement>('.mini')
    mini.hidden = shift.kind !== 'rush'
    if (!mini.hidden) drawChart(mini.querySelector('canvas')!, 6, false, { x: v.position.x, z: v.position.z, yaw: v.yaw })
  }
  private tickets(shift: Shift) {
    const loose = new Set(shift.dropped.map(d => d.box.order.id))
    const key = `${shift.job} ${shift.atCounter} ${shift.peek?.order.id} ${shift.orders.map(o => `${o.id}${o.state}${loose.has(o.id)}`)}`
    const list = this.$('.tickets')
    if (key !== this.key) {
      this.key = key
      this.ids = shift.orders.map(o => o.id)
      list.innerHTML = shift.orders.map((o, i) => {
        const a = address(o.to), b = bayOf(a), street = streetAt(...tileAt(b.x, b.z))
        const state = loose.has(o.id) ? 'On the road!' : o.state === 'done' ? 'Done' : o.state === 'aboard' ? shift.kind === 'party' ? '12 boxes' : 'Aboard' : o.state === 'wrong' ? `At No. ${o.at}` : shift.kind === 'rush' ? 'Load' : 'Loading'
        return `<button class="ticket ${o.state}${shift.peek?.order === o ? ' peeked' : ''}${shift.atCounter && o.state === 'ready' && shift.kind === 'rush' ? ' can' : ''}" data-id="${o.id}" style="--print:${print(shift, o.id)}" aria-label="Order ${i + 1}: number ${o.to}, ${a.place ?? street}. ${state}"><b>${o.to}</b><small>${a.place ?? street}</small><span class="heat"><i></i></span><em>${state}</em></button>`
      }).join('')
      list.querySelectorAll<HTMLButtonElement>('button').forEach(el => el.addEventListener('click', () => { this.actions.ticket(Number(el.dataset.id)); el.blur() }))
      this.$('.hint').textContent = shift.kind === 'rush' && shift.atCounter && shift.orders.some(o => o.state === 'ready') ? 'Tap tickets to load, then drive off' : shift.dropped.length ? 'Drive over the box to pick it up' : ''
    }
    list.querySelectorAll<HTMLElement>('.ticket').forEach((el, i) => {
      const o = shift.orders[i], heat = el.querySelector<HTMLElement>('i')!
      heat.style.width = `${Math.round(o.heat * 100)}%`
      el.classList.toggle('cooling', o.heat < 0.45); el.classList.toggle('cold', !o.heat)
    })
  }
}
