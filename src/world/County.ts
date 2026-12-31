/**
 * The county, shared by every odd job that copies this folder: the town in the middle, desert to the west, forest to the east
 * and the harbour along the south. One character per 10 m tile, north up, with the truck keeping left.
 *
 * Open (you can drive on it)
 *   .  town road: tarmac, with pavements along closed sides
 *   :  desert track            ;  forest road
 *   ,  open rough ground: sand in the desert, grass in the forest
 *   m  the market square (paved)
 *   q  dry quay                w  wet quay
 *   s  beach
 *   =  bridge over the river   f  ford through it
 *
 * Closed (solid)
 *   #  built up: houses, shops, offices, warehouses
 *   R  desert rock             T  forest trees
 *   p  a park                  c  a churchyard         *  the middle of the square (the clock)
 *   r  river                   ~  sea                  X  fields (outside the map only)
 */
export const MAP = [
  'RRRRRRRRRRRRR##################TTTTTTrTTTTTT',
  'RRRRRRRRRRRRR##################TTTTTTrTTTTTT',
  'RR:::::::::::..................TTT;;;=;;;;TT',
  'RR:RRRR:RRRRR#.###.ppp.###.###.TTT;TTrTTT;TT',
  'RR:,,RR:RRRRR#.###.ppp.###.###.TTT;TTrTTT;TT',
  'RR:,,RR:RRRRR#.###.ppp.###.###.TTT;TTrTTT;TT',
  'RR::::::RRRRR#.................;;;;;;=;;;;TT',
  'RR:RRRR:RRRRR#.###.###.###.###.TTT;TTrTTT;TT',
  'RR:RRRR:RRRRR#.###.###.###.###.TTT;,,rTTT;TT',
  'RR:RRRR:RRRRR#.###.###.###.###.TTT;TTrTTT;TT',
  'RR:::::::::::..................TTT;;;f;;;;TT',
  'RR:RRRRRRR:RR#.###.###.mmm.###.TTT;TTrTTT;TT',
  'RR:RRRRRRR:RR#.###.###.m*m.#cc.TTT;TTrTT,;TT',
  'RR:RRRRRRR:RR#.###.###.mmm.#cc.TTT;TTrTTT;TT',
  'RR:::,,,:::RR#.................;;;;;;=;;;;TT',
  'RR:RR,,,RR:RR#.###.###.###.###.TTT;TTrTTT;TT',
  'RR:RRRRRRR:RR#.###.###.###.###.TTT;TTrTTT;TT',
  'RR:RRRRRRR:RR#.###.###.###.###.TTT;TTrTTT;TT',
  'RR:::::::::::..................;;;;;;=;;;;TT',
  '##q#######q###q###q###q###q###q###q##r###q##',
  'qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq=qqqqqq',
  'ssssssssssswwwwwwwwwwwwwwwwwwwwwwwwww=wwwwww',
  'sssssssssss~~~~~w~~~~~~~~~~~w~~~~~~~~r~sssss',
  '~sssssss~~~~~~~~w~~~~~~~~~~~w~~~~~~~~~~~~sss',
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
]
export const TILE = 10
export const COLS = MAP[0].length, ROWS = MAP.length

export type Region = 'town' | 'desert' | 'forest' | 'harbour'
export const regionAt = (col: number, row: number): Region => row >= 19 ? 'harbour' : col < 13 ? 'desert' : col > 30 ? 'forest' : 'town'

/** The letter at a tile. Outside the map each region carries on: rock, trees, fields and the sea. */
export function at(col: number, row: number) {
  if (row >= ROWS) return '~'
  const k = MAP[row]?.[col]
  if (k) return k
  if (row >= 19) return col < 0 ? (row >= 24 ? '~' : 's') : row >= 22 ? '~' : '#'
  return col < 13 ? 'R' : col > 30 ? 'T' : 'X'
}
export const isOpen = (k: string) => '.:;,mqws=f'.includes(k)

/** East, south, west, north: turning right adds one. */
export const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const
export type Dir = 0 | 1 | 2 | 3
const E = 0, S = 1, W = 2, N = 3

