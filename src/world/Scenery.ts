import { BufferAttribute, BufferGeometry, CanvasTexture, Color, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, Points, ShaderMaterial, SRGBColorSpace, Vector3 } from 'three'
import type { InstancedMesh, Material, Object3D } from 'three'
import { moored, trawler } from './Boats'
import { ADDRESSES, at, COLS, DIRS, numbersOn, PIZZERIA, ROWS, STREETS, TILE } from './County'
import type { Address } from './County'
import type { Mood } from './Light'
import { Batch, flat, Grid, seeded, shade, snow, snowy } from './Shapes'
import { beach, edging, quay, water, WATER, wet } from './Shore'
import { pool, Things } from './Things'
import { church, clock, countryside, lots, park, square, stall, street } from './Town'
import type { Town } from './Town'
import { closed, desert, flames, forest, GRASS, OUT, river, ROCK, sand, STONE, WILD } from './Wilds'
import type { Kit, Moving } from './Wilds'
import { centre, open, PROPS, room } from './World'
import type { Point, Tile, World } from './World'

const PAVING = 0xa39a90, DARK = 0x26272d, CREAM = 0xfff6e4
const WALLS = [0xf2ead8, 0xf0c9b8, 0xbfd9dc, 0xf3dc9c, 0xd9e2c2, 0xe9b9a4, 0xdcd3e6], TRIMS = [0xb8483c, 0x2f6f9f, 0x2f7d5b, 0x8a5a8c, 0xc98a2c, 0x4a6478]

/** What the weather is doing: `falling` 0 to 1. */
export interface Weather { falling: number; kind: 'none' | 'rain' | 'snow'; festive?: boolean }

/** Everything that isn't a vehicle. Colours are neutral: the light sets the mood. */
export class Scenery {
  readonly root = new Group()
  private snowed = snowy()
  private glass = new MeshLambertMaterial({ vertexColors: true })
  private plates: MeshBasicMaterial[] = []
  private signs: MeshLambertMaterial[] = []
  private moving: Moving[] = []
  private pools: Mesh[] = []
  private things: Things
  private sea = water()
  private flakes = flakes()
  private festive = new Group()
  private time = 0

  constructor(world: World) {
    const rand = seeded(4711), pick = <T>(list: readonly T[]) => list[Math.floor(rand() * list.length)]
    const grid = () => new Grid(40), kit: Kit & Town = { ground: grid(), solid: grid(), glass: grid(), rand, pick, closed }
    const { ground, solid } = kit
    this.floors()
    for (let r = -OUT; r < ROWS + OUT; r++) for (let c = -OUT; c < COLS + OUT; c++) {
      const k = at(c, r), t: Tile = [c, r], p = centre(t)
      if (r >= 19) { // the harbour
        if (k === 'q' || k === '=') quay(ground, t, rand)
        else if (k === 'w') wet(ground, t, rand)
        else if (k === 's') beach(ground, t, rand)
        else if (k === '#') { quay(ground, t, rand); if (!ADDRESSES.some(a => a.col === c && a.row === r)) warehouse(kit, p, c) }
        if (k === '=') for (const s of [-1, 1]) solid.at(p.x, p.z).box(0xb8483c, TILE, 0.35, 0.3, { y: 0.55, z: 0, x: 0 }).box(0xb8483c, 0.3, 0.9, TILE, { x: s * 4.85 })
      } else if (c < 13) desert(kit, t)
      else if (c > 30) forest(kit, t)
      else if (k === 'X') countryside(kit, c, r)
      else if (k === '.') street(kit, t)
      else if (k === 'm' || k === '*') square(kit, t)
      else ground.at(p.x, p.z).quad(shade(PAVING, 0.9), TILE, TILE, 0, 0, 0.01)
    }
    edging(kit)
    lots(kit)
    park(kit, 200, 40, 15, 15)
    church(kit, 285, 125)
    river(kit, this.root, this.moving)
    for (const a of ADDRESSES) this.house(kit, a)
    this.pizzeria(kit)
    for (const p of PROPS) {
      if (p.kind === 'clock') clock(kit, p)
      else if (p.kind === 'stall') stall(kit, p)
      else { WILD[p.kind](kit, p, p.x < 130 ? ROCK : STONE); if (p.kind === 'fire') this.moving.push(flames(p, this.root)) }
    }
    this.coast(kit)
    this.streetNames()
    this.lights()
    this.christmas()
    this.things = new Things(world.things)
    this.root.add(...ground.meshes(this.snowed, false), ...solid.meshes(this.snowed), ...kit.glass.meshes(this.glass, false), this.things.root, this.sea, this.flakes, this.festive)
  }

