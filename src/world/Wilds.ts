import { CatmullRomCurve3, Color, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, Quaternion, Vector3 } from 'three'
import { ADDRESSES, at, COLS, DIRS, TILE } from './County'
import { Batch, Grid, shade } from './Shapes'
import type { Colour } from './Shapes'
import { pool } from './Things'
import { centre, open, PROPS, tileAt } from './World'
import type { Point, Prop, Tile } from './World'

// The desert and the forest, from Great Escape's Scenery.ts.
type XZ = [number, number]
export interface Kit { ground: Grid; solid: Grid; glass: Grid; rand: () => number; closed: (c: number, r: number) => boolean }
/** Something that moves: called every frame with the time in seconds, and what the camera is looking at. */
export type Moving = (time: number, focus: Point, reach: number) => void
export const OUT = 5 // tiles of scenery drawn round the edge
export const RIVER = 37
const DIRT = 0x9c7248, SAND = 0xdfb877, HOLLOW = 0xcb9c5e, ROCK = 0xb4643f, EARTH = 0x7a5b3c, GRASS = 0x5f7a3d, WOOD = 0x6d4a33, STONE = 0x8d8f8c
export { GRASS, ROCK, STONE }
/** How far rock and trees stand back from the edge of their tile (m): the truck's square corners reach 0.6 m past the rounded shape that hits things. */
const GAP = 0.7
const isWay = (k: string) => '.:;f='.includes(k)
const houses = new Set(ADDRESSES.map(a => a.row * COLS + a.col))
/** Rock or trees, and nobody living there. */
export const closed = (c: number, r: number) => 'RT'.includes(at(c, r)) && !houses.has(r * COLS + c)

