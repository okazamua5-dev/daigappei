// 実在市区町村データ生成スクリプト（国土数値情報N03 TopoJSON + 令和2年国勢調査 + 総務省コード）
// 実行: node scripts/build-data.mjs  -> src/data/topo.json, src/data/munis.json
import fs from 'node:fs'
import * as topojson from 'topojson-client'
import { presimplify, simplify } from 'topojson-simplify'

const raw = JSON.parse(fs.readFileSync('scripts/raw/muni.json', 'utf8'))
const popSrc = fs.readFileSync('scripts/raw/pop.ts', 'utf8')
const muniSrc = fs.readFileSync('scripts/raw/muni24.ts', 'utf8')

// 人口 (6桁コード -> 人口) → 5桁キー
const pop5 = {}
for (const m of popSrc.matchAll(/'(\d{6})':\s*(\d+)/g)) pop5[m[1].slice(0, 5)] = +m[2]

// ふりがな (5桁 -> ruby)
const ruby5 = {}
const rubyName = {}
for (const m of muniSrc.matchAll(/code: '(\d{6})'[\s\S]*?municipalityName: '([^']*)',\s*municipalityRuby: '([^']*)'/g)) { ruby5[m[1].slice(0, 5)] = m[3]; rubyName[m[2]] = m[3] }

const objName = Object.keys(raw.objects)[0]
// 北方領土・所属未定地を除外
raw.objects[objName].geometries = raw.objects[objName].geometries.filter((g) => {
  const c = g.properties.N03_007
  if (!c) return false
  if (/^0169[5-9]|^01700/.test(c)) return false
  return true
})

// 簡略化
const MINW = +(process.argv[2] || 2e-7)
let topo = simplify(presimplify(raw), MINW)

const provAnchors = {
  2: [['津軽', 140.4, 40.65], ['南部', 141.35, 40.6], ['下北', 141.2, 41.3]],
  3: [['陸中', 141.2, 39.5]], 4: [['陸前', 140.9, 38.4]],
  5: [['羽後', 140.3, 39.5], ['陸中', 140.78, 40.2]], 6: [['羽前', 140.1, 38.5]],
  7: [['岩代', 140.0, 37.5], ['磐城', 140.9, 37.2]],
  8: [['常陸', 140.4, 36.3], ['下総', 139.9, 36.0]], 9: [['下野', 139.8, 36.7]], 10: [['上野', 138.9, 36.5]],
  11: [['武蔵', 139.4, 36.0]],
  12: [['上総', 140.2, 35.4], ['下総', 140.2, 35.8], ['安房', 139.9, 35.0]],
  13: [['武蔵', 139.5, 35.7], ['伊豆', 139.5, 34.3], ['小笠原', 142.0, 27.0]],
  14: [['相模', 139.2, 35.4], ['武蔵', 139.62, 35.52]],
  15: [['越後', 138.9, 37.4], ['佐渡', 138.4, 38.0]],
  16: [['越中', 137.2, 36.6]], 17: [['加賀', 136.6, 36.4], ['能登', 136.9, 37.1]],
  18: [['越前', 136.2, 35.9], ['若狭', 135.7, 35.5]],
  19: [['甲斐', 138.6, 35.6]], 20: [['信濃', 138.0, 36.2]],
  21: [['美濃', 136.9, 35.5], ['飛騨', 137.2, 36.2]],
  22: [['伊豆', 138.95, 34.9], ['駿河', 138.3, 35.0], ['遠江', 137.8, 34.8]],
  23: [['尾張', 136.9, 35.2], ['三河', 137.3, 34.9]],
  24: [['伊勢', 136.5, 34.6], ['伊賀', 136.1, 34.8], ['志摩', 136.8, 34.3], ['紀伊', 136.1, 33.9]],
  25: [['近江', 136.1, 35.2]],
  26: [['山城', 135.75, 34.95], ['丹波', 135.5, 35.1], ['丹後', 135.2, 35.6]],
  27: [['摂津', 135.5, 34.75], ['河内', 135.6, 34.6], ['和泉', 135.45, 34.4]],
  28: [['摂津', 135.2, 34.8], ['播磨', 134.7, 34.9], ['但馬', 134.8, 35.5], ['丹波', 135.05, 35.1], ['淡路', 134.9, 34.4]],
  29: [['大和', 135.8, 34.5]], 30: [['紀伊', 135.5, 33.9]],
  31: [['因幡', 134.2, 35.5], ['伯耆', 133.6, 35.4]],
  32: [['出雲', 132.9, 35.3], ['石見', 132.1, 34.8], ['隠岐', 133.2, 36.2]],
  33: [['備前', 134.1, 34.8], ['備中', 133.6, 34.75], ['美作', 134.1, 35.2]],
  34: [['安芸', 132.5, 34.4], ['備後', 133.2, 34.6]],
  35: [['周防', 131.8, 34.1], ['長門', 131.2, 34.2]],
  36: [['阿波', 134.3, 33.9]], 37: [['讃岐', 134.0, 34.25]], 38: [['伊予', 132.8, 33.7]], 39: [['土佐', 133.4, 33.4]],
  40: [['筑前', 130.5, 33.6], ['筑後', 130.5, 33.2], ['豊前', 131.0, 33.7]],
  41: [['肥前', 130.1, 33.3]],
  42: [['肥前', 129.9, 33.0], ['対馬', 129.3, 34.4], ['壱岐', 129.7, 33.78]],
  43: [['肥後', 130.8, 32.6]], 44: [['豊後', 131.5, 33.2], ['豊前', 131.3, 33.6]],
  45: [['日向', 131.3, 32.0]],
  46: [['薩摩', 130.5, 31.6], ['大隅', 130.8, 31.4], ['奄美', 129.5, 28.3]],
  47: [['琉球', 127.8, 26.4]],
}
const provNames = []
const provIdx = (n) => { let i = provNames.indexOf(n); if (i < 0) { provNames.push(n); i = provNames.length - 1 } return i }

