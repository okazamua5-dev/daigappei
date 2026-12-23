// 令和の大合併 完全自動シミュレーター — シミュレーションエンジン
// 設計書（src/spec）と1対1で対応するロジックを実装している。
import raw from '../data/munis.json'
import { PREF_NAMES, regionOf, GEO_FEATURES, AUSPICIOUS, KANA_WORDS, SPONSORS } from '../data/names'

// ───────────────────────── 型定義 ─────────────────────────
export type Kind = 'industrial' | 'residential' | 'commercial' | 'tourism' | 'agri'
export const KIND_LABEL: Record<Kind, string> = {
  industrial: '工業型', residential: '住宅型', commercial: '商業型', tourism: '観光型', agri: '農林漁業型',
}
export const PATTERN_LABELS = [
  '① 吸収継承', '② 旧郡・旧国名', '③ 山川命名', '④ 妥協ひらがな', '⑤ 命名権売却', '⑥ 一字折衷', '⑦ 方位・瑞祥名',
]

export interface Edge {
  a: number; b: number; dist: number; sea: boolean; mount: number
  T: number; H: number; ca: number; cb: number
  bonus: number; alliance: boolean; cross: boolean
  G: number; reasons: string[]
}
export interface Unit {
  id: number; code: string; name: string; ruby: string; pref: number; region: number
  gun: string; prov: number; lon: number; lat: number; area: number
  pop: number; pop0: number; density: number; kind: Kind; rug: number
  fiscal: number; reserve: number; debt: number; aging: number; nat: number
  hub: number; hubStrength: number
  entity: number; lock: number; cool: number
  bankrupt: boolean; bankruptWeek: number
  crisis: number; pride: number; ambition: number; trend: number
  geoms: number[]
}
export type EntityStatus = 'independent' | 'negotiating' | 'bankrupt' | 'merged'
export interface Entity {
  id: number; name: string; baseName: string; ruby: string; members: number[]
  merged: boolean; week: number; mtype: '編入' | '新設' | ''; pattern: number
  headline: string; story: string; hq: number; pop: number; sponsor?: string
}
export type EventType = 'merge' | 'council' | 'abort' | 'alliance' | 'withdraw' | 'bankrupt' | 'dispute' | 'shock' | 'year'
export interface SimEvent {
  id: number; week: number; type: EventType; title: string; body: string
  units: number[]; entity: number; pattern: number
}
export interface Council {
  id: number; leader: number; members: number[]; start: number
  phase: 'council' | 'referendum' | 'pending'; phaseEnd: number; cohesion: number
  hq: boolean; nameDispute: boolean; fiscalDispute: boolean
  forced: boolean; effective: number; causes: string[]
}
export interface Rel {
  rs: number; T: number; C: number; H: number; F: number; G: number
}
export interface YearStat { year: number; count: number; mergedUnits: number; pop: number }

// ───────────────────────── 定数 ─────────────────────────
export const THRESHOLDS: { pop: number; label: string; bonus: number }[] = [
  { pop: 5000, label: '町村の存続ライン（役場機能の維持）', bonus: 0.15 },
  { pop: 10000, label: '診療所・小学校の維持', bonus: 0.25 },
  { pop: 30000, label: '総合病院・高校の維持', bonus: 0.3 },
  { pop: 50000, label: '市制要件・福祉事務所設置', bonus: 0.7 },
  { pop: 100000, label: '大型商業・専門医療の集積', bonus: 0.4 },
  { pop: 200000, label: '中核市（保健所設置）', bonus: 0.6 },
  { pop: 300000, label: '広域拠点都市', bonus: 0.4 },
  { pop: 500000, label: '政令市への足がかり', bonus: 0.5 },
  { pop: 1000000, label: '百万都市', bonus: 0.3 },
]
const KINDS: Kind[] = ['industrial', 'residential', 'commercial', 'tourism', 'agri']
const KMAT: number[][] = [
  [0.3, 0.95, 0.55, 0.45, 0.7],
  [0.95, 0.35, 0.7, 0.5, 0.55],
  [0.55, 0.7, 0.35, 0.75, 0.8],
  [0.45, 0.5, 0.75, 0.3, 0.6],
  [0.7, 0.55, 0.8, 0.6, 0.3],
]
const GRUDGE_REASONS = [
  '平成の合併協議が破談になった過去', '市制施行時に分離独立した経緯', '旧本庁舎の位置を巡る対立', '水利権・ごみ処理場を巡る長年の争い',
  '議会同士が決裂した過去の公開討論', '合併後の名称で揉めた過去',
]

const NAT0 = -0.0015
export const START_YEAR = 2025
export const TOTAL_WEEKS = 25 * 52

const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x)
const sigmoid = (z: number) => 1 / (1 + Math.exp(-z))
const stem = (n: string) => n.replace(/[市町村区]$/, '')
const kanaStem = (r: string) => r.replace(/(し|まち|ちょう|むら|そん|く)$/, '')

function mulberry32(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function weekToDate(week: number) {
  const d = new Date(Date.UTC(START_YEAR, 0, 1) + week * 7 * 86400000)
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }
}
export const fmtDate = (week: number) => {
  const { y, m, d } = weekToDate(week)
  return `${y}年${m}月${d}日`
}

export function nextThreshold(pop: number) {
  for (const t of THRESHOLDS) if (pop < t.pop) return t
  return { pop: pop * 1.2, label: '現状規模の維持', bonus: 0 }
}
function scaleUtility(p: number) {
  let u = Math.log(p)
  for (const t of THRESHOLDS) if (p >= t.pop) u += t.bonus
  return u
}

// ───────────────────────── エンジン ─────────────────────────
export class Sim {
  seed: number
  rng: () => number
  N: number
  units: Unit[] = []
  adj: Edge[][] = []
  edges: Edge[] = []
  edgeMap = new Map<number, Edge>()
  entities: Entity[] = []
  councils: Council[] = []
  events: SimEvent[] = []
  geomUnit: number[]
  provs: string[]
  week = 0
  version = 0 // 地図再描画が必要な変化（合併・状態変化）のカウンタ
  mergedUnits = 0
  mergedEntities = 0
  aborts = 0
  alliances = 0
  bankrupts = 0
  absorbs = 0
  equals = 0
  patternCounts = [0, 0, 0, 0, 0, 0, 0]
  yearStats: YearStat[] = []
  usedStems = new Set<string>()
  usedGeo = new Set<string>()
  epop: Float64Array
  popHist: Float32Array
  nextEventId = 1
  nextCouncilId = 1
  prefCenter: { x: number; y: number }[] = []