/** A named road: painted on the ground, on the map and at the top of the screen. It runs along `row` from `from` to `to`, or down `col`. */
export interface Street { name: string; row?: number; col?: number; from: number; to: number }
export const STREETS: Street[] = [
  { name: 'Basil Lane', row: 2, from: 14, to: 30 },
  { name: 'Olive Row', row: 6, from: 14, to: 30 },
  { name: 'Margherita Street', row: 10, from: 14, to: 30 },
  { name: 'Pepperoni Parade', row: 14, from: 14, to: 30 },
  { name: 'Dough Road', row: 18, from: 14, to: 30 },
  { name: 'Anchovy Quay', row: 20, from: 0, to: 43 },
  { name: 'Chilli Gulch', row: 2, from: 2, to: 13 },
  { name: 'Cactus Track', row: 10, from: 2, to: 13 },
  { name: 'Buzzard Bend', row: 14, from: 2, to: 12 },
  { name: 'Dry Gulch', row: 18, from: 2, to: 13 },
  { name: 'Mushroom Way', row: 6, from: 31, to: 41 },
  { name: 'Truffle Trail', row: 14, from: 31, to: 41 },
  { name: 'Porcini Path', row: 18, from: 31, to: 41 },
  { name: 'Fern Walk', col: 34, from: 2, to: 18 },
  { name: 'Bracken Rise', col: 41, from: 2, to: 18 },
]

/**
 * Somewhere with a number on the roof and the door. It stands on a closed tile and faces the road on its `face` side.
 * `place`: a business with a name, for office parties and the like.
 */
export interface Address { number: number; col: number; row: number; face: Dir; place?: string }
const home = (number: number, col: number, row: number, face: Dir, place?: string): Address => ({ number, col, row, face, place })
/** Numbers are never repeated in the county, and climb from west to east along each road, so that they can be found. */
export const ADDRESSES: Address[] = [
  // Basil Lane
  home(1, 15, 1, S), home(2, 16, 3, N), home(3, 19, 1, S), home(4, 24, 3, N), home(5, 25, 1, S), home(6, 29, 3, N),
  // Olive Row
  home(7, 15, 7, N), home(8, 17, 5, S), home(9, 19, 7, N), home(10, 23, 5, S), home(11, 25, 7, N), home(12, 28, 5, S, 'Crumb & Co Accountants'),
  // Margherita Street
  home(13, 15, 9, S), home(14, 16, 11, N), home(15, 23, 9, S), home(16, 25, 9, S), home(17, 28, 9, S), home(18, 29, 11, N),
  // Pepperoni Parade
  home(19, 15, 15, N), home(20, 17, 13, S), home(21, 19, 15, N), home(22, 21, 13, S), home(23, 25, 15, N), home(24, 27, 13, S),
  // Dough Road
  home(25, 15, 17, S), home(26, 17, 17, S), home(27, 20, 17, S), home(28, 23, 17, S), home(29, 25, 17, S, 'The Village Hall'), home(30, 28, 17, S),
  // Anchovy Quay
  home(31, 5, 19, S), home(32, 16, 19, S), home(33, 20, 19, S), home(34, 24, 19, S), home(35, 29, 19, S), home(36, 39, 19, S, 'Gull Marine Insurance'),
  // The desert: Chilli Gulch, Cactus Track and Dry Gulch
  home(37, 4, 1, S), home(38, 9, 3, N, 'Dust & Daughters, Surveyors'), home(39, 4, 9, S), home(40, 8, 11, N), home(41, 4, 15, N), home(42, 6, 17, S),
  // The forest: Mushroom Way, Truffle Trail and Porcini Path
  home(43, 33, 5, S), home(44, 39, 7, N), home(45, 33, 8, E), home(46, 40, 13, S), home(47, 42, 12, W), home(48, 39, 17, S, 'Logg & Daughters Sawmill'),
]
/** The pizzeria, on the north side of Margherita Street in the middle of town. */
export const PIZZERIA: Address = home(0, 20, 9, S, 'Dough & Behold')

/** The road tile in front of an address: stop there. */
export const bayOf = (a: Address) => ({ x: (a.col + DIRS[a.face][0]) * TILE, z: (a.row + DIRS[a.face][1]) * TILE })
/** The doorstep, just off the road. */
export const doorOf = (a: Address) => ({ x: (a.col + DIRS[a.face][0] * 0.42) * TILE, z: (a.row + DIRS[a.face][1] * 0.42) * TILE })
export const address = (n: number) => n ? ADDRESSES.find(a => a.number === n)! : PIZZERIA
/** Where an address is: the name of the road in front of it. */
export function streetOf(a: Address) {
  const c = a.col + DIRS[a.face][0], r = a.row + DIRS[a.face][1]
  return streetAt(c, r)
}
export function streetAt(col: number, row: number) {
  return (STREETS.find(s => s.row === row && col >= s.from && col <= s.to) ?? STREETS.find(s => s.col === col && row >= s.from && row <= s.to))?.name ?? (at(col, row) === '.' ? 'a side street' : '')
}
/** The numbers found along a street, as "7 to 12". */
export function numbersOn(name: string) {
  const list = ADDRESSES.filter(a => streetOf(a) === name).map(a => a.number)
  return list.length > 1 ? `${Math.min(...list)} to ${Math.max(...list)}` : String(list[0] ?? '')
}
