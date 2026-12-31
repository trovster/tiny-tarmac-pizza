import { Color, Mesh, PlaneGeometry, ShaderMaterial } from 'three'
import { at, COLS, DIRS, ROWS, TILE } from './County'
import { shade } from './Shapes'
import type { Colour, Grid } from './Shapes'
import type { Tile } from './World'

// The quays, the beach and the sea, from Harbour Run's Scenery.ts.
type XZ = [number, number]
const QUAY = 0xb3aa9b, WET = 0x5c6a73, STONE = 0x8d8478, SAND = 0xd9bf8c, DARK = 0x26272d, STEEL = 0x8f949c
export const WATER = -1.7 // the tide is low
const OUT = 5
const tileOf = (g: Grid, [c, r]: Tile) => g.at(c * TILE, r * TILE)

export function beach(g: Grid, t: Tile, rand: () => number) {
  const b = tileOf(g, t)
  b.quad(shade(SAND, 0.98 + rand() * 0.04), TILE, TILE, 0, 0)
  for (let i = 0; i < 9; i++) b.quad(shade(SAND, 0.88 + rand() * 0.2), 1 + rand() * 3, 0.16 + rand() * 0.2, (rand() - 0.5) * 7, (rand() - 0.5) * 9, 0.005 + i * 0.0006, rand() * 0.3)
  for (let i = 0; i < 4; i++) b.disc([0xf6efe0, 0xe9b9a4, 0xa99a86][i % 3], 0.1 + rand() * 0.12, (rand() - 0.5) * 9, (rand() - 0.5) * 9, 0.02, 6)
  if (rand() < 0.6) { // a towel, with a pair of flip-flops
    const c = [0xdf5a4a, 0x2f8f96, 0xf0b43c][Math.floor(rand() * 3)], x = (rand() - 0.5) * 5, z = (rand() - 0.5) * 5
    for (let i = 0; i < 6; i++) b.quad(i % 2 ? 0xfff6e4 : c, 1.5, 0.5, x, z - 1.25 + i * 0.5, 0.02)
    for (const s of [0, 0.32]) b.quad(0x3b86d8, 0.18, 0.42, x + 1.1 + s, z + 0.6, 0.02, s)
  }
  if (rand() < 0.5) { const x = (rand() - 0.5) * 7, z = (rand() - 0.5) * 7; b.poly(0xe98a5a, Array.from({ length: 10 }, (_, i): XZ => { const a = i * Math.PI / 5, r = i % 2 ? 0.16 : 0.42; return [Math.cos(a) * r, Math.sin(a) * r] }), { x, y: 0.02, z }) } // starfish
}
/** Big worn slabs, with a stain here and there. */
export function quay(g: Grid, t: Tile, rand: () => number) {
  const b = tileOf(g, t)
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) b.quad(shade(QUAY, 0.94 + rand() * 0.11), 5, 2.5, -2.5 + j * 5, -3.75 + i * 2.5)
  for (let i = 0; i < 4; i++) b.quad(shade(QUAY, 0.78), TILE, 0.08, 0, -5 + i * 2.5, 0.004).quad(shade(QUAY, 0.78), 0.08, 2.5, i % 2 ? 2.4 : 0, -3.75 + i * 2.5, 0.004).quad(shade(QUAY, 0.78), 0.08, 2.5, i % 2 ? -2.6 : -5, -3.75 + i * 2.5, 0.004)
  if (rand() < 0.35) { const x = (rand() - 0.5) * 6, z = (rand() - 0.5) * 6, r = 0.4 + rand() * 0.8; b.disc(shade(QUAY, 0.84), r, x, z, 0.006, 9).disc(shade(QUAY, 0.74), r * 0.5, x + 0.2, z, 0.007, 8) }
}
/** The same, sluiced down and green at the edges: darker, with puddles that hold the sky. This is where the truck slides. */
export function wet(g: Grid, t: Tile, rand: () => number) {
  const b = tileOf(g, t)
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) b.quad(shade(WET, 0.92 + rand() * 0.14), 5, 2.5, -2.5 + j * 5, -3.75 + i * 2.5)
  for (let i = 0; i < 4; i++) b.quad(shade(WET, 0.74), TILE, 0.08, 0, -5 + i * 2.5, 0.004)
  const blot = (colour: Colour, r: number, x: number, z: number, y: number, a0: number) => { const n = 22; b.poly(colour, Array.from({ length: n }, (_, i): XZ => { const a = i / n * Math.PI * 2, k = r * (0.85 + 0.16 * Math.sin(a * 2 + a0) + 0.07 * Math.sin(a * 3 + a0)); return [Math.cos(a) * k * 1.7, Math.sin(a) * k] }), { x, y, z }) }
  for (let i = 0; i < 3; i++) {
    const x = (rand() - 0.5) * 5, z = -3 + i * 2.8 + rand() - 0.5, r = 0.6 + rand() * 0.6, y = 0.008 + i * 0.004, a = rand() * 6
    blot(0x4c5a64, r * 1.14, x, z, y, a); blot(0x6f929f, r, x, z, y + 0.001, a); b.quad(0xa9cbd6, r * 1.3, 0.1, x - r * 0.3, z - r * 0.3, y + 0.002).quad(0xd9eef4, r * 0.6, 0.08, x + r * 0.5, z - r * 0.02, y + 0.002)
  }
}
/** The quay carries on over the river: slabs on a deck, with a red rail on the sides where the river comes and goes. */
export function bridge({ solid }: { solid: Grid }, t: Tile, rand: () => number) {
  const b = tileOf(solid, t), [c, r] = t
  const wide = 17, tint = at(c + 1, r) === 'w' ? WET : QUAY // the banks too
  b.box(shade(tint, 0.78), wide, 0.05, TILE)
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) b.box(shade(tint, 0.94 + rand() * 0.11), wide / 3 - 0.08, 0.07, 2.42, { x: (j - 1) * wide / 3, z: -3.75 + i * 2.5 })
  for (const s of [-1, 1]) if (at(c, r + s) === 'r') {
    b.box(0xb8483c, wide, 0.22, 0.3, { y: 0.95, z: s * 5 }).box(0xb8483c, wide, 0.14, 0.2, { y: 0.5, z: s * 5 })
    for (let x = -8.3; x < 8.5; x += 16.6 / 7) b.box(shade(0xb8483c, 0.8), 0.34, 1.2, 0.34, { x, z: s * 5 })
  }
}
/** Where the map ends on the sand: a harbour wall, out into the water, with the beach going on behind it. */
export function breakwater({ solid }: { solid: Grid }) {
  for (let r = 20; r < ROWS && (r < 22 || at(-1, r) === 's'); r++) {
    const b = solid.at(0, r * TILE)
    b.box(shade(STONE, r % 2 ? 0.96 : 1.02), 1.1, 1.7, TILE, { x: -5.95 })
    for (let i = 0; i < 4; i++) b.box(shade(0xd9d0bd, i % 2 ? 0.94 : 1.02), 1.5, 0.24, 2.44, { x: -5.95, y: 1.7, z: -3.75 + i * 2.5 }).box(shade(STONE, 0.8), 0.06, 1.7, 0.1, { x: -5.38, z: -5 + i * 2.5 })
  }
}
/** Along the water: a coping stone, a wall down to the tide line, tyres and ladders. Sand slopes in instead. */
export function edging({ ground: g, solid: s, rand }: { ground: Grid; solid: Grid; rand: () => number }) {
  for (let r = 19; r < ROWS + OUT; r++) for (let c = -OUT; c < COLS + OUT; c++) {
    if ('~r=X'.includes(at(c, r))) continue
    DIRS.forEach(([x, z], d) => {
      const n = at(c + x, r + z)
      if (n !== '~') return
      const cx = c * TILE, cz = r * TILE, along = d % 2 === 1, b = s.at(cx, cz)
      if (at(c, r) === 's') { // the beach
        const len = 9; for (let i = 0; i < 3; i++) b.box(shade(SAND, [0.97, 0.9, 0.8][i]), along ? TILE : len / 3 + 0.1, 0.2, along ? len / 3 + 0.1 : TILE, { x: x * (5 + len / 6 + i * len / 3), y: -0.38 - i * 0.68, z: z * (5 + len / 6 + i * len / 3), rx: along ? z * 0.225 : 0, rz: along ? 0 : -x * 0.225 })
        return
      }
      b.box(STONE, along ? TILE : 0.8, 3.2, along ? 0.8 : TILE, { x: x * 4.58, y: -3.24, z: z * 4.58 })
      for (const y of [-1.0, -1.9]) b.box(shade(STONE, 0.8), along ? TILE : 0.06, 0.08, along ? 0.06 : TILE, { x: x * 5, y, z: z * 5 })
      b.box(0x5f7a4a, along ? TILE : 0.08, 0.5, along ? 0.08 : TILE, { x: x * 5, y: WATER, z: z * 5 }) // weed
      for (let i = 0; i < 4; i++) { const u = -3.75 + i * 2.5; g.at(cx, cz).quad(shade(0xd9d0bd, 0.92 + rand() * 0.1), along ? 2.42 : 0.62, along ? 0.62 : 2.42, x * 4.69 + (along ? u : 0), z * 4.69 + (along ? 0 : u), 0.03) }
      for (let i = 0; i < 5; i++) g.at(cx, cz).quad(0xe0a92e, along ? 1 : 0.22, along ? 0.22 : 1, x * 4.2 + (along ? -4 + i * 2 : 0), z * 4.2 + (along ? 0 : -4 + i * 2), 0.032)
      if (rand() < 0.6) { const u = (rand() - 0.5) * 7; b.cylinder(DARK, 0.62, 0.34, { x: x * 5 + (along ? u : 0) - (along ? 0 : 0.17) * 1, y: -0.9, z: z * 5 + (along ? 0 : u) - (along ? 0.17 : 0), ...(along ? { rx: Math.PI / 2 } : { rz: -Math.PI / 2 }) }, 12) }
      else { const u = (rand() - 0.5) * 7; for (const o of [-0.3, 0.3]) b.box(STEEL, 0.08, 2.6, 0.08, { x: x * 5.08 + (along ? u + o : 0), y: -2, z: z * 5.08 + (along ? 0 : u + o) }); for (let k = 0; k < 6; k++) b.box(STEEL, along ? 0.6 : 0.08, 0.06, along ? 0.08 : 0.6, { x: x * 5.08 + (along ? u : 0), y: -1.7 + k * 0.36, z: z * 5.08 + (along ? 0 : u) }) }
    })
  }
}

