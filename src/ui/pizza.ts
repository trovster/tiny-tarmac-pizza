import { TOPPINGS } from '../cargo'
import type { Slide } from '../game/Toppings'

const disc = (c: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string) => { c.fillStyle = colour; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill() }

/** An open box from above, the front of the truck at the top: what is in there now, or what the customer sees. */
export function drawPizza(canvas: HTMLCanvasElement, slide: Slide, heat = 0) {
  const c = canvas.getContext('2d')!, w = canvas.width, mid = w / 2, r = w * 0.4
  c.clearRect(0, 0, w, w)
  c.fillStyle = '#c9b48c'; c.fillRect(w * 0.03, w * 0.03, w * 0.94, w * 0.94)
  c.fillStyle = '#f3e8cf'; c.fillRect(w * 0.065, w * 0.065, w * 0.87, w * 0.87)
  // Where it was when it went in.
  disc(c, mid, mid, r, '#c98a42'); disc(c, mid, mid, r * 0.93, '#e0a85c'); disc(c, mid, mid, r * 0.86, '#c8412b')
  disc(c, mid + slide.x * r * 0.14, mid - slide.z * r * 0.14, r * 0.82 * (1 - Math.min(0.2, slide.mess * 0.3)), '#ffd05a')
  TOPPINGS.forEach(([tx, tz, kind], i) => {
    // Knocks scatter them about; sliding takes them all the same way, as far as the crust.
    let u = tx + slide.x * 0.9 + Math.sin(i * 12.9) * slide.mess * 0.7, v = tz + slide.z * 0.9 + Math.cos(i * 7.7) * slide.mess * 0.7
    const far = Math.hypot(u, v) / 0.74, heap = far > 1
    if (heap) { u /= far; v /= far }
    const x = mid + u * r, y = mid - v * r - (heap ? (i % 4) * w * 0.012 : 0)
    c.save(); c.translate(x, y); c.rotate(i)
    if (heap) disc(c, w * 0.008, w * 0.016, r * 0.14, '#0003')
    if (kind === 0) { disc(c, 0, 0, r * 0.15, '#a92e22'); disc(c, 0, 0, r * 0.115, '#d9533f') }
    else if (kind === 1) { c.fillStyle = '#f1e6d2'; c.fillRect(-r * 0.1, -r * 0.07, r * 0.2, r * 0.14); c.fillStyle = '#9b8468'; c.fillRect(-r * 0.025, -r * 0.07, r * 0.05, r * 0.14) }
    else { c.fillStyle = '#4f8f3e'; c.beginPath(); c.ellipse(0, 0, r * 0.12, r * 0.06, 0, 0, Math.PI * 2); c.fill() }
    c.restore()
  })
  // Steam, while it lasts.
  c.strokeStyle = '#fff'; c.lineWidth = w * 0.022; c.lineCap = 'round'
  const t = performance.now() / 500
  for (let i = 0; i < 3; i++) {
    const a = Math.max(0, heat * 3 - i)
    if (!a) continue
    c.globalAlpha = Math.min(0.6, a * 0.6); c.beginPath()
    for (let k = 0; k <= 8; k++) c.lineTo(mid + (i - 1) * r * 0.5 + Math.sin(t + k + i) * w * 0.02, mid + r * 0.2 - k * w * 0.038)
    c.stroke()
  }
  c.globalAlpha = 1
}