  constructor(seed = 20250401) {
    this.seed = seed
    this.rng = mulberry32(seed)
    this.N = raw.units.length
    this.geomUnit = raw.geomUnit
    this.provs = raw.provs
    this.epop = new Float64Array(this.N * 2 + 10)
    this.popHist = new Float32Array(this.N * 27)
    this.init()
  }

  private rnd(a = 0, b = 1) { return a + (b - a) * this.rng() }
  private gauss() { return (this.rng() + this.rng() + this.rng() + this.rng() - 2) * 1.7 }
  private pick<T>(arr: T[]): T { return arr[Math.floor(this.rng() * arr.length)] }
  private ekey(a: number, b: number) { return a < b ? a * 4096 + b : b * 4096 + a }

  private init() {
    const N = this.N
    // ── ユニット生成
    this.units = raw.units.map((r, i) => {
      const density = r.pop / Math.max(r.a, 1)
      const rug = clamp(0.1 + 0.2 * this.rng() + 0.65 * (1 - Math.min(1, Math.pow(density / 400, 0.35))))
      const aging = clamp(0.42 - 0.06 * Math.log10(density + 1) + (r.pop < 5000 ? 0.05 : 0) + this.rnd(-0.04, 0.04), 0.2, 0.55)
      return {
        id: i, code: r.c, name: r.n, ruby: r.r, pref: r.p, region: regionOf(r.p), gun: r.g, prov: r.v,
        lon: r.x, lat: r.y, area: r.a, pop: r.pop, pop0: r.pop, density, kind: 'agri' as Kind, rug,
        fiscal: 0.4, reserve: 0.5, debt: 0.4, aging, nat: 0, hub: i, hubStrength: 0,
        entity: i, lock: -1, cool: 0, bankrupt: false, bankruptWeek: -1,
        crisis: 0, pride: 0, ambition: 0, trend: 0, geoms: r.gm,
      }
    })
    const U = this.units
    // ── 隣接グラフ
    this.adj = U.map(() => [])
    for (const [a, b, sea] of raw.edges as number[][]) {
      const e: Edge = {
        a, b, dist: 0, sea: !!sea, mount: 0, T: 0, H: 0, ca: 0, cb: 0, bonus: 0, alliance: false,
        cross: U[a].pref !== U[b].pref, G: 0, reasons: [],
      }
      this.edges.push(e); this.adj[a].push(e); this.adj[b].push(e)
      this.edgeMap.set(this.ekey(a, b), e)
    }
    // 県の重心
    const sums: Record<number, [number, number, number]> = {}
    for (const u of U) { const s = (sums[u.pref] ||= [0, 0, 0]); s[0] += u.lon; s[1] += u.lat; s[2]++ }
    this.prefCenter = PREF_NAMES.map((_, p) => (sums[p] ? { x: sums[p][0] / sums[p][2], y: sums[p][1] / sums[p][2] } : { x: 137, y: 36 }))
    // ── 産業類型（推定）
    for (const u of U) {
      const bigNb = Math.max(0, ...this.adj[u.id].map((e) => U[e.a === u.id ? e.b : e.a].pop))
      const w = [0, 0, 0, 0, 0] // ind res com tou agr
      if (u.pop >= 150000) { w[2] = 0.45; w[0] = 0.35; w[1] = u.density > 1500 ? 0.4 : 0.1 }
      else if (u.density > 900 && bigNb >= 2.5 * u.pop) { w[1] = 0.85; w[0] = 0.08; w[2] = 0.07 }
      else if (u.pop >= 20000 && u.density > 150) { w[0] = 0.38; w[1] = bigNb >= u.pop ? 0.22 : 0.08; w[2] = 0.2; w[3] = 0.07; w[4] = 0.15 }
      else { w[4] = 0.55; w[3] = u.rug > 0.6 ? 0.4 : 0.25; w[0] = 0.1 }
      let r = this.rng() * w.reduce((s, x) => s + x, 0)
      let k = 0
      for (; k < 4; k++) { r -= w[k]; if (r <= 0) break }
      u.kind = KINDS[k]
      // 財政
      const base = { industrial: 0.95, commercial: 0.9, residential: 0.6, tourism: 0.42, agri: 0.27 }[u.kind]
      u.fiscal = clamp(base * (0.8 + 0.12 * Math.log10(u.pop / 10000 + 1)) * this.rnd(0.8, 1.2), 0.08, 1.4)
      u.debt = clamp(0.7 - 0.35 * Math.min(u.fiscal, 1) + this.rnd(-0.2, 0.2))
      u.reserve = clamp(0.25 + 0.35 * Math.min(u.fiscal, 1) + this.rnd(-0.15, 0.25))
      u.nat = NAT0 - 0.07 * (u.aging - 0.2)
    }
    // ── 広域ハブ（人口極化の吸い上げ先）
    const cores = U.filter((u) => u.pop >= 150000)
    for (const u of U) {
      let best = -1, bs = 0, bd = 0
      for (const c of cores) {
        if (c.id === u.id) continue
        const d = this.distKm(u, c)
        if (d > 120) continue
        const s = c.pop / (d * d + 100)
        if (s > bs && c.pop > u.pop * 1.5) { bs = s; best = c.id; bd = d }
      }
      if (best >= 0) { u.hub = best; u.hubStrength = clamp(1.25 - bd / 120) }
    }
    const prefTop: Record<number, Unit> = {}
    for (const u of U) if (!prefTop[u.pref] || u.pop > prefTop[u.pref].pop) prefTop[u.pref] = u
    for (const u of U) {
      if (u.hub === u.id && prefTop[u.pref].id !== u.id && u.pop < 150000) { u.hub = prefTop[u.pref].id; u.hubStrength = 0.35 }
    }
    // ── 辺の静的属性
    for (const e of this.edges) {
      const A = U[e.a], B = U[e.b]
      e.dist = Math.max(2, this.distKm(A, B))
      const eh = this.hash01(e.a, e.b)
      e.mount = clamp(0.5 * (A.rug + B.rug) + 0.5 * (eh - 0.5))
      const road = 0.55 + 0.45 * clamp(Math.log10(A.pop + B.pop) / 6)
      e.T = clamp(road * (1 - 0.8 * e.mount) * (e.sea ? 0.25 : 1) * (e.cross ? 0.92 : 1))
      if (A.gun && A.gun === B.gun) e.H = 1
      else if (A.pref === B.pref && A.prov === B.prov) e.H = 0.7
      else if (A.pref === B.pref) e.H = 0.35
      else if (A.region === B.region) e.H = 0.1
      else e.H = 0
      // 初期の政治的因縁
      const ratio = Math.max(A.pop, B.pop) / Math.max(1, Math.min(A.pop, B.pop))
      const p = A.pop >= 15000 && B.pop >= 15000 && ratio < 3 ? 0.12 : 0.03
      if (this.rng() < p) { e.G = this.rnd(0.35, 0.85); e.reasons.push(this.pick(GRUDGE_REASONS)) }
    }
    this.recomputeCommute()
    // ── 履歴・エンティティ
    for (const u of U) this.popHist[u.id * 27] = u.pop
    this.entities = U.map((u) => ({
      id: u.id, name: u.name, baseName: stem(u.name), ruby: u.ruby, members: [u.id], merged: false, week: 0,
      mtype: '', pattern: -1, headline: '', story: '', hq: u.id, pop: u.pop,
    }))
    for (const u of U) this.usedStems.add(stem(u.name))
    this.updateMetrics()
    this.yearStats.push({ year: START_YEAR, count: N, mergedUnits: 0, pop: this.totalPop() })
  }