  /** Sand under the desert and grass under the forest: the town paves its own. */
  private floors() {
    const lay = (x0: number, x1: number, material: Material) => {
      const z0 = -OUT * TILE - 5, z1 = 18.5 * TILE, m = new Mesh(new PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), material)
      m.position.set((x0 + x1) / 2, -0.01, (z0 + z1) / 2); m.receiveShadow = true; this.root.add(m)
    }
    lay(-OUT * TILE - 5, 125, sand()); lay(305, (COLS + OUT) * TILE, new MeshLambertMaterial({ color: GRASS }))
  }

  /** A house (or a business) with its number on the roof and over the door, its front to the road. */
  private house(kit: Town, a: Address) {
    const p = centre([a.col, a.row]), [u, v] = DIRS[a.face], face = Math.atan2(u, v), n = a.number
    const b = kit.solid.put(p, face), g = kit.glass.put(p, face), wall = WALLS[n % WALLS.length], trim = TRIMS[(n * 5) % TRIMS.length], H = a.place ? 4.4 : 3
    b.box(wall, 8.8, H, 7.8, { z: -0.2 }).box(shade(trim, 0.8), 8.4, 0.12, 7.4, { y: H, z: -0.2 })
    for (const s of [-1, 1]) b.box(trim, 9.2, 0.45, 0.4, { y: H, z: -0.2 + s * 3.9 }).box(trim, 0.4, 0.45, 8, { x: s * 4.4, y: H, z: -0.2 })
    b.box(0xa8604a, 0.8, 1.1, 0.8, { x: n % 2 ? 3.3 : -3.3, y: H, z: -2.9 }).cylinder(0xd08a5c, 0.17, 0.35, { x: n % 2 ? 3.3 : -3.3, y: H + 1.1, z: -2.9 }, 7)
    // Door, porch, step and windows.
    b.box(trim, 1.4, 2.2, 0.14, { z: 3.72 }).box(shade(trim, 1.15), 2.8, 0.18, 1.3, { y: 2.3, z: 4.25 }).box(0x9b9188, 1.8, 0.14, 0.8, { z: 4.3 })
    for (const s of [-1, 1]) { b.box(0xffffff, 1.7, 1.3, 0.1, { x: s * 2.7, y: 0.9, z: 3.7 }); g.box(0x5f8494, 1.45, 1.05, 0.16, { x: s * 2.7, y: 1.02, z: 3.7 }) }
    // The numbers, upright on the screen whichever way the house faces.
    const roof = plate(String(n), a.place ? 4.6 : 5.6, a.place ? 3.2 : 4.4, trim)
    roof.position.set(p.x - u * (a.place ? 1.6 : 0.2), H + 0.5, p.z - v * (a.place ? 1.6 : 0.2))
    const door = plate(String(n), 1.9, 1.3, DARK)
    door.position.set(p.x + u * 4.3, 2.5, p.z + v * 4.3)
    this.plates.push(roof.material, door.material); this.root.add(roof, door)
    if (a.place) {
      const name = lettering(a.place.toUpperCase(), '#fff6e4', 8.4, '#2b3f63')
      name.position.set(p.x + u * 1.9, H + 0.52, p.z + v * 1.9 + (a.face % 2 ? 0 : 2.6)); if (!(a.face % 2)) name.scale.setScalar(0.8)
      this.signs.push(name.material); this.root.add(name)
    }
  }
  private pizzeria(kit: Town) {
    const p = centre([PIZZERIA.col, PIZZERIA.row]), b = kit.solid.put(p), g = kit.glass.put(p), red = 0xd23b30
    b.box(0xf6ead0, 9.4, 3.4, 8, { z: -0.4 }).box(shade(red, 0.8), 9.6, 0.3, 8.2, { y: 3.4, z: -0.4 })
    for (let i = 0; i < 12; i++) b.box(i % 2 ? CREAM : red, 0.8, 0.12, 1.5, { x: -4.4 + i * 0.8, y: 2.55, z: 4.25, rx: 0.3 })
    g.box(0xffdf9a, 6.4, 1.6, 0.12, { y: 0.7, z: 3.62 })
    b.box(0x2f8f5b, 1.3, 2.1, 0.14, { x: 3.9, z: 3.62 })
    // A giant pizza on the roof, seen from the road.
    b.cylinder(0xc98a42, 2.5, 0.3, { y: 3.7, z: -1.6 }, 22).cylinder(0xc8412b, 2.2, 0.36, { y: 3.7, z: -1.6 }, 22).cylinder(0xffd05a, 2.0, 0.4, { y: 3.7, z: -1.6 }, 22)
    for (const [x, z] of [[0, 0], [1.1, 0.4], [-1, 0.6], [0.2, -1.2], [-0.8, -0.8], [0.9, -0.8], [0.1, 1.2]]) b.cylinder(0xa92e22, 0.34, 0.46, { x, y: 3.7, z: z - 1.6 }, 10)
    const name = lettering('DOUGH & BEHOLD', '#fff6e4', 9.2, '#b8362c')
    name.position.set(p.x, 3.75, p.z + 2.2); this.signs.push(name.material); this.root.add(name)
  }
  /** Out to sea: boats, a lighthouse and bollards along the wet quay. */
  private coast(kit: Town) {
    const { solid, rand } = kit
    for (let c = 11; c < 37; c++) for (const x of [-3, 3]) if (at(c, 22) === '~') solid.at(c * TILE, 210).cylinder(DARK, 0.32, 0.7, { x, z: 4.5 }, 8).blob(DARK, 0.36, { x, y: 0.7, z: 4.5, sy: 0.5 })
    const afloat = (b: Batch, x: number, z: number, ry: number) => { const m = b.mesh(flat()); m.position.set(x, WATER, z); m.rotation.y = ry; this.root.add(m); this.moving.push(t => { m.position.y = WATER + Math.sin(t * 1.3 + x) * 0.09; m.rotation.z = Math.sin(t * 1.1 + z) * 0.05 }) }
    afloat(trawler(0x2f7fc1), 195, 226, Math.PI / 2); afloat(trawler(0x2f8f63), 335, 236, -Math.PI / 2)
    for (const [kind, colour, x, z, ry] of [[2, 0x3f8f86, 140, 240, 0.5], [0, 0xe5772e, 176, 232, 1.2], [1, 0x3f7fc1, 228, 244, 0.4], [0, 0x74b98a, 252, 229, -0.5], [2, 0xd8b048, 306, 250, 2.8], [1, 0xc4552e, 362, 240, 0.7], [0, 0x4fb0c9, 96, 246, -0.9], [2, 0xd8452f, 412, 248, 1.6]] as const) afloat(moored(kind, colour), x, z, ry)
    const b = solid.at(160, 243)
    b.cylinder(0x8d8478, 4, 3, { y: WATER - 0.5 }, 12)
    for (let i = 0; i < 4; i++) b.cylinder(i % 2 ? 0xf6f1e4 : 0xd23b30, 2.2 - i * 0.2, 1.9, { y: 1 + i * 1.9 }, 14, 2 - i * 0.2)
    b.cylinder(0x2c3f4d, 1.5, 1.2, { y: 8.6 }, 10).cone(0xd23b30, 1.7, 1.2, { y: 9.8 }, 10)
    for (let i = 0; i < 40; i++) { const x = rand() * 90, z = 200 + rand() * 40; if (room({ x, z }, { x, z }) < -1 && at(Math.round(x / TILE), Math.round(z / TILE)) === 's') solid.at(x, z).blob(shade(0x8f8a82, 0.8 + rand() * 0.4), 0.3 + rand() * 0.6, { y: 0.1, sy: 0.6 }, 0) }
  }
  /** Each road's name, and the numbers along it, painted on the tarmac. */
  private streetNames() {
    for (const s of STREETS) {
      const along = s.row !== undefined, spots: number[] = [], length = s.to - s.from
      for (let i = s.from + 1; i < s.to; i++) {
        const c = along ? i : s.col!, r = along ? s.row! : i
        const straight = along ? !open(c, r - 1) && !open(c, r + 1) : !open(c - 1, r) && !open(c + 1, r)
        if (straight && open(c, r) && (!spots.length || i - spots.at(-1)! >= Math.max(3, Math.min(9, length / 3)))) spots.push(i)
      }
      const numbers = numbersOn(s.name), text = numbers ? `${s.name.toUpperCase()}  ${numbers.replace(' to ', '–')}` : s.name.toUpperCase()
      for (const i of spots) {
        const m = lettering(text, '#f1e9d6', Math.min(14, text.length * 0.62))
        const x = along ? i : s.col!, z = along ? s.row! : i, lane = at(x, z) === '.' ? 1.9 : 0 // beside the line down the middle, where there is one
        m.position.set(x * TILE + (along ? 0 : lane), 0.04, z * TILE + (along ? lane : 0)); if (!along) m.rotation.y = Math.PI / 2
        this.signs.push(m.material); this.root.add(m)
      }
    }
  }
  /** Pools of light spilling from doors and windows. The lamps' own are Things' job. */
  private lights() {
    const add = (x: number, z: number, size: number, colour: number) => { const m = new Mesh(new PlaneGeometry(size, size).rotateX(-Math.PI / 2), pool(colour)); m.position.set(x, 0.12, z); this.pools.push(m); this.root.add(m) }
    add(PIZZERIA.col * TILE, PIZZERIA.row * TILE + 8, 18, 0xffb060)
    for (const a of ADDRESSES) add(a.col * TILE + DIRS[a.face][0] * 5.5, a.row * TILE + DIRS[a.face][1] * 5.5, 9, 0xffc27a)
    add(240, 120, 30, 0xffd9a0)
  }
  /** A tree in the square and coloured bulbs round every roof. */
  private christmas() {
    const b = new Batch(), bulbs = new Batch(), colours = [0xff4a3a, 0xffd23a, 0x4ad06a, 0x4ab0ff]
    for (let i = 0; i < 4; i++) b.cone(shade(0x2f6b45, 1 + i * 0.07), 2.8 - i * 0.55, 2.6, { x: 246, y: 0.6 + i * 1.5, z: 113 }, 9)
    b.cylinder(0x6d4a33, 0.4, 0.8, { x: 246, z: 113 }, 8)
    bulbs.blob(0xffd23a, 0.55, { x: 246, y: 7.9, z: 113 })
    for (let i = 0; i < 40; i++) { const y = 1 + i / 40 * 5.5, a = i * 2.4, r = 2.7 - i / 40 * 2.1; bulbs.blob(colours[i % 4], 0.22, { x: 246 + Math.cos(a) * r, y, z: 113 + Math.sin(a) * r }, 0) }
    for (const a of [...ADDRESSES, PIZZERIA]) {
      const p = centre([a.col, a.row]), H = a.place ? 4.9 : a.number ? 3.5 : 3.8
      for (let i = 0; i < 9; i++) for (const s of [-1, 1]) bulbs.blob(colours[(i + a.number + s) & 3], 0.17, { x: p.x - 4.4 + i * 1.1, y: H, z: p.z + s * 4 }, 0).blob(colours[(i + a.number) & 3], 0.17, { x: p.x + s * 4.5, y: H, z: p.z - 4.2 + i * 1.05 }, 0)
    }
    this.festive.add(b.mesh(this.snowed), bulbs.mesh(new MeshBasicMaterial({ vertexColors: true }), false))
  }

  mood(m: Mood, weather: Weather) {
    const glow = m.glow
    this.glass.color.set(glow ? 0x6b5a48 : 0xffffff); this.glass.emissive.set(0xffb04a).multiplyScalar(glow)
    for (const plate of this.plates) plate.color.setScalar(1 - glow * 0.12)
    for (const s of this.signs) s.emissive.setScalar(glow * 0.6)
    for (const pool of this.pools) { pool.visible = glow > 0; (pool.material as MeshBasicMaterial).opacity = glow ** 2 * 0.7 }
    this.things.mood(glow)
    const u = this.sea.material.uniforms; u.deep.value.set(m.sea[0]); u.shallow.value.set(m.sea[1]); u.glint.value.set(glow > 0.6 ? 0xa8c0ff : 0xffffff)
    snow.value = weather.kind === 'snow' ? 0.85 : 0
    const f = this.flakes.material.uniforms; f.level.value = weather.falling; f.rain.value = weather.kind === 'rain' ? 1 : 0
    this.festive.visible = !!weather.festive
  }
  /** focus: what the camera is looking at. */
  update(dt: number, focus: Vector3, reach: number) {
    this.time += dt
    this.things.update(dt)
    for (const f of this.moving) f(this.time, focus, reach)
    this.sea.material.uniforms.time.value = this.time
    const u = this.flakes.material.uniforms; u.time.value = this.time; u.at.value.copy(focus)
  }
}