const LAT0 = 36 * Math.PI / 180
const COS = Math.cos(LAT0)
function ringArea(ring) {
  let s = 0
  for (let i = 0; i < ring.length - 1; i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[i + 1]
    s += x1 * y2 - x2 * y1
  }
  return s / 2
}
function polyCentroid(ring) {
  let a = 0, cx = 0, cy = 0
  for (let i = 0; i < ring.length - 1; i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[i + 1]
    const f = x1 * y2 - x2 * y1
    a += f; cx += (x1 + x2) * f; cy += (y1 + y2) * f
  }
  a /= 2
  if (Math.abs(a) < 1e-12) return [ring[0][0], ring[0][1]]
  return [cx / (6 * a), cy / (6 * a)]
}

const feats = topojson.feature(topo, topo.objects[objName]).features
const units = new Map()
const geomUnit = []
feats.forEach((f, gi) => {
  const p = f.properties
  const code = p.N03_007
  const pref = +code.slice(0, 2)
  const isWard = p.N03_003 && p.N03_003.endsWith('市') && p.N03_004 && p.N03_004.endsWith('区')
  const key = isWard ? p.N03_001 + p.N03_003 : code
  const name = isWard ? p.N03_003 : p.N03_004
  const gun = !isWard && p.N03_003 && p.N03_003.endsWith('郡') ? p.N03_003 : ''
  const subpref = p.N03_002 ? p.N03_002.replace(/総合振興局|振興局/, '') : ''
  let u = units.get(key)
  if (!u) {
    u = { key, code5: code, name, pref, gun, subpref, pop: 0, area: 0, geoms: [], best: 0, cx: 0, cy: 0 }
    units.set(key, u)
  }
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
  for (const poly of polys) {
    if (!poly[0] || poly[0].length < 4) continue
    const proj = poly[0].map(([x, y]) => [x * COS * 111.32, y * 110.57])
    const a = Math.abs(ringArea(proj))
    u.area += a
    if (a > u.best) { u.best = a; const [cx, cy] = polyCentroid(poly[0]); u.cx = cx; u.cy = cy }
  }
  if (isWard) u.pop += pop5[code] || 0
  else u.pop = pop5[code] || 0
  u.geoms.push(gi)
  geomUnit[gi] = key
})