  private hash01(a: number, b: number) {
    let h = (a * 73856093) ^ (b * 19349663) ^ this.seed
    h = Math.imul(h ^ (h >>> 13), 0x5bd1e995); h ^= h >>> 15
    return ((h >>> 0) % 10000) / 10000
  }
  private distKm(a: Unit, b: Unit) {
    const dx = (a.lon - b.lon) * 91.2, dy = (a.lat - b.lat) * 111
    return Math.sqrt(dx * dx + dy * dy)
  }
  totalPop() { let s = 0; for (const u of this.units) s += u.pop; return s }
  entityCount() { return this.N - this.mergedUnits + this.mergedEntities }

  // 通勤・通学フロー（重力モデル）
  recomputeCommute() {
    const U = this.units
    for (const u of U) {
      const es = this.adj[u.id]
      if (!es.length) continue
      const ws = es.map((e) => {
        const v = U[e.a === u.id ? e.b : e.a]
        return (Math.sqrt(v.pop) / Math.pow(e.dist, 1.5)) * (e.sea ? 0.3 : 1) * (1 - 0.5 * e.mount)
      })
      const tot = ws.reduce((s, x) => s + x, 0) || 1
      const q = clamp(0.55 - 0.22 * Math.log10(Math.max(u.pop, 100) / 3000), 0.08, 0.5)
      es.forEach((e, k) => {
        const share = q * (ws[k] / tot)
        if (e.a === u.id) e.ca = share; else e.cb = share
      })
    }
  }

  // ───────── ① 関係性スコア ─────────
  relation(i: number, j: number): Rel {
    const e = this.edgeMap.get(this.ekey(i, j))!
    const A = this.units[i], B = this.units[j]
    const T = e.T
    const C = clamp((e.ca + e.cb) / 0.28) * (0.55 + 0.45 * T)
    const H = e.H
    const K = KMAT[KINDS.indexOf(A.kind)][KINDS.indexOf(B.kind)]
    let F = 0.65 * K + 0.35 * (1 - Math.abs(A.debt - B.debt))
    if (Math.abs(A.fiscal - B.fiscal) > 0.35 && Math.max(A.fiscal, B.fiscal) > 0.6) F += 0.1
    F = clamp(F)
    const G = e.G
    const inner = 0.25 * T + 0.3 * C + 0.2 * H + 0.25 * F
    const rs = clamp((0.4 + 0.6 * T) * inner - 0.45 * G + e.bonus - (e.cross ? 0.08 : 0))
    return { rs, T, C, H, F, G }
  }
  relationsOf(id: number) {
    return this.adj[id].map((e) => {
      const j = e.a === id ? e.b : e.a
      return { to: j, ...this.relation(id, j), sea: e.sea, alliance: e.alliance, reasons: e.reasons }
    }).sort((p, q) => q.rs - p.rs)
  }

  // ───────── 状態参照 ─────────
  entityStatus(eid: number): EntityStatus {
    const en = this.entities[eid]
    if (en.merged) return 'merged'
    const u = this.units[en.members[0]]
    if (u.bankrupt) return 'bankrupt'
    if (u.lock >= 0) return 'negotiating'
    return 'independent'
  }
  entityPop(eid: number) {
    const en = this.entities[eid]
    let s = 0
    for (const m of en.members) s += this.units[m].pop
    return s
  }
  entityCrisis(eid: number) {
    const en = this.entities[eid]
    if (en.merged) return 0
    return this.units[en.members[0]].crisis
  }

  // ───────── ログ ─────────
  private log(type: EventType, title: string, body: string, units: number[], entity = -1, pattern = -1) {
    this.events.push({ id: this.nextEventId++, week: this.week, type, title, body, units, entity, pattern })
  }

  // ───────── 月曜: 人口動態（自然増減 + 吸い上げ） ─────────
  private dynamics() {
    const U = this.units
    const ep = this.epop
    ep.fill(0)
    for (const u of U) ep[u.entity] += u.pop
    const attr = (e: number) => Math.pow(Math.log10(1 + ep[e] / 8000), 1.25)
    // 自然増減
    for (const u of U) u.pop = Math.max(0, u.pop * (1 + u.nat / 52))
    const M = 0.006 / 52
    for (const e of this.edges) {
      const A = U[e.a], B = U[e.b]
      const ea = A.entity, eb = B.entity
      const d = attr(eb) - attr(ea)
      const link = e.T * (0.5 + 0.5 * clamp((e.ca + e.cb) / 0.28)) * (e.alliance ? 0.7 : 1)
      if (ea === eb) {
        // 同一自治体内の集約（本庁所在地側への緩やかな集中）
        const dd = Math.log(Math.max(1, B.pop) / Math.max(1, A.pop))
        const f = 0.0006 / 52 * Math.abs(dd) * (link + 0.3)
        if (dd > 0) { const m = A.pop * f; A.pop -= m; B.pop += m } else { const m = B.pop * f; B.pop -= m; A.pop += m }
        continue
      }
      if (Math.abs(d) < 0.05) continue
      if (d > 0) { const m = A.pop * M * (d - 0.05) * link; A.pop -= m; B.pop += m }
      else { const m = B.pop * M * (-d - 0.05) * link; B.pop -= m; A.pop += m }
    }
    // 広域ハブ（都市圏）への極化
    for (const u of U) {
      if (u.hub === u.id) continue
      const h = U[u.hub]
      const m = u.pop * (0.0013 / 52) * u.hubStrength * clamp(1 - attr(u.entity) / 2.6)
      u.pop -= m; h.pop += m
    }
  }