/** A big number on a white board, lying flat. */
function plate(text: string, width: number, depth: number, rim: number) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!, W = 256, H = Math.round(256 * depth / width)
  canvas.width = W; canvas.height = H
  const map = new CanvasTexture(canvas), draw = () => {
    ctx.fillStyle = '#' + new Color(rim).getHexString(); ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = '#fff9ea'; ctx.fillRect(14, 14, W - 28, H - 28)
    ctx.font = `italic 900 ${Math.round(H * 0.86)}px Barlow, sans-serif`; ctx.fillStyle = '#1d1e23'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; ctx.fillText(text, W / 2 - 4, H * 0.55, W - 44)
    map.needsUpdate = true
  }
  map.colorSpace = SRGBColorSpace; map.anisotropy = 8
  draw(); void document.fonts.load('italic 900 100px Barlow').then(draw)
  return new Mesh(new PlaneGeometry(width, depth).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map }))
}
/** Lettering lying flat: painted on the road, or on a board if it has a `back`. */
export function lettering(text: string, colour: string, width: number, back?: string) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!, font = 'italic 900 120px Barlow, sans-serif'
  ctx.font = font; canvas.width = Math.ceil(ctx.measureText(text).width * 1.04) + 70; canvas.height = 150
  const map = new CanvasTexture(canvas), draw = () => {
    ctx.clearRect(0, 0, canvas.width, 150)
    if (back) { ctx.fillStyle = back; ctx.fillRect(0, 0, canvas.width, 150) }
    ctx.font = font; ctx.fillStyle = colour; ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; ctx.fillText(text, canvas.width / 2, 80, canvas.width - 40)
    map.needsUpdate = true
  }
  map.colorSpace = SRGBColorSpace; map.anisotropy = 8
  draw(); void document.fonts.load(font).then(draw) // again once the font has arrived, if it hadn't
  const material = new MeshLambertMaterial({ map, transparent: !back, emissive: 0, emissiveMap: map })
  return new Mesh(new PlaneGeometry(width, width * canvas.height / canvas.width).rotateX(-Math.PI / 2), material)
}