/** Sand that looks blown into dunes and ripples, though the ground is flat: the light is bent as if it had slopes. From Tiny Tarmac 2. */
export function sand() {
  const m = new MeshLambertMaterial()
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { cSand: { value: new Color(SAND) }, cHollow: { value: new Color(HOLLOW) }, cCrest: { value: new Color(0xefcf95) } })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position.xz;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vAt; uniform vec3 cSand, cHollow, cCrest;
      float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      // Long dunes lying across the wind, sharp along the crest.
      float dunes(vec2 p) { vec2 q = vec2(p.x * 0.028 + p.y * 0.012, p.y * 0.058 - p.x * 0.02); float n = noise(q + noise(p * 0.02) * 1.6); return 1.0 - abs(2.0 * n - 1.0); }`)
      .replace('#include <color_fragment>', `
        float dune = dunes(vAt), patchy = noise(vAt * 0.045 + 7.0), windy = smoothstep(0.45, 0.62, noise(vAt * 0.05 + 40.0)) * smoothstep(0.1, 0.5, dune);
        float wave = vAt.y * 4.6 + vAt.x * 1.5 + noise(vAt * 0.32) * 6.0 + noise(vAt * 0.09) * 12.0;
        float steps = floor(patchy * 6.0) / 6.0 * 0.6 + patchy * 0.4; // soft patches with a hint of an edge, to sit with the flat-shaded models
        diffuseColor.rgb = mix(cHollow, cSand, smoothstep(0.08, 0.55, dune * 0.62 + steps * 0.5));
        diffuseColor.rgb = mix(diffuseColor.rgb, cCrest, smoothstep(0.72, 0.98, dune) * 0.6);
        diffuseColor.rgb *= 0.97 + 0.06 * noise(vAt * 1.7) - windy * 0.07 * smoothstep(0.2, 0.9, sin(wave));`)
      .replace('#include <normal_fragment_maps>', `
        vec2 slope = vec2(dunes(vAt + vec2(0.6, 0.0)) - dune, dunes(vAt + vec2(0.0, 0.6)) - dune) * 5.2;
        slope += vec2(0.3, 0.95) * cos(wave) * windy * 0.2;
        normal = normalize((viewMatrix * vec4(normalize(vec3(-slope.x, 1.0, -slope.y)), 0.0)).xyz);`)
  }
  return m
}

/** A loose ring of corners, for pools and patches. */
const blot = (r: number, n: number, rand: () => number, rough = 0.45): XZ[] => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, d = r * (1 - rough / 2 + rand() * rough); return [Math.cos(a) * d, Math.sin(a) * d] })
/** Always the same number, 0 to 1, for a place on the map. */
const fixed = (x: number, z: number) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s) }

/** Dirt road with ruts, over whatever ground it crosses. */
function track(kit: Kit, t: Tile, colour: number) {
  const here = centre(t), b = kit.ground.at(here.x, here.z), { rand } = kit
  b.disc(colour, 4, 0, 0, 0.008, 12)
  for (let d = 0; d < 4; d++) {
    const [dx, dz] = DIRS[d]
    if (!isWay(at(t[0] + dx, t[1] + dz))) continue
    b.quad(colour, dx ? 5 : 7.6, dz ? 5 : 7.6, dx * 2.5, dz * 2.5, 0.01 + d * 0.0005)
    for (const s of [-1.5, 1.5]) b.quad(shade(colour, 0.8), dx ? 5 : 0.55, dz ? 5 : 0.55, dx * 2.5 + (dz ? s : 0), dz * 2.5 + (dx ? s : 0), 0.016)
  }
  if ([[1, 0], [0, 1], [1, 1]].every(([x, z]) => isWay(at(t[0] + x, t[1] + z)))) b.quad(colour, 2.6, 2.6, 5, 5, 0.013) // the middle of four
  for (let i = 0; i < 12; i++) b.disc(shade(colour, 0.75 + rand() * 0.45), 0.08 + rand() * 0.2, (rand() - 0.5) * 8, (rand() - 0.5) * 8, 0.02, 5)
}

/**
 * The outline of a closed tile, going round from +x towards +z. It fills the tile where its neighbours are closed too, and stands
 * `back` metres from the ones that are not. Tiles agree about the corners they share, so a run of them makes one unbroken edge.
 */
function outline({ closed }: Kit, [c, r]: Tile, back: number): XZ[] {
  const points: XZ[] = [], h = TILE / 2
  ;([[1, 1], [-1, 1], [-1, -1], [1, -1]] as const).forEach(([sx, sz], k) => {
    const a = closed(c + sx, r), b = closed(c, r + sz), i = h - back - fixed(c + sx / 2, r + sz / 2) * 0.5
    let pair: XZ[]
    if (a && b) pair = closed(c + sx, r + sz) ? [[h, h]] : [[h, i], [i, h]]
    else pair = a ? [[h, i]] : b ? [[i, h]] : [[i, i - 1.4], [i - 1.4, i]]
    if (sx * sz < 0) pair.reverse()
    points.push(...pair.map(([x, z]): XZ => [x * sx, z * sz]))
    // The middle of the side that comes next: south, west, north, east.
    const [dx, dz] = DIRS[(k + 1) % 4], d = h - back - fixed(c + dx / 2, r + dz / 2) * 0.9, along = (fixed(c + dx, r + dz) - 0.5) * 4
    if (!closed(c + dx, r + dz)) points.push([dx * d + dz * along, dz * d + dx * along])
  })
  return points
}
/** Whether there is a way past on any side of a tile, corners included. */
const beside = ({ closed }: Kit, [c, r]: Tile) => [-1, 0, 1].some(x => [-1, 0, 1].some(z => !closed(c + x, r + z)))
/** Small things go in the corners of a tile, clear of anyone driving through the middle, and of whatever is standing there. */
function nook({ rand }: Kit, at: Point): Point | undefined {
  const x = (rand() < 0.5 ? -1 : 1) * (3.2 + rand() * 1.6), z = (rand() < 0.5 ? -1 : 1) * (3.2 + rand() * 1.6)
  return PROPS.some(p => Math.hypot(p.x - at.x - x, p.z - at.z - z) < p.r + 0.8) ? undefined : { x, z }
}

/** Rock in bands, from the bottom of a cliff to the top. */
const STRATA = [0xa0553a, 0xbf7649, 0xad5f3f, 0xc98553, 0xa65a3c, 0xc47d50], LAYER = 0.85
export function desert(kit: Kit, t: Tile) {
  const k = at(...t), here = centre(t), { rand } = kit, g = kit.ground.at(here.x, here.z), b = kit.solid.at(here.x, here.z)
  if (isWay(k)) return track(kit, t, DIRT)
  if (kit.closed(...t)) { // sandstone, stepping up away from the road
    const edge = beside(kit, t), layers = (edge ? 2 : 3) + Math.floor(rand() * 2.4)
    for (let i = 0; i < layers; i++) b.prism(STRATA[i], outline(kit, t, GAP + i * 0.55), LAYER, { y: i * LAYER }, outline(kit, t, GAP + i * 0.55 + 0.2), shade(STRATA[i + 1], 1.12))
    const y = layers * LAYER
    for (let i = 0; i < 3; i++) g.poly(shade(STRATA[layers], 0.98 + rand() * 0.28), blot(0.4 + rand() * 0.8, 7, rand), { x: (rand() - 0.5) * 3, y: y + 0.01 + i * 0.004, z: (rand() - 0.5) * 3 })
    for (let i = 0; i < 2; i++) { const s = 0.3 + rand() * 0.6; b.blob(rand() < 0.4 ? 0x7f8a4a : shade(ROCK, 0.9 + rand() * 0.3), s, { x: (rand() - 0.5) * 3.4, y: y + s * 0.3, z: (rand() - 0.5) * 3.4, sy: 0.7, ry: rand() * 6 }, 0) }
    if (edge) for (const [x, z] of outline(kit, t, GAP)) { const s = 0.2 + rand() * 0.35; if (rand() < 0.6 && Math.max(Math.abs(x), Math.abs(z)) < 4.9) b.blob(shade(ROCK, 0.8 + rand() * 0.4), s, { x, y: s * 0.3, z, sy: 0.7, ry: rand() * 6 }, 0) }
    return
  }
  if (k !== ',') return // under a house
  if (rand() < 0.5) g.poly(shade(rand() < 0.5 ? HOLLOW : 0xefcf95, 0.95 + rand() * 0.06), blot(1, 12, rand, 0.25).map(([x, z]): XZ => [x * (1 + rand()), z * 0.8]), { x: (rand() - 0.5) * 7, y: 0.003, z: (rand() - 0.5) * 7 })
  for (let i = 0; i < 6; i++) {
    const p = nook(kit, here), what = rand()
    if (!p) continue
    if (what < 0.3) bush(b, [0x8f9a50, 0xa7a35c, 0x7a8a48][i % 3], 0.35 + rand() * 0.35, p, rand)
    else if (what < 0.6) { b.offset = { x: here.x + p.x, z: here.z + p.z }; tuft(b, [0xc9ad6a, 0xb59a55, 0x7a8a48][i % 3], rand); b.offset = here }
    else if (what < 0.68) { const ry = rand() * 6; b.blob(0xf0e6cf, 0.26, { ...p, y: 0.16, sz: 1.4, ry }, 0); for (const s of [-1, 1]) b.cone(0xe2d6bb, 0.08, 0.7, { x: p.x + s * 0.2 * Math.cos(ry), y: 0.24, z: p.z - s * 0.2 * Math.sin(ry), ry, rz: -s * 1.2 }, 5) } // skull
    else for (let j = 0; j < 4; j++) { const s = 0.1 + rand() * 0.25; b.blob(shade(ROCK, 0.8 + rand() * 0.4), s, { x: p.x + (rand() - 0.5) * 1.6, y: s * 0.3, z: p.z + (rand() - 0.5) * 1.6, sy: 0.7, ry: rand() * 6 }, 0) }
  }
}
export function forest(kit: Kit, t: Tile) {
  const k = at(...t), here = centre(t), { rand, closed } = kit, [c, r] = t, col = RIVER, g = kit.ground.at(here.x, here.z), b = kit.solid.at(here.x, here.z)
  if (isWay(k)) {
    track(kit, t, EARTH)
    if (k === '=') { // planks over the water, with rails
      for (let i = 0; i < 16; i++) b.box(shade(0x9a7550, 0.85 + rand() * 0.3), 0.58, 0.05, TILE + 0.6, { x: -4.7 + i * 0.63 })
      for (const s of [-1, 1]) { b.box(WOOD, TILE, 0.18, 0.3, { y: 0.9, z: s * 5.2 }); for (let x = -4.5; x <= 4.5; x += 3) b.box(WOOD, 0.3, 1.1, 0.3, { x, z: s * 5.2 }) }
    }
    // A shallow bed of stones to drive over, with boulders on either side of it.
    if (k === 'f') {
      for (let i = 0; i < 46; i++) g.disc(shade(0x9aa0a0, 0.8 + rand() * 0.4), 0.2 + rand() * 0.35, (rand() - 0.5) * 8, (rand() - 0.5) * 7.5, 0.035 + i * 0.0002, 7)
      for (const s of [-1, 1]) for (let x = -4.4; x < 5; x += 1.45) { const n = 0.7 + rand() * 0.3; b.blob(shade(STONE, 0.8 + rand() * 0.35), n, { x, y: 0.1, z: s * (6 + rand() * 0.8), sy: 0.8, ry: rand() * 6 }, 1) }
    }
    return
  }
  if (c === col) return // the river, which runs on past the edge of the map
  if (closed(...t)) {
    const wet = (d: number) => d === col ? 2 : 0 // leave room for the banks
    if (!wet(c + 1) && !wet(c - 1)) g.poly(shade(GRASS, 0.62), outline(kit, t, 0.35), { y: 0.005 })
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const s = 0.8 + rand() * 0.65, w = 2.3 * s, a = closed(c + sx, r), d = closed(c, r + sz), colour = [0x2f6b45, 0x3f7a3c, 0x5a7f38, 0x2b5a4a][Math.floor(rand() * 4)]
      let x = 2.5 + (rand() - 0.5) * 1.6, z = 2.5 + (rand() - 0.5) * 1.6
      if (!a || wet(c + sx)) x = Math.min(x, 5 - GAP - wet(c + sx) - w)
      if (!d) z = Math.min(z, 5 - GAP - w)
      if (a && d && !closed(c + sx, r + sz)) { const most = 5 - (GAP + w) * Math.SQRT1_2; x = Math.min(x, most); z = Math.min(z, most) }
      x *= sx; z *= sz
      b.cylinder(WOOD, 0.3 * s, 1.2 * s, { x, z }, 6).cone(colour, w, 2.6 * s, { x, y: 0.9 * s, z }, 8).cone(shade(colour, 1.15), 1.6 * s, 2.2 * s, { x, y: 2.3 * s, z, ry: 0.4 }, 8)
    }
    if (beside(kit, t)) for (const [x, z] of outline(kit, t, 1.1)) if (rand() < 0.7 && Math.max(Math.abs(x), Math.abs(z)) < 4.9 && !wet(c + Math.sign(x))) bush(b, [0x3f6b35, 0x527a3a, 0x35603c][Math.floor(rand() * 3)], 0.4 + rand() * 0.2, { x, z }, rand)
    return
  }
  if (k !== ',') return
  for (let i = 0; i < 5; i++) g.poly(shade(GRASS, 0.88 + rand() * 0.3), blot(0.5 + rand() * 1.3, 9, rand), { x: (rand() - 0.5) * 8, y: 0.003 + i * 0.0006, z: (rand() - 0.5) * 8 })
  for (let i = 0; i < 6; i++) {
    const p = nook(kit, here)
    if (!p) continue
    if (rand() < 0.6) { b.offset = { x: here.x + p.x, z: here.z + p.z }; tuft(b, shade(0x7f9a4c, 0.8 + rand() * 0.4), rand); b.offset = here }
    else for (let j = 0; j < 6; j++) g.disc([0xf2c14e, 0xe8728f, 0xf4ead6][i % 3], 0.13, p.x + (rand() - 0.5) * 1.8, p.z + (rand() - 0.5) * 1.8, 0.012, 5)
  }
}
/** A tuft of stiff grass. */
function tuft(b: Batch, c: Colour, rand: () => number) { const n = 7 + Math.floor(rand() * 5), h = 0.5 + rand() * 0.5; for (let j = 0; j < n; j++) { const a = j / n * 6.28 + rand(); b.cone(shade(c, 0.8 + rand() * 0.4), 0.075, h, { x: Math.sin(a) * 0.1, z: Math.cos(a) * 0.1, ry: a, rx: 0.5 + rand() * 0.55 }, 3) } }
function bush(b: Batch, c: Colour, r: number, { x, z }: Point, rand: () => number) { for (let j = 0; j < 5; j++) { const a = j * 1.57, d = j ? r * 0.7 : 0; b.blob(shade(c, 0.78 + rand() * 0.42), r * (j ? 0.6 : 0.85), { x: x + Math.cos(a) * d, y: r * (j ? 0.35 : 0.6), z: z + Math.sin(a) * d, sy: 0.8, ry: a }, 0) } }

/** What stands in the clearings. Rock and stone are drawn a little smaller than they feel, because of the truck's corners. */
export const WILD: Record<'rock' | 'log' | 'tent' | 'fire', (kit: Kit, p: Prop, stone: number) => void> = {
  rock({ solid, ground, rand }, p, stone) {
    const b = solid.put(p, p.yaw), r = p.r - 0.2
    ground.put(p).poly(shade(stone === ROCK ? HOLLOW : GRASS, 0.8), blot(r * 1.35, 12, rand, 0.3), { y: 0.0075 })
    b.blob(shade(stone, 0.95), r * 0.95, { y: r * 0.1, sy: 0.85 }).blob(shade(stone, 1.15), r * 0.6, { x: r * 0.42, y: r * 0.12, z: r * 0.35, sy: 0.9, ry: 1 }).blob(shade(stone, 0.82), r * 0.5, { x: -r * 0.55, y: 0.05, z: r * 0.3, ry: 2 })
    if (r > 1.5) b.blob(shade(stone, 1.25), r * 0.55, { x: -0.2, y: r * 0.75, z: -0.2, sy: 0.7, ry: 0.5 })
  },
  log({ solid }, p) {
    const b = solid.put(p, p.yaw)
    b.cylinder(WOOD, 0.42, 3.2, { y: 0.4, z: -1.6, rx: Math.PI / 2 }, 9)
    for (const s of [-1, 1]) b.cylinder(0xc79a63, 0.34, 0.04, { y: 0.4, z: s * 1.61 - 0.02, rx: Math.PI / 2 }, 9)
    b.cylinder(WOOD, 0.13, 0.6, { x: 0.2, y: 0.6, z: 0.6, rz: -0.7 }, 6).blob(0x5f8a3f, 0.4, { x: -0.1, y: 0.62, z: -0.5, sy: 0.4, sz: 1.6 }, 0)
  },
  tent({ solid }, p) { // its way in faces along its yaw
    const b = solid.put(p, p.yaw - Math.PI / 2), c = p.yaw > 0 ? 0xd98f4a : 0x4f9a8f
    b.gable(c, shade(c, 0.75), 3.2, 1.9, 2.8).box(shade(c, 1.3), 3.3, 0.08, 0.2, { y: 1.86 }).box(shade(c, 0.6), 0.3, 0.04, 2.9, { x: 1.5 })
    b.poly(0x2b2430, [[0, -0.55], [1.2, 0], [0, 0.55]], { x: 1.61, y: 0.05, rz: Math.PI / 2 })
    for (const s of [-1, 1]) for (const x of [-0.8, 0.8]) b.box(shade(c, 0.85), 0.06, 0.03, 2.32, { x, y: 0.98, z: s * 0.7, rx: s * 0.936 })
  },
  fire({ solid, ground, rand }, p) {
    ground.put(p).poly(shade(GRASS, 0.6), blot(2.6, 14, rand, 0.3), { y: 0.0075 }).poly(0x4a3a30, blot(1.9, 12, rand, 0.3), { y: 0.0085 }).disc(0x241c1c, 1.1, 0, 0, 0.0095, 12)
    const b = solid.put(p)
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28; b.blob(shade(STONE, 0.8 + rand() * 0.4), 0.33 + rand() * 0.09, { x: Math.cos(a) * 1.12, y: 0.1, z: Math.sin(a) * 1.12, sy: 0.8, ry: a }, 0) }
    for (let i = 0; i < 4; i++) b.cylinder(i % 2 ? WOOD : 0x4a3226, 0.12, 1.3, { x: Math.sin(i * 1.57) * 0.55, y: 0.05, z: Math.cos(i * 1.57) * 0.55, ry: i * 1.57 + Math.PI, rx: 1.05 }, 6)
  },
}
/** The flames of a campfire, and the light they throw. */
export function flames(at: Point, root: Group): Moving {
  const tongues = [[0, 0, 0.75, 1.3, 0xff6a1a], [0.36, 0.2, 0.42, 1, 0xff8a2a], [-0.34, 0.22, 0.4, 0.9, 0xff8a2a], [0.05, -0.3, 0.44, 1.2, 0xffa030], [0, 0.06, 0.4, 1.7, 0xffe07a]].map(([x, z, r, h, colour]) => {
    const m = new Mesh(new Batch().cone(0xffffff, r, h, {}, 6).geometry(), new MeshBasicMaterial({ color: colour }))
    m.position.set(at.x + x, 0.25, at.z + z); return m
  })
  const light = new Mesh(new PlaneGeometry(26, 26).rotateX(-Math.PI / 2), pool(0xa8501e)); light.position.set(at.x, 0.12, at.z)
  root.add(...tongues, light)
  return time => {
    tongues.forEach((m, i) => { m.scale.set(1, 0.85 + 0.25 * Math.sin(time * 9 + i * 2) + 0.12 * Math.sin(time * 23 + i), 1); m.rotation.y = time * (i % 2 ? 2 : -2) })
    light.material.opacity = 0.8 + 0.08 * Math.sin(time * 11) + 0.06 * Math.sin(time * 27)
  }
}

/** Tiny Tarmac 2's river: a shallow, winding one with banks of sand and reeds, and glints that drift downstream. It runs under the bridges and over the ford. */
export function river({ ground: g, solid, rand }: Kit, root: Group, moving: Moving[]) {
  const line: Point[] = [], col = RIVER
  for (let r = -OUT; r <= 22; r++) line.push({ x: col * TILE + (isWay(at(col, r)) ? 0 : Math.sin(r * 1.3) * 1.5), z: r * TILE })
  const p = new Path(line), L = p.length
  p.lay(g, 0x57683a, 17, 0.002, 0, 2, rand); p.lay(g, 0x8a8a52, 14, 0.003, 0, 2, rand); p.lay(g, 0xb9a578, 11.6, 0.004, 0, 1.2, rand)
  p.lay(g, 0x5fa9ae, 8.8, 0.031, 0, 0.7, rand); p.lay(g, 0x3f8e9c, 6.2, 0.032, 0, 1, rand); p.lay(g, 0x2f7788, 3.2, 0.033, 0.4, 1.3, rand)
  // Each glint grows, drifts a few metres downstream and fades, over and over.
  const glints = Array.from({ length: Math.floor(L / 0.8) }, (_, i) => ({ ...p.at(i * 0.8, (rand() - 0.5) * 7.4), wide: 0.1 + rand() * 0.09, long: 1 + rand() * 2.6, pace: 0.22 + rand() * 0.16, from: rand() }))
  const lines = new InstancedMesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new MeshLambertMaterial(), glints.length)
  lines.frustumCulled = false; lines.receiveShadow = true; lines.instanceMatrix.setUsage(DynamicDrawUsage)
  glints.forEach((_, i) => lines.setColorAt(i, new Color(rand() < 0.4 ? 0xe4f6f4 : 0x9fd6d8)))
  const flow: Moving = (time, focus, reach) => glints.forEach((l, i) => {
    if (Math.abs(l.x - focus.x) > reach + 12 || Math.abs(l.z - focus.z) > reach + 12) return
    const t = (time * l.pace + l.from) % 1, on = (t - 0.5) * 11
    lines.setMatrixAt(i, m4.compose(v3.set(l.x + Math.sin(l.yaw) * on, 0.034, l.z + Math.cos(l.yaw) * on), q.setFromAxisAngle(UP, l.yaw), s3.set(l.wide, 1, l.long * Math.sin(Math.PI * t)))); lines.instanceMatrix.needsUpdate = true
  })
  flow(0, line[0], Infinity); moving.push(flow); root.add(lines)
  for (let d = 0; d < L; d += 1.1) { // stones and reeds along the banks, but not on the road
    const spot = p.at(d, (rand() < 0.5 ? -1 : 1) * (4.2 + rand() * 2.6)), s = 0.2 + rand() ** 2 * 0.7
    if (open(...tileAt(spot.x, spot.z - 0.8)) || open(...tileAt(spot.x, spot.z + 0.8))) continue
    rand() < 0.45 ? solid.at(spot.x, spot.z).blob(shade(STONE, 0.8 + rand() * 0.4), s, { y: s * 0.3, sy: 0.7, ry: rand() * 6 }, 0) : tuft(solid.at(spot.x, spot.z), shade(0x7f9a4c, 0.8 + rand() * 0.4), rand)
  }
}

const m4 = new Matrix4(), q = new Quaternion(), v3 = new Vector3(), s3 = new Vector3(), UP = new Vector3(0, 1, 0)
/** A line across the map, smoothed, that strips can be laid along. */
class Path {
  readonly length: number
  private pts: Vector3[]
  private step: number
  constructor(line: Point[]) {
    const curve = new CatmullRomCurve3(line.map(p => new Vector3(p.x, 0, p.z))), n = Math.ceil(curve.getLength() / 1.7)
    this.pts = curve.getSpacedPoints(n); this.length = curve.getLength(); this.step = this.length / n
  }
  /** Where you are `d` metres along and `side` metres to the right, and which way it is heading. */
  at(d: number, side = 0) {
    const i = Math.min(this.pts.length - 2, Math.max(0, Math.floor(d / this.step))), a = this.pts[i], b = this.pts[i + 1], t = d / this.step - i
    const before = this.pts[Math.max(0, i - 1)], after = this.pts[Math.min(this.pts.length - 1, i + 2)]
    const dx = (b.x - before.x) * (1 - t) + (after.x - a.x) * t, dz = (b.z - before.z) * (1 - t) + (after.z - a.z) * t, l = Math.hypot(dx, dz)
    return { x: a.x + (b.x - a.x) * t - dz / l * side, z: a.z + (b.z - a.z) * t + dx / l * side, yaw: Math.atan2(dx, dz) }
  }
  /** Lays a strip along it. rough: how far its edges wander (m). */
  lay(g: Grid, colour: Colour, width: number, y: number, side: number, rough: number, rand: () => number) {
    const edge = (s: number): XZ[] => { let w = 0; return this.pts.map((_, i) => { w = w * 0.6 + (rand() - 0.5) * rough; const p = this.at(i * this.step, side + s * (width / 2 + w)); return [p.x, p.z] }) }
    const a = edge(-1), b = edge(1)
    for (let i = 0; i < a.length - 1; i += 14) { // in short pieces, so what is out of sight isn't drawn
      const [x, z] = a[i], near = (e: XZ[]) => e.slice(i, i + 15).map(([u, v]): XZ => [u - x, v - z])
      g.at(x, z).band(colour, near(a), near(b), y)
    }
  }
}