  // ───────── 火曜: 危機度・プライド・拡大志向度 ─────────
  private updateMetrics() {
    const U = this.units
    const yr = Math.floor(this.week / 52)
    for (const u of U) {
      if (u.entity !== u.id) continue
      // 5年（最大）の人口トレンド
      const back = Math.min(yr, 3)
      const past = this.popHist[u.id * 27 + yr - back] || u.pop
      u.trend = back > 0 ? Math.pow(Math.max(u.pop, 1) / Math.max(past, 1), 1 / back) - 1 : u.nat
      // 財政調整基金
      const dr = 0.04 * (u.fiscal - 0.42) - 0.5 * Math.max(0, -u.trend) - 0.02 * (u.debt - 0.5)
      u.reserve = clamp(u.reserve + (dr * 1.6) / 52, -0.2, 1)
      if (this.rng() < 0.00003) {
        const hit = this.rnd(0.1, 0.3)
        u.reserve -= hit
        this.log('shock', `${PREF_NAMES[u.pref]}${u.name}で大規模災害`, `復旧費用で財政調整基金が${Math.round(hit * 100)}ポイント減少。財政状況が悪化した。`, [u.id], u.id)
      }
      // 危機度
      const sPop = 1 / (1 + Math.pow(u.pop / 15000, 1.2))
      const sFis = clamp(0.6 * (1 - u.fiscal / 0.8) + 0.4 * (1 - u.reserve))
      const sDec = clamp(-u.trend / 0.025)
      const sAge = clamp((u.aging - 0.3) / 0.3)
      const sSvc = clamp(1 - u.pop / 30000)
      u.crisis = clamp(0.3 * sPop + 0.25 * sFis + 0.2 * sDec + 0.15 * sAge + 0.1 * sSvc)
      // プライド
      let maxNb = 0, gs = 0
      for (const e of this.adj[u.id]) {
        const v = U[e.a === u.id ? e.b : e.a]
        if (v.pop > maxNb) maxNb = v.pop
        gs += e.G
      }
      const dominance = u.pop / (u.pop + maxNb + 1)
      const isCity = u.pop >= 50000 || u.name.endsWith('市') ? 1 : 0
      u.pride = clamp(0.3 * clamp(Math.log(Math.max(u.pop, 10)) / Math.log(1e6)) + 0.2 * isCity + 0.2 * Math.min(1, u.fiscal) + 0.15 * dominance + 0.15 * Math.min(1, gs))
      // 拡大志向度
      const tgt = nextThreshold(u.pop).pop
      const gap = (tgt - u.pop) / tgt
      const desire = Math.exp(-2.2 * gap)
      const capacity = clamp(0.5 * Math.min(1, u.fiscal) + 0.5 * clamp(u.reserve))
      u.ambition = clamp(0.4 * desire + 0.2 * capacity + 0.25 * dominance + 0.15 * u.pride)
    }
  }
  private need(u: Unit) { return Math.max(u.crisis, 0.8 * u.ambition) }
  private momentum() {
    const y = START_YEAR + this.week / 52
    return 0.35 + 0.9 * Math.exp(-Math.pow((y - 2035) / 8, 2))
  }

  // ───────── 水曜: 破綻判定と救済合併 ─────────
  private checkBankruptcy() {
    const U = this.units
    for (const u of U) {
      if (u.entity !== u.id) continue
      if (!u.bankrupt && u.reserve <= 0 && u.crisis >= 0.72 && u.lock < 0) {
        u.bankrupt = true; u.bankruptWeek = this.week; this.bankrupts++; this.version++
        this.log('bankrupt', `${PREF_NAMES[u.pref]}${u.name}が財政再生団体に転落`,
          `財政調整基金が枯渇し、実質赤字比率が基準を超過。人口${Math.round(u.pop).toLocaleString()}人。国の管理下で再建、または救済合併先を探す。`, [u.id], u.id)
      }
      if (u.bankrupt && u.lock < 0 && this.week >= u.bankruptWeek + 6 && this.week % 2 === 0) this.tryRescue(u)
    }
  }
  private tryRescue(u: Unit) {
    const U = this.units
    const hosts = this.adj[u.id].map((e) => ({ e, v: U[e.a === u.id ? e.b : e.a] }))
      .filter(({ v }) => v.entity === v.id && v.lock < 0 && !v.bankrupt && v.fiscal >= 0.35)
    if (!hosts.length) return
    let best = hosts[0], bs = -1
    for (const h of hosts) {
      const rs = this.relation(u.id, h.v.id).rs
      const s = 0.6 * rs + 0.4 * Math.min(1, h.v.fiscal)
      if (s > bs) { bs = s; best = h }
    }
    const v = best.v
    const z = 2 * (v.fiscal - 0.4) + 1.5 * (v.ambition - 0.3) + this.gauss() * 0.35
    if (this.rng() > sigmoid(z)) return
    const c: Council = {
      id: this.nextCouncilId++, leader: v.id, members: [v.id, u.id], start: this.week, phase: 'pending',
      phaseEnd: this.week, cohesion: 0.6, hq: false, nameDispute: false, fiscalDispute: true, forced: true,
      effective: this.week + Math.floor(this.rnd(13, 26)), causes: [],
    }
    this.councils.push(c); v.lock = c.id; u.lock = c.id; this.version++
    this.log('council', `${v.name}が財政破綻の${u.name}を救済合併へ`, `${v.name}（財政力${v.fiscal.toFixed(2)}）が${u.name}の債務を引き受ける方針で合意。総務大臣の同意を得て${Math.round((c.effective - this.week))}週後の施行を目指す。`, [v.id, u.id], -1)
  }