/** A warehouse on the harbour front. */
function warehouse({ solid, glass, rand }: Town, p: Point, col: number) {
  const b = solid.put(p), g = glass.put(p), wall = [0xc9c2b4, 0xe8d6b0, 0xbfd0cc, 0xd9b9a4][col % 4], roof = [0x4f7a6a, 0x6b7280, 0x9a5f4c, 0x5d6b80][(col >> 1) % 4], H = 3.2 + rand() * 0.8
  b.box(wall, 9.6, H, 8.4).gable(roof, wall, 9.8, 1.9, 9.2, { y: H }).box(shade(roof, 0.75), 9.9, 0.15, 0.35, { y: H + 1.85 })
  for (let u = -4.2; u < 4.5; u += 1.05) for (const s of [-1, 1]) b.box(shade(roof, 1.12), 0.12, 0.05, 4.9, { x: u, y: H + 0.95, z: s * 2.3, rx: s * 0.39 })
  for (const u of [-2.4, 2.4]) b.box(shade(wall, 0.6), 2.6, 2.5, 0.14, { x: u, z: 4.22 })
  g.box(0x9cc3cf, 1.3, 0.1, 1.6, { x: col % 3 - 1, y: H + 1.15, z: 2.2, rx: 0.39 })
}

/** Falling snow or rain: a box of dots that goes wherever the camera does, and wraps round so that nobody can tell. */
function flakes() {
  const n = 1100, rand = seeded(91), g = new BufferGeometry(), box = 90
  g.setAttribute('position', new BufferAttribute(Float32Array.from({ length: n * 3 }, () => rand() * box), 3))
  g.setAttribute('kind', new BufferAttribute(Float32Array.from({ length: n }, () => rand()), 1))
  const m = new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { time: { value: 0 }, level: { value: 0 }, rain: { value: 0 }, at: { value: new Vector3() } },
    vertexShader: `uniform float time, level, rain; uniform vec3 at; attribute float kind; varying float a, wet;
      void main() {
        vec3 p = position + mix(vec3(time * 1.6 + sin(time * 0.9 + kind * 40.0) * 0.9, -time * (3.0 + kind * 2.5), time * 0.7), vec3(time * 3.0, -time * (24.0 + kind * 6.0), time * 1.2), rain);
        p.xz = mod(p.xz - at.xz, ${box}.0) - ${box / 2}.0 + at.xz; p.y = at.y + mod(p.y, 34.0);
        a = kind < level ? mix(0.85, 0.5, rain) : 0.0; wet = rain;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        gl_PointSize = projectionMatrix[1][1] * mix(90.0 + 90.0 * kind, 300.0, rain) / gl_Position.w;
      }`,
    fragmentShader: `varying float a, wet; void main() {
        if (a == 0.0) discard;
        vec2 c = gl_PointCoord - 0.5;
        float d = wet > 0.5 ? max(abs(c.x - c.y * 0.12) * 18.0, abs(c.y) * 2.0) : length(c) * 2.0;
        gl_FragColor = vec4(mix(vec3(0.95, 0.97, 1.0), vec3(0.7, 0.8, 1.0), wet), a * smoothstep(1.0, 0.45, d)); }`,
  })
  const p = new Points(g, m)
  p.frustumCulled = false; p.renderOrder = 6
  return p
}

export function dispose(o: Object3D) {
  o.traverse(c => { const m = c as Mesh; m.geometry?.dispose(); (m as InstancedMesh).isInstancedMesh && (m as InstancedMesh).dispose(); for (const x of [m.material ?? []].flat() as Material[]) { (x as MeshBasicMaterial).map?.dispose(); x.dispose() } })
}