const unitList = [...units.values()]
let missing = 0
unitList.forEach((u, i) => {
  u.id = i
  if (!u.pop) { missing++; u.pop = 100; console.log('no pop', u.name, u.key) }
})
console.log('units', unitList.length, 'missing pop', missing)
const keyToId = new Map(unitList.map((u) => [u.key, u.id]))

for (const u of unitList) {
  let pv
  if (u.pref === 1) pv = u.subpref || '北海道'
  else {
    const anchors = provAnchors[u.pref]
    if (!anchors) pv = '陸奥'
    else {
      let best = 1e9
      for (const [nm, ax, ay] of anchors) {
        const d = ((u.cx - ax) * COS) ** 2 + (u.cy - ay) ** 2
        if (d < best) { best = d; pv = nm }
      }
    }
  }
  u.prov = provIdx(pv)
}

const nb = topojson.neighbors(topo.objects[objName].geometries)
const edgeSet = new Map()
const addEdge = (a, b, sea) => {
  if (a === b) return
  const k = a < b ? a + ',' + b : b + ',' + a
  if (!edgeSet.has(k)) edgeSet.set(k, [Math.min(a, b), Math.max(a, b), sea])
}
nb.forEach((arr, gi) => arr.forEach((gj) => addEdge(keyToId.get(geomUnit[gi]), keyToId.get(geomUnit[gj]), 0)))
const deg = new Array(unitList.length).fill(0)
for (const [a, b] of edgeSet.values()) { deg[a]++; deg[b]++ }
let islands = 0
unitList.forEach((u) => {
  if (deg[u.id] > 0) return
  islands++
  const ds = unitList.filter((v) => v.id !== u.id && deg[v.id] > 0)
    .map((v) => ({ v, d: ((u.cx - v.cx) * COS) ** 2 + (u.cy - v.cy) ** 2 }))
    .sort((p, q) => p.d - q.d).slice(0, 2)
  ds.forEach(({ v }) => addEdge(u.id, v.id, 1))
})
console.log('islands', islands, 'edges', edgeSet.size)

const out = unitList.map((u) => ({
  c: u.code5, n: u.name, p: u.pref, g: u.gun, r: ruby5[u.code5] || rubyName[u.name] || '', pop: u.pop,
  a: +u.area.toFixed(1), x: +u.cx.toFixed(4), y: +u.cy.toFixed(4), v: u.prov, gm: u.geoms,
}))
const data = { units: out, edges: [...edgeSet.values()], provs: provNames, geomUnit: geomUnit.map((k) => keyToId.get(k)) }
fs.writeFileSync('src/data/munis.json', JSON.stringify(data))
const enc = { type: 'Topology', objects: topo.objects, transform: { scale: [1e-4, 1e-4], translate: [0, 0] },
  arcs: topo.arcs.map((arc) => { let px = 0, py = 0; return arc.map((p) => { const x = Math.round(p[0] * 1e4), y = Math.round(p[1] * 1e4); const r = [x - px, y - py]; px = x; py = y; return r }) }) }
fs.writeFileSync('src/data/topo.json', JSON.stringify(enc))
let pts = 0; topo.arcs.forEach((a) => pts += a.length); console.log('points', pts)
console.log('topo bytes', fs.statSync('src/data/topo.json').size, 'munis bytes', fs.statSync('src/data/munis.json').size)
console.log('total pop', unitList.reduce((s, u) => s + u.pop, 0))