  // ───────── 金曜: 新規提案（オファー） ─────────
  private proposals() {
    const U = this.units
    const M = this.momentum()
    const order: number[] = []
    for (const u of U) if (u.entity === u.id && u.lock < 0 && u.cool <= this.week && !u.bankrupt) order.push(u.id)
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); const t = order[i]; order[i] = order[j]; order[j] = t }
    for (const id of order) {
      const u = U[id]
      if (u.lock >= 0) continue
      const need = this.need(u)
      const pAct = M * 0.55 * (0.0025 + 0.022 * need * need)
      if (this.rng() > pAct) continue
      const seeker = u.crisis >= 0.55
      if (!seeker && u.ambition < 0.4) continue
      this.makeOffer(u, seeker)
    }
  }
  private makeOffer(u: Unit, seeker: boolean) {
    const U = this.units
    const cands: { v: Unit; rs: number; o: number }[] = []
    for (const e of this.adj[u.id]) {
      const v = U[e.a === u.id ? e.b : e.a]
      if (v.entity !== v.id || v.lock >= 0 || v.cool > this.week + 40) continue
      const rel = this.relation(u.id, v.id)
      if (rel.rs < 0.28) continue
      const dU = clamp((scaleUtility(u.pop + v.pop) - scaleUtility(u.pop)) / 2)
      let o: number
      if (seeker) {
        const hostFit = clamp(0.6 * Math.min(1, v.fiscal) + 0.4 * (v.pop > u.pop ? 1 : 0.3))
        o = 0.5 * rel.rs + 0.3 * hostFit + 0.2 * u.crisis
      } else {
        o = 0.55 * rel.rs + 0.25 * dU + 0.2 * this.need(u) - 0.25 * u.pride * (v.pop > u.pop * 2 ? 1 : 0)
      }
      cands.push({ v, rs: rel.rs, o })
    }
    if (!cands.length) return
    cands.sort((p, q) => q.o - p.o)
    const theta = seeker ? 0.42 - 0.1 * u.crisis : 0.5 - 0.1 * u.ambition
    if (cands[0].o < theta) { u.cool = this.week + Math.floor(this.rnd(8, 20)); return }
    const invitees = [cands[0]]
    for (const c of cands.slice(1)) {
      if (invitees.length >= 3) break
      if (c.o >= theta + 0.03) invitees.push(c)
    }
    const accepted: Unit[] = []
    const refusers: Unit[] = []
    for (const c of invitees) {
      if (this.accepts(c.v, u, c.rs)) accepted.push(c.v); else refusers.push(c.v)
    }
    for (const r of refusers) {
      const e = this.edgeMap.get(this.ekey(u.id, r.id))!
      e.G = clamp(e.G + 0.04)
      r.cool = Math.max(r.cool, this.week + Math.floor(this.rnd(13, 30)))
    }
    if (!accepted.length) {
      u.cool = this.week + Math.floor(this.rnd(13, 39))
      return
    }
    const members = [u, ...accepted]
    const avgRs = accepted.reduce((s, v) => s + this.relation(u.id, v.id).rs, 0) / accepted.length
    const c: Council = {
      id: this.nextCouncilId++, leader: u.id, members: members.map((m) => m.id), start: this.week, phase: 'council',
      phaseEnd: this.week + Math.floor(this.rnd(14, 44)), cohesion: avgRs, hq: false, nameDispute: false, fiscalDispute: false,
      forced: false, effective: 0, causes: [],
    }
    for (const m of members) m.lock = c.id
    this.councils.push(c); this.version++
    const names = members.map((m) => m.name).join('・')
    this.log('council', `${names}が合併協議会を設置`,
      `${u.name}（${seeker ? `危機度${u.crisis.toFixed(2)}・救済を求め` : `拡大志向${u.ambition.toFixed(2)}・${nextThreshold(u.pop).label}を目指し`}）が呼びかけ、${accepted.length + 1}団体で協議開始。平均相性スコア${avgRs.toFixed(2)}。`,
      members.map((m) => m.id))
  }

  // ───────── ④ 受諾判定 ─────────
  accepts(j: Unit, i: Unit, rs: number): boolean {
    const rel = this.relation(i.id, j.id)
    const dUj = clamp((scaleUtility(i.pop + j.pop) - scaleUtility(j.pop)) / 2)
    const humil = j.pop < i.pop ? clamp(Math.log(i.pop / Math.max(1, j.pop)) / Math.log(5)) : 0
    const noise = this.gauss() * 0.35
    let z: number
    if (j.pop < i.pop * 1.5) {
      // ゲスト（吸収される・対等寄り）
      z = 4.5 * (rs - 0.45) + 2.6 * (j.crisis - 0.35) - 2.4 * j.pride * humil - 1.5 * rel.G + 0.8 * (i.fiscal - j.fiscal) + noise
    } else {
      // ホスト（吸収する側）
      z = 4.5 * (rs - 0.45) + 2.0 * (j.ambition - 0.3) - 1.8 * Math.max(0, i.crisis - 0.5) * (1 - Math.min(1, j.fiscal)) + 0.6 * dUj - 1.2 * rel.G - 0.8 * j.pride * (j.pop < i.pop * 2 ? 1 : 0) + noise
    }
    return this.rng() < sigmoid(z)
  }

  // ───────── 木曜: 協議の進行 ─────────
  private progressCouncils() {
    const U = this.units
    for (const c of this.councils) {
      if (c.phase === 'council') {
        const ms = c.members.map((m) => U[m])
        const avgPride = ms.reduce((s, m) => s + m.pride, 0) / ms.length
        const pops = ms.map((m) => m.pop).sort((a, b) => b - a)
        const closeness = clamp(1.4 - Math.log(pops[0] / Math.max(1, pops[1])) / Math.log(4))
        if (this.rng() < 0.05) {
          const wHq = avgPride * closeness * 1.4
          const wName = avgPride * (0.4 + 0.6 * closeness)
          const dd = Math.max(...ms.map((m) => m.debt)) - Math.min(...ms.map((m) => m.debt))
          const wFis = dd * 1.2
          const wGood = c.cohesion * 0.9
          const tot = wHq + wName + wFis + wGood
          let r = this.rng() * tot
          const nm = ms.map((m) => m.name).join('・')
          if ((r -= wHq) < 0) {
            c.hq = true; c.cohesion -= 0.12; c.causes.push('本庁舎の位置')
            this.log('dispute', `${nm}協議会で本庁舎争い`, `新庁舎の設置場所を巡り各議会が譲らず、協議は難航。相性の高さだけでは調整しきれない。`, c.members)
          } else if ((r -= wName) < 0) {
            c.nameDispute = true; c.cohesion -= 0.08; c.causes.push('新市名')
            this.log('dispute', `${nm}協議会で新名称を巡り紛糾`, `「うちの名前を残せ」と各住民団体が署名活動を展開。名称案が決まらない。`, c.members)
          } else if ((r -= wFis) < 0) {
            c.fiscalDispute = true; c.cohesion -= 0.1; c.causes.push('債務負担の格差')
            this.log('dispute', `${nm}協議会で債務負担の格差が表面化`, `地方債残高の差が大きく、「借金を肩代わりさせられる」との反発が出ている。`, c.members)
          } else {
            c.cohesion = clamp(c.cohesion + 0.05)
          }
        }
        if (c.cohesion <= 0.05) { this.abortCouncil(c); continue }
        if (this.week >= c.phaseEnd) { c.phase = 'referendum'; c.phaseEnd = this.week + Math.floor(this.rnd(6, 10)) }
      } else if (c.phase === 'referendum' && this.week >= c.phaseEnd) {
        this.resolveReferendum(c)
      }
    }
    this.councils = this.councils.filter((c) => c.members.length > 0)
  }
  private release(c: Council, coolMin: number, coolMax: number) {
    for (const m of c.members) {
      const u = this.units[m]
      if (u.lock === c.id) { u.lock = -1; u.cool = this.week + Math.floor(this.rnd(coolMin, coolMax)) }
    }
  }
  private abortCouncil(c: Council) {
    const U = this.units
    const cause = c.causes.length ? c.causes[c.causes.length - 1] : '住民投票での否決'
    const L = U[c.leader]
    for (const m of c.members) {
      if (m === c.leader) continue
      const e = this.edgeMap.get(this.ekey(c.leader, m))
      if (e) {
        e.G = clamp(e.G + 0.3)
        e.reasons.push(`${fmtDate(this.week).slice(0, 4)}年の合併協議が「${cause}」で破談`)
      }
    }
    this.aborts++
    this.log('abort', `${c.members.map((m) => U[m].name).join('・')}の合併協議が破談`, `${cause}を巡る対立が解消せず、協議会は解散。${L.name}との間に新たな遺恨が残った。協議期間${this.week - c.start}週。`, c.members)
    this.release(c, 52, 156)
    c.members = []
    this.version++
  }
  private resolveReferendum(c: Council) {
    const U = this.units
    const yes: number[] = [], no: number[] = []
    for (const m of c.members) {
      const u = U[m]
      if (m === c.leader) { yes.push(m); continue }
      const rs = this.relation(c.leader, m).rs
      const coh = c.cohesion + (rs - 0.5) * 0.4
      const humil = u.pop < U[c.leader].pop ? clamp(Math.log(U[c.leader].pop / Math.max(1, u.pop)) / Math.log(5)) : 0
      const z = 6 * (coh - 0.35) + 2.5 * (u.crisis - 0.3) - 1.2 * u.pride * humil + this.gauss() * 0.4
      if (this.rng() < sigmoid(z)) yes.push(m); else no.push(m)
    }
    if (yes.length >= 2) {
      for (const m of no) {
        const u = U[m]
        u.lock = -1; u.cool = this.week + Math.floor(this.rnd(52, 130))
        const e = this.edgeMap.get(this.ekey(c.leader, m))
        if (e) { e.G = clamp(e.G + 0.2); e.reasons.push('住民投票で合併から離脱') }
        this.log('withdraw', `${u.name}が住民投票で合併から離脱`, `${u.name}は住民投票で反対多数となり、協議会から脱退。残る${yes.length}団体で合併へ進む。`, [m, ...yes])
      }
      c.members = yes
      this.version++
      c.phase = 'pending'
      c.effective = this.week + Math.floor(this.rnd(12, 26))
    } else if (c.cohesion >= 0.2) {
      this.alliance(c)
    } else {
      this.abortCouncil(c)
    }
  }
  private alliance(c: Council) {
    const U = this.units
    const kinds = ['連携協約', '定住自立圏の形成', '広域連合による事務共同処理']
    const k = this.pick(kinds)
    for (const m of c.members) {
      if (m === c.leader) continue
      const e = this.edgeMap.get(this.ekey(c.leader, m))
      if (e) { e.bonus = Math.min(0.25, e.bonus + 0.08); e.alliance = true; e.G = clamp(e.G - 0.1) }
    }
    for (const m of c.members) { const u = U[m]; u.reserve = clamp(u.reserve + 0.04, -0.2, 1) }
    this.alliances++
    this.log('alliance', `${c.members.map((m) => U[m].name).join('・')}が${k}を締結`,
      `合併には至らなかったが、医療・消防・ごみ処理など一部の事務を共同化することで合意。相性スコアが向上し、人口流出の勢いも緩和される。`, c.members)
    this.release(c, 26, 78)
    c.members = []
    this.version++
  }

  // ───────── 土曜: 合併の施行と命名 ─────────
  private finalizeMergers() {
    for (const c of this.councils) {
      if (c.phase === 'pending' && this.week >= c.effective && c.members.length >= 2) {
        this.completeMerge(c)
        c.members = []
      }
    }
  }
  private completeMerge(c: Council) {
    const U = this.units
    const ms = c.members.map((m) => U[m]).sort((a, b) => b.pop - a.pop)
    const host = ms[0]
    const sumOthers = ms.slice(1).reduce((s, m) => s + m.pop, 0)
    const ratio = host.pop / Math.max(1, ms[1].pop)
    const mtype: '編入' | '新設' = c.forced || ratio >= 3 || host.pop / Math.max(1, sumOthers) >= 1.5 ? '編入' : '新設'
    const totalPop = ms.reduce((s, m) => s + m.pop, 0)
    const suffix = totalPop >= 50000 ? '市' : totalPop >= 3000 ? '町' : '村'
    // 辺の統計
    let cAvg = 0, fAvg = 0, tAvg = 0, hAvg = 0, gMax = 0, n = 0
    const reasons: string[] = []
    for (let a = 0; a < ms.length; a++) for (let b = a + 1; b < ms.length; b++) {
      const e = this.edgeMap.get(this.ekey(ms[a].id, ms[b].id))
      if (!e) continue
      const rel = this.relation(ms[a].id, ms[b].id)
      cAvg += rel.C; fAvg += rel.F; tAvg += rel.T; hAvg += rel.H; n++
      if (e.G > gMax) gMax = e.G
      if (e.G >= 0.3 && e.reasons.length) reasons.push(e.reasons[0])
    }
    if (n === 0) {
      for (const m of ms.slice(1)) {
        const rel = this.relation(host.id, m.id); cAvg += rel.C; fAvg += rel.F; tAvg += rel.T; hAvg += rel.H; n++
      }
    }
    cAvg /= n; fAvg /= n; tAvg /= n; hAvg /= n
    const avgCrisis = ms.reduce((s, m) => s + m.crisis, 0) / ms.length
    const avgPride = ms.reduce((s, m) => s + m.pride, 0) / ms.length
    const avgFis = ms.reduce((s, m) => s + m.fiscal, 0) / ms.length
    const avgRes = ms.reduce((s, m) => s + m.reserve, 0) / ms.length
    const avgRug = ms.reduce((s, m) => s + m.rug, 0) / ms.length
    const anyBank = ms.some((m) => m.bankrupt)
    const crossPref = new Set(ms.map((m) => m.pref)).size > 1
    const sameGun = ms[0].gun !== '' && ms.every((m) => m.gun === ms[0].gun)
    const sameProv = ms.every((m) => m.prov === ms[0].prov && m.pref === ms[0].pref)

    // 7パターンの重み
    const w = [0, 0, 0, 0, 0, 0, 0]
    w[0] = mtype === '編入' ? 3 + (ratio >= 5 ? 2 : 0) + (host.pop >= 300000 ? 12 : 0) : 0.1
    w[1] = (sameGun ? 1.6 : 0) + (sameProv ? 0.5 : 0) + hAvg * 0.5
    w[2] = (avgRug > 0.45 ? 0.9 : 0.5) + (sameGun ? 0 : 0.3)
    w[3] = (c.hq ? 1.8 : 0) + (c.nameDispute ? 2 : 0) + gMax * 2 + (avgPride > 0.55 && ratio < 2 ? 1 : 0)
    w[4] = (avgCrisis > 0.6 ? 1.5 : 0) + (anyBank ? 3 : 0) + (avgFis < 0.3 && avgRes < 0.25 ? 1 : 0)
    w[5] = ratio < 2.5 && mtype === '新設' && ms.length === 2 ? 0.9 : 0.1
    w[6] = 0.5 + (crossPref ? 0.6 : 0) + (hAvg < 0.3 ? 0.4 : 0)
    if (c.forced) { w[0] += 1; w[4] += 1 }
    if (mtype === '編入' && !c.hq && !c.nameDispute) for (let k = 1; k < 7; k++) w[k] *= 0.45

    let pattern = 6
    let base = ''
    let extra: Record<string, string> = {}
    const tried = new Set<number>()
    for (let attempt = 0; attempt < 7; attempt++) {
      const tot = w.reduce((s, x, k) => s + (tried.has(k) ? 0 : x), 0)
      if (tot <= 0) break
      let r = this.rng() * tot
      let k = 0
      for (; k < 7; k++) { if (tried.has(k)) continue; r -= w[k]; if (r <= 0) break }
      if (k >= 7) k = 6
      tried.add(k)
      const res = this.genName(k, ms, host, avgRug, ratio)
      if (res) { pattern = k; base = res.name; extra = res.extra; break }
    }
    if (!base) {
      pattern = 6
      base = this.genName(6, ms, host, avgRug, ratio)?.name || `${stem(host.name)}広域`
    }
    // 本庁舎
    extra.why = c.nameDispute ? 'name' : c.hq ? 'hq' : gMax >= 0.3 ? 'grudge' : 'pride'
    let hq = host.id
    if (c.hq && ms.length >= 2 && this.rng() < 0.6) hq = ms[1].id
    let name = base + suffix
    if (pattern === 0 && stem(name) === stem(host.name)) name = base + suffix
    this.usedStems.add(base)

    const eid = this.entities.length
    const ent: Entity = {
      id: eid, name, baseName: base, ruby: '', members: ms.map((m) => m.id), merged: true, week: this.week, mtype, pattern,
      headline: '', story: '', hq, pop: totalPop, sponsor: extra.sponsor,
    }
    // 由来
    const memNames = ms.map((m) => m.name)
    const ctx: string[] = []
    if (reasons.length) ctx.push(`「${reasons[0]}」という長年の因縁を乗り越えての合併となった。`)
    if (cAvg > 0.6) ctx.push('両地域は通勤・通学で一体化した生活圏で、日常の往来が合併を後押しした。')
    if (fAvg > 0.7) {
      const ind = ms.find((m) => m.kind === 'industrial'), res = ms.find((m) => m.kind === 'residential')
      ctx.push(ind && res ? `${ind.name}の工業税収と${res.name}の住宅人口が補い合う、ギブアンドテイクの関係が成立した。` : '産業構造の補完性が高く、財政面のメリットが大きいと判断された。')
    }
    if (tAvg < 0.45) ctx.push(crossPref ? '県境と山地を越える合併で、交通網の整備が最大の課題として残る。' : '山間・海を隔てた交通の不便さは、新たな幹線道路の整備で補う方針。')
    if (avgCrisis > 0.6) ctx.push('人口減少と財政難が決断を後押しした。')
    if (c.forced) ctx.push('財政再生団体となった旧自治体の債務は、新自治体が国の支援のもとで引き継ぐ。')
    if (c.hq) ctx.push(`本庁舎は${U[hq].name}に置き、${hq === host.id ? ms[1].name : host.name}は総合支所として存続することで決着した。`)
    ent.story = this.originStory(pattern, ent, ms, host, ratio, extra) + ctx.slice(0, 3).join('')
    const typeJa = mtype === '編入' ? (pattern === 0 ? `${host.name}が${ms.slice(1).map((m) => m.name).join('・')}を編入` : `${memNames.join('・')}が編入合併`) : `${memNames.join('・')}が新設合併`
    ent.headline = `${typeJa}、「${name}」${pattern === 0 ? '体制へ' : 'が誕生'}`
    ent.ruby = ''
    this.entities.push(ent)
    for (const m of ms) { m.entity = eid; m.lock = -1; m.bankrupt = false; m.reserve = clamp(m.reserve + 0.1, -0.2, 1) }
    this.mergedUnits += ms.length; this.mergedEntities++
    this.patternCounts[pattern]++
    if (mtype === '編入') this.absorbs++; else this.equals++
    this.version++
    this.log('merge', `【${mtype}合併】${ent.headline}（人口${Math.round(totalPop).toLocaleString()}人）`, ent.story, ms.map((m) => m.id), eid, pattern)
  }

  // ───────── ⑤ 命名 ─────────
  private free(base: string) { return !this.usedStems.has(base) && base.length >= 1 }
  private genName(k: number, ms: Unit[], host: Unit, avgRug: number, ratio: number): { name: string; extra: Record<string, string> } | null {
    const prefName = PREF_NAMES[host.pref]
    switch (k) {
      case 0: return { name: stem(host.name), extra: {} }
      case 1: {
        const gun = ms.every((m) => m.gun === ms[0].gun) && ms[0].gun ? stem(ms[0].gun.replace(/郡$/, '')) : ''
        if (gun && this.free(gun)) return { name: gun, extra: { src: `旧${ms[0].gun}` } }
        const prov = this.provs[ms[0].prov]
        if (prov && this.free(prov)) return { name: prov, extra: { src: `旧${prov}国` } }
        return null
      }
      case 2: {
        const feats = (GEO_FEATURES[host.pref] || []).filter(([n]) => !this.usedGeo.has(n + host.pref) && this.free(n))
        if (!feats.length) return null
        // 山地が多ければ山を優先、そうでなければ川・湖・海
        const pref = feats.filter(([, t]) => (avgRug > 0.45 ? ['山', '岳', '台'] : ['川', '湖', '海', '湾', '灘']).includes(t))
        const f = this.pick(pref.length ? pref : feats)
        this.usedGeo.add(f[0] + host.pref)
        return { name: f[0], extra: { geo: `${f[0]}${f[1]}`, geoType: f[1] } }
      }
      case 3: {
        const kana = ms.map((m) => kanaStem(m.ruby))
        const opts: string[] = []
        if (this.rng() < 0.3 && kana.length >= 2 && kana[0].length >= 2 && kana[1].length >= 2) {
          opts.push(kana[0].slice(0, 2) + kana[1].slice(-2))
          opts.push(kana[1].slice(0, 2) + kana[0].slice(-2))
        }
        const words = KANA_WORDS.filter((x) => this.free(x))
        for (let t = 0; t < 4 && words.length; t++) opts.push(this.pick(words))
        for (const o of opts) if (o && this.free(o) && /^[ぁ-ん]+$/.test(o)) return { name: o, extra: { blend: opts[0] === o && kana.length >= 2 && o.length === 4 ? '1' : '' } }
        return null
      }
      case 4: {
        const sp = SPONSORS.filter((s) => this.free(s))
        if (!sp.length) return null
        const s = this.pick(sp)
        return { name: s, extra: { sponsor: s, fee: (this.rnd(0.6, 3.2)).toFixed(1), years: String(this.pick([5, 10, 15, 20])) } }
      }
      case 5: {
        const A = stem(ms[0].name), B = stem(ms[1].name)
        const cs = [A[0] + B[0], A[0] + B[B.length - 1], B[0] + A[A.length - 1], A[A.length - 1] + B[B.length - 1], B[0] + A[0]]
        for (const c of cs) if (c.length === 2 && c[0] !== c[1] && this.free(c) && !/^[ぁ-ん]+$/.test(c)) return { name: c, extra: { a: c[0], b: c[1], A: ms[0].name, B: ms[1].name } }
        return null
      }
      default: {
        void ratio; void prefName
        const cen = this.prefCenter[host.pref]
        const cx = ms.reduce((s, m) => s + m.lon, 0) / ms.length, cy = ms.reduce((s, m) => s + m.lat, 0) / ms.length
        const dx = (cx - cen.x) * 0.82, dy = cy - cen.y
        const dir = Math.abs(dx) < 0.12 && Math.abs(dy) < 0.12 ? '中央' : Math.abs(dy) > Math.abs(dx) ? (dy > 0 ? '北' : '南') : dx > 0 ? '東' : '西'
        const prov = this.provs[host.prov]
        if (this.rng() < 0.45 && prov && this.free(dir + prov)) return { name: dir + prov, extra: { dir, prov } }
        const aus = AUSPICIOUS.filter((x) => this.free(x))
        if (aus.length) return { name: this.pick(aus), extra: { aus: '1' } }
        if (this.free(dir + stem(host.name))) return { name: dir + stem(host.name), extra: { dir } }
        return { name: stem(host.name) + '広域', extra: {} }
      }
    }
  }
  private originStory(p: number, ent: Entity, ms: Unit[], host: Unit, ratio: number, x: Record<string, string>): string {
    const names = ms.map((m) => m.name)
    const small = ms.slice(1).map((m) => m.name).join('・')
    switch (p) {
      case 0: return `人口${Math.round(host.pop).toLocaleString()}人の${host.name}が${small}を編入。人口差は${ratio.toFixed(1)}倍と大きく、名称は規模の大きい${host.name}を継承した。`
      case 1: return `${names.join('・')}はいずれも${x.src}にゆかりがあり、歴史的な一体感から「${ent.baseName}」を新名称に採用。`
      case 2: {
        const t = x.geoType
        const where = t === '山' || t === '岳' || t === '台' ? 'の山麓' : t === '川' ? 'の流域' : t === '湖' ? 'の湖畔' : '沿岸'
        return `特定の自治体名を避け、${PREF_NAMES[host.pref]}を代表する自然地名「${x.geo}」から命名。${names.join('・')}は${x.geo}${where}に連なる地域である。`
      }
      case 3: {
        const why = x.why === 'name' ? '新名称を巡って旧自治体の主張が真っ向から対立し' : x.why === 'hq' ? '本庁舎の位置を巡る対立が名称協議にも飛び火し' : x.why === 'grudge' ? '過去の因縁から互いに一歩も譲れず' : '双方のプライドが衝突し'
        return `${why}、どの旧町名にも偏らない「${ent.baseName}」とひらがな表記にすることで妥協した。${x.blend ? '旧名の音を一部ずつ組み合わせている。' : ''}`
      }
      case 4: return `財政難を背景に、${x.sponsor}と${x.years}年間・年額${x.fee}億円のネーミングライツ契約を締結。新市名は「${ent.baseName}」となった。住民の間には賛否が割れたが、契約金は公共施設の維持管理に充当される。`
      case 5: return `${x.A}の「${x.a}」と${x.B}の「${x.b}」から一字ずつ取った折衷名「${ent.baseName}」。どちらの名も残したいという双方の思いを形にした。`
      default: return x.aus ? `新しい門出を祝し、縁起のよい言葉から「${ent.baseName}」と命名。` : `地域の広がりを表すため、${x.dir}を冠して「${ent.baseName}」と命名。`
    }
  }

  // ───────── 日曜: 年次処理 ─────────
  private yearEnd() {
    const U = this.units
    const yr = Math.floor(this.week / 52) + 1
    for (const u of U) {
      this.popHist[u.id * 27 + Math.min(yr, 26)] = u.pop
      u.aging = Math.min(0.6, u.aging + 0.004)
      u.nat = NAT0 - 0.07 * (u.aging - 0.2)
    }
    for (const e of this.edges) { e.G *= 0.96; if (e.G < 0.02) e.G = 0 }
    this.recomputeCommute()
    this.yearStats.push({ year: START_YEAR + yr, count: this.entityCount(), mergedUnits: this.mergedUnits, pop: this.totalPop() })
    this.log('year', `${START_YEAR + yr}年を迎える: 全国の市区町村数は${this.entityCount().toLocaleString()}`,
      `合併済み自治体${this.mergedEntities}（関与した旧自治体${this.mergedUnits}）／総人口${Math.round(this.totalPop() / 10000).toLocaleString()}万人／破談${this.aborts}件・連携協約${this.alliances}件・財政破綻${this.bankrupts}件`, [])
  }

  // ───────── 1週間を進める ─────────
  step() {
    if (this.week >= TOTAL_WEEKS) return
    this.dynamics()        // 月: 人口動態
    this.updateMetrics()   // 火: 指標更新
    this.checkBankruptcy() // 水: 破綻判定
    this.progressCouncils()// 木: 協議進行
    this.proposals()       // 金: 新規提案
    this.finalizeMergers() // 土: 施行・命名
    if ((this.week + 1) % 52 === 0) this.yearEnd() // 日: 年次処理
    this.week++
  }
  get finished() { return this.week >= TOTAL_WEEKS }
}
