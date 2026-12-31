/**
 * The twist: the toppings slide about in their box, pushed by whatever pushes the driver. They stay put while you drive
 * smoothly, go to the outside of a corner and to the front under braking, and come back if you push them the other way.
 */
export interface Slide {
  /** How far everything has slid, up to 1: x towards the driver's right, z towards the front. */
  x: number; z: number
  /** Damage that no amount of swerving puts back: knocks and falls. 0 to 1. */
  mess: number
}
export const fresh = (): Slide => ({ x: 0, z: 0, mess: 0 })
/** A push (m/s²) that the cheese can hold against. Gentle driving stays under it. */
export const GRIP = 3.4
/** How fast they slide for each m/s² over that. */
export const RATE = 0.11

/** x and z are the push felt in the box (m/s²), as for Slide. */
export function push(s: Slide, x: number, z: number, dt: number, grip = GRIP) {
  const force = Math.hypot(x, z)
  if (force <= grip) return
  const k = (force - grip) * RATE * dt / force
  s.x += x * k; s.z += z * k
  const far = Math.hypot(s.x, s.z)
  if (far > 1) { s.x /= far; s.z /= far }
}
/** The push felt in a truck facing `yaw` that is accelerating by (ax, az) on the map. */
export function felt(ax: number, az: number, yaw: number) {
  const fx = Math.sin(yaw), fz = Math.cos(yaw)
  return { x: ax * fz - az * fx, z: -(ax * fx + az * fz) } // the driver's left is (fz, -fx), and a push is the other way from the pull
}
/** How evenly they are still spread, 0 to 1. */
export const spread = (s: Slide) => Math.max(0, 1 - Math.hypot(s.x, s.z) - s.mess)

export type Verdict = 'perfect' | 'good' | 'lopsided' | 'ruined'
export const verdict = (even: number): Verdict => even >= 0.85 ? 'perfect' : even >= 0.6 ? 'good' : even >= 0.35 ? 'lopsided' : 'ruined'
/** Where most of it has ended up. */
export const side = (s: Slide) => Math.abs(s.x) > Math.abs(s.z) ? s.x > 0 ? 'right' : 'left' : s.z > 0 ? 'front' : 'back'