/** The sea: one flat sheet under everything, with ripples and glints that wander across it. Cheap, and it never repeats. */
export function water() {
  const m = new ShaderMaterial({
    uniforms: { time: { value: 0 }, deep: { value: new Color(0x2f7f96) }, shallow: { value: new Color(0x4fa3b0) }, glint: { value: new Color(0xffffff) } },
    vertexShader: 'varying vec2 p; void main() { vec4 w = modelMatrix * vec4(position, 1.0); p = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float time; uniform vec3 deep, shallow, glint; varying vec2 p;
      float wave(vec2 q, float t) { return sin(q.x + sin(q.y * 0.7 + t) * 1.3) * sin(q.y * 1.1 - t * 0.8 + sin(q.x * 0.6 - t * 0.6) * 1.4); }
      void main() {
        float swell = wave(p * 0.09 + 3.0, time * 0.22) * 0.5 + wave(p * 0.23, time * 0.4) * 0.35;
        vec2 q = p * vec2(0.62, 1.5) + vec2(swell * 1.6, time * 0.16);
        float a = wave(q, time * 0.75), b = wave(q * 1.7 + 9.0, -time * 0.6);
        float line = smoothstep(0.07, 0.0, abs(a - b * 0.5 - 0.34)) * smoothstep(-0.25, 0.5, wave(p * 0.13 + 20.0, time * 0.3));
        float spark = smoothstep(0.86, 0.98, wave(p * vec2(1.3, 2.7) + swell * 3.0, time * 1.1)) * smoothstep(0.0, 0.6, swell + 0.25);
        vec3 c = mix(deep, shallow, 0.42 + swell * 0.55) + glint * (line * 0.17 + spark * 0.34);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new Mesh(new PlaneGeometry((COLS + OUT * 4) * TILE, (ROWS - 19 + OUT) * TILE).rotateX(-Math.PI / 2), m)
  mesh.position.set((COLS - 1) * TILE / 2, WATER, (19 + ROWS + OUT) * TILE / 2)
  return mesh
}

