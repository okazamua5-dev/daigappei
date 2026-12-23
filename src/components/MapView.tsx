import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as topojson from 'topojson-client'
import topoRaw from '../data/topo.json'
import raw from '../data/munis.json'
import type { Sim } from '../sim/engine'
import { PREF_NAMES } from '../data/names'

export type ColorMode = 'status' | 'pop' | 'crisis'

const COS = Math.cos((36 * Math.PI) / 180)
const OKI = { dx: -2.2, dy: 8 } // 沖縄県は九州の西に移動表示（地図の慣例）
const wxf = (lon: number, pref: number) => (lon + (pref === 47 ? OKI.dx : 0)) * COS
const wyf = (lat: number, pref: number) => -(lat + (pref === 47 ? OKI.dy : 0))

interface Geo {
  paths: Path2D[]
  rings: Float32Array[][] // geom -> rings -> [x,y,...]
  bbox: Float32Array[] // minx,miny,maxx,maxy
  geomUnit: number[]
  geomPref: number[]
  buildMesh: (filter: (a: number, b: number) => boolean) => Path2D
}

let geoCache: Geo | null = null
function getGeo(): Geo {
  if (geoCache) return geoCache
  const topo = topoRaw as any
  const objName = Object.keys(topo.objects)[0]
  const obj = topo.objects[objName]
  const fc: any = topojson.feature(topo, obj)
  const geomUnit: number[] = raw.geomUnit
  const geomPref = geomUnit.map((u) => raw.units[u].p)
  const paths: Path2D[] = []
  const rings: Float32Array[][] = []
  const bbox: Float32Array[] = []
  fc.features.forEach((f: any, gi: number) => {
    const pref = geomPref[gi]
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
    const p = new Path2D()
    const rs: Float32Array[] = []
    let minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9
    for (const poly of polys) {
      for (const ring of poly) {
        const arr = new Float32Array(ring.length * 2)
        ring.forEach((pt: number[], i: number) => {
          const x = wxf(pt[0], pref), y = wyf(pt[1], pref)
          arr[i * 2] = x; arr[i * 2 + 1] = y
          if (i === 0) p.moveTo(x, y); else p.lineTo(x, y)
          if (x < minx) minx = x
          if (x > maxx) maxx = x
          if (y < miny) miny = y
          if (y > maxy) maxy = y
        })
        p.closePath()
        rs.push(arr)
      }
    }
    paths.push(p); rings.push(rs); bbox.push(new Float32Array([minx, miny, maxx, maxy]))
  })
  const geoms: any[] = obj.geometries
  const idx = new Map<any, number>(geoms.map((g, i) => [g, i]))
  const oki = geoms.filter((_, i) => geomPref[i] === 47)
  const rest = geoms.filter((_, i) => geomPref[i] !== 47)
  const okiObj = { type: 'GeometryCollection', geometries: oki }
  const restObj = { type: 'GeometryCollection', geometries: rest }
  const buildMesh = (filter: (a: number, b: number) => boolean) => {
    const p = new Path2D()
    const add = (o: any, pref: number) => {
      const m: any = topojson.mesh(topo, o, (a: any, b: any) => filter(idx.get(a)!, idx.get(b)!))
      for (const line of m.coordinates) {
        line.forEach((pt: number[], i: number) => {
          const x = wxf(pt[0], pref), y = wyf(pt[1], pref)
          if (i === 0) p.moveTo(x, y); else p.lineTo(x, y)
        })
      }
    }
    add(restObj, 0); add(okiObj, 47)
    return p
  }
  geoCache = { paths, rings, bbox, geomUnit, geomPref, buildMesh }
  return geoCache
}

const REGIONS: { name: string; box: [number, number, number, number] }[] = [
  { name: '全国', box: [121, 30.5, 146, 45.7] },
  { name: '北海道', box: [139.3, 41.3, 146, 45.7] },
  { name: '東北', box: [139, 37, 142.2, 41.6] },
  { name: '関東', box: [138.5, 34.8, 141, 37] },
  { name: '中部', box: [135.5, 34.5, 140, 38.3] },
  { name: '近畿', box: [134, 33.3, 137, 35.8] },
  { name: '中国', box: [130.8, 33.7, 134.5, 35.7] },
  { name: '四国', box: [132, 32.7, 135, 34.5] },
  { name: '九州', box: [129, 30.8, 132.2, 34] },
  { name: '沖縄', box: [121, 31.8, 126.5, 36.2] },
]

function hsl(h: number, s: number, l: number) { return `hsl(${h % 360} ${s}% ${l}%)` }
function ptInRing(r: Float32Array, x: number, y: number) {
  let inside = false
  const n = r.length / 2
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = r[i * 2], yi = r[i * 2 + 1], xj = r[j * 2], yj = r[j * 2 + 1]
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

interface Props {
  sim: Sim
  epoch: number
  mode: ColorMode
  selected: number | null
  focus: { eid: number; n: number } | null
  onSelect: (eid: number | null) => void
}

export function MapView({ sim, epoch, mode, selected, focus, onSelect }: Props) {
  const geo = useMemo(() => getGeo(), [])
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const view = useRef({ k: 30, tx: 0, ty: 0 })
  const size = useRef({ w: 800, h: 600, dpr: 1 })
  const dirty = useRef(true)
  const modeRef = useRef(mode); modeRef.current = mode
  const selRef = useRef(selected); selRef.current = selected
  const simRef = useRef(sim); simRef.current = sim
  const anim = useRef<{ from: typeof view.current; to: typeof view.current; t0: number } | null>(null)
  const [hover, setHover] = useState<{ eid: number; x: number; y: number } | null>(null)
  const hoverGeo = useRef(-1)
  const drag = useRef<{ x: number; y: number; moved: boolean; id: number } | null>(null)
  const cache = useRef({ version: -1, border: null as Path2D | null, pref: null as Path2D | null, week: -999, colors: [] as string[], mode: '' as string })

  const fitBox = useCallback((minx: number, miny: number, maxx: number, maxy: number, pad = 0.92, animate = true) => {
    const { w, h } = size.current
    const bw = Math.max(maxx - minx, 0.05), bh = Math.max(maxy - miny, 0.05)
    const k = Math.min((w * pad) / bw, (h * pad) / bh)
    const to = { k, tx: w / 2 - ((minx + maxx) / 2) * k, ty: h / 2 - ((miny + maxy) / 2) * k }
    if (animate) anim.current = { from: { ...view.current }, to, t0: performance.now() }
    else view.current = to
    dirty.current = true
  }, [])
  const fitRegion = useCallback((box: [number, number, number, number], animate = true) => {
    const [lo0, la0, lo1, la1] = box
    fitBox(lo0 * COS, -la1, lo1 * COS, -la0, 0.96, animate)
  }, [fitBox])

  // サイズ監視
  useEffect(() => {
    const el = wrapRef.current!
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const first = size.current.w === 800 && size.current.h === 600
      size.current = { w: r.width, h: r.height, dpr }
      const c = canvasRef.current!
      c.width = Math.max(1, Math.floor(r.width * dpr)); c.height = Math.max(1, Math.floor(r.height * dpr))
      if (first) fitRegion(REGIONS[0].box, false)
      dirty.current = true
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [fitRegion])

  // 選択エンティティにフォーカス
  useEffect(() => {
    if (!focus) return
    const en = sim.entities[focus.eid]
    if (!en) return
    let minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9
    for (const m of en.members) for (const gi of sim.units[m].geoms) {
      const b = geo.bbox[gi]
      minx = Math.min(minx, b[0]); miny = Math.min(miny, b[1]); maxx = Math.max(maxx, b[2]); maxy = Math.max(maxy, b[3])
    }
    // 近隣も見えるよう余白を確保
    const padx = Math.max((maxx - minx) * 0.9, 0.5), pady = Math.max((maxy - miny) * 0.9, 0.5)
    fitBox(minx - padx, miny - pady, maxx + padx, maxy + pady, 0.98)
  }, [focus, sim, geo, fitBox])

  useEffect(() => { dirty.current = true; cache.current.version = -1; cache.current.week = -999 }, [epoch, mode, selected])

  // ホイールズーム
  useEffect(() => {
    const c = canvasRef.current!
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      anim.current = null
      const r = c.getBoundingClientRect()
      const mx = e.clientX - r.left, my = e.clientY - r.top
      const v = view.current
      const f = Math.exp(-e.deltaY * 0.0015)
      const nk = Math.min(4000, Math.max(8, v.k * f))
      const real = nk / v.k
      view.current = { k: nk, tx: mx - (mx - v.tx) * real, ty: my - (my - v.ty) * real }
      dirty.current = true
    }
    c.addEventListener('wheel', onWheel, { passive: false })
    return () => c.removeEventListener('wheel', onWheel)
  }, [])

  const pick = useCallback((mx: number, my: number) => {
    const v = view.current
    const x = (mx - v.tx) / v.k, y = (my - v.ty) / v.k
    for (let gi = 0; gi < geo.paths.length; gi++) {
      const b = geo.bbox[gi]
      if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue
      let inside = false
      for (const r of geo.rings[gi]) if (ptInRing(r, x, y)) inside = !inside
      if (inside) return gi
    }
    return -1
  }, [geo])

  // 描画ループ
  useEffect(() => {
    let raf = 0
    const ctx = canvasRef.current!.getContext('2d')!
    const unitColor = (): string[] => {
      const s = simRef.current
      const m = modeRef.current
      const eCol: Record<number, string> = {}
      const colorOf = (eid: number) => {
        if (eCol[eid]) return eCol[eid]
        const en = s.entities[eid]
        let c: string
        if (m === 'status') {
          const st = s.entityStatus(eid)
          if (st === 'merged') c = hsl(eid * 137.508, 58, 38 + (eid % 3) * 8)
          else if (st === 'negotiating') c = '#f59e0b'
          else if (st === 'bankrupt') c = '#b91c1c'
          else c = '#2b3a52'
        } else if (m === 'pop') {
          const p = s.entityPop(eid)
          const t = Math.min(1, Math.max(0, (Math.log10(p + 1) - 2.7) / 3.7))
          c = hsl(235 - t * 200, 70, 18 + t * 45)
        } else {
          if (en.merged) c = '#16403c'
          else {
            const cr = s.units[en.members[0]].crisis
            c = hsl(150 - cr * 150, 65, 28 + cr * 12)
          }
        }
        eCol[eid] = c
        return c
      }
      return geo.geomUnit.map((u) => colorOf(s.units[u].entity))
    }
    const frame = () => {
      raf = requestAnimationFrame(frame)
      const s = simRef.current
      const ch = cache.current
      if (anim.current) {
        const a = anim.current
        const t = Math.min(1, (performance.now() - a.t0) / 650)
        const e = 1 - Math.pow(1 - t, 3)
        // k は対数補間
        const k = Math.exp(Math.log(a.from.k) + (Math.log(a.to.k) - Math.log(a.from.k)) * e)
        // 画面中心の世界座標を補間
        const { w, h } = size.current
        const cx0 = (w / 2 - a.from.tx) / a.from.k, cy0 = (h / 2 - a.from.ty) / a.from.k
        const cx1 = (w / 2 - a.to.tx) / a.to.k, cy1 = (h / 2 - a.to.ty) / a.to.k
        const cx = cx0 + (cx1 - cx0) * e, cy = cy0 + (cy1 - cy0) * e
        view.current = { k, tx: w / 2 - cx * k, ty: h / 2 - cy * k }
        dirty.current = true
        if (t >= 1) anim.current = null
      }
      const needData = ch.version !== s.version || ch.mode !== modeRef.current || (modeRef.current !== 'status' && s.week - ch.week >= 4) || ch.week === -999
      if (needData) {
        if (ch.version !== s.version || !ch.border) {
          ch.border = geo.buildMesh((a, b) => a !== b && s.units[geo.geomUnit[a]].entity !== s.units[geo.geomUnit[b]].entity)
        }
        if (!ch.pref) ch.pref = geo.buildMesh((a, b) => a !== b && geo.geomPref[a] !== geo.geomPref[b])
        ch.colors = unitColor()
        ch.version = s.version; ch.week = s.week; ch.mode = modeRef.current
        dirty.current = true
      }
      if (!dirty.current) return
      dirty.current = false
      const { w, h, dpr } = size.current
      const v = view.current
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.fillStyle = '#070d1b'
      ctx.fillRect(0, 0, w, h)
      ctx.setTransform(dpr * v.k, 0, 0, dpr * v.k, dpr * v.tx, dpr * v.ty)
      ctx.lineJoin = 'round'
      const vx0 = -v.tx / v.k, vy0 = -v.ty / v.k, vx1 = (w - v.tx) / v.k, vy1 = (h - v.ty) / v.k
      ctx.lineWidth = 0.7 / v.k
      for (let gi = 0; gi < geo.paths.length; gi++) {
        const b = geo.bbox[gi]
        if (b[2] < vx0 || b[0] > vx1 || b[3] < vy0 || b[1] > vy1) continue
        ctx.fillStyle = ch.colors[gi]
        ctx.strokeStyle = ch.colors[gi]
        ctx.fill(geo.paths[gi], 'evenodd')
        ctx.stroke(geo.paths[gi])
      }
      if (ch.border) { ctx.strokeStyle = 'rgba(4,8,18,0.6)'; ctx.lineWidth = Math.min(1, 0.8 + v.k / 800) / v.k; ctx.stroke(ch.border) }
      if (ch.pref) { ctx.strokeStyle = 'rgba(180,200,230,0.35)'; ctx.lineWidth = 1.2 / v.k; ctx.stroke(ch.pref) }
      // 選択ハイライト
      const sel = selRef.current
      if (sel != null && s.entities[sel]) {
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.4 / v.k
        for (const m of s.entities[sel].members) for (const gi of s.units[m].geoms) ctx.stroke(geo.paths[gi])
      }
      if (hoverGeo.current >= 0) {
        ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.4 / v.k
        const he = s.units[geo.geomUnit[hoverGeo.current]].entity
        for (const m of s.entities[he].members) for (const gi of s.units[m].geoms) ctx.stroke(geo.paths[gi])
      }
      // ラベル
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      const rects: number[][] = []
      let count = 0
      const cand: { eid: number; pop: number }[] = []
      for (const en of s.entities) {
        if (!en.merged && s.units[en.members[0]].pop < 150000) continue
        cand.push({ eid: en.id, pop: s.entityPop(en.id) })
      }
      cand.sort((a, b) => b.pop - a.pop)
      for (const c of cand) {
        if (count > 260) break
        const en = s.entities[c.eid]
        const kMin = c.pop >= 1e6 ? 16 : c.pop >= 3e5 ? 30 : c.pop >= 1e5 ? 52 : c.pop >= 4e4 ? 90 : 150
        if (v.k < kMin) continue
        const hu = s.units[en.hq]
        const sx = wxf(hu.lon, hu.pref) * v.k + v.tx, sy = wyf(hu.lat, hu.pref) * v.k + v.ty
        if (sx < -40 || sx > w + 40 || sy < -10 || sy > h + 10) continue
        const fs = en.merged ? 12 : 11
        ctx.font = `${en.merged ? 'bold ' : ''}${fs}px "Hiragino Sans","Noto Sans JP",sans-serif`
        const tw = ctx.measureText(en.name).width
        const r = [sx - tw / 2 - 2, sy - fs / 2 - 1, sx + tw / 2 + 2, sy + fs / 2 + 1]
        if (rects.some((q) => !(r[2] < q[0] || r[0] > q[2] || r[3] < q[1] || r[1] > q[3]))) continue
        rects.push(r); count++
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(2,6,23,0.85)'; ctx.strokeText(en.name, sx, sy)
        ctx.fillStyle = en.merged ? '#fef08a' : '#e2e8f0'; ctx.fillText(en.name, sx, sy)
      }
      // 沖縄の注記
      const ox = 123.8 * COS * v.k + v.tx, oy = -36.4 * v.k + v.ty
      if (v.k > 25 && v.k < 120) {
        ctx.font = '10px sans-serif'; ctx.fillStyle = 'rgba(148,163,184,0.8)'; ctx.fillText('沖縄県（移動表示）', ox, oy)
      }
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [geo])

  const onPointerDown = (e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, y: e.clientY, moved: false, id: e.pointerId }
    anim.current = null
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const r = canvasRef.current!.getBoundingClientRect()
    const mx = e.clientX - r.left, my = e.clientY - r.top
    const d = drag.current
    if (d) {
      const dx = e.clientX - d.x, dy = e.clientY - d.y
      if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true
      if (d.moved) {
        view.current = { ...view.current, tx: view.current.tx + dx, ty: view.current.ty + dy }
        d.x = e.clientX; d.y = e.clientY
        dirty.current = true
        return
      }
    }
    const gi = pick(mx, my)
    if (gi !== hoverGeo.current) {
      hoverGeo.current = gi; dirty.current = true
    }
    if (gi < 0) setHover(null)
    else setHover({ eid: sim.units[geo.geomUnit[gi]].entity, x: mx, y: my })
  }
  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current
    drag.current = null
    if (d && !d.moved) {
      const r = canvasRef.current!.getBoundingClientRect()
      const gi = pick(e.clientX - r.left, e.clientY - r.top)
      onSelect(gi < 0 ? null : sim.units[geo.geomUnit[gi]].entity)
    }
  }
  const onLeave = () => { setHover(null); hoverGeo.current = -1; dirty.current = true }

  const hoverEnt = hover ? sim.entities[hover.eid] : null
  const hoverInfo = hoverEnt
    ? (() => {
      const st = sim.entityStatus(hoverEnt.id)
      const pop = sim.entityPop(hoverEnt.id)
      const u0 = sim.units[hoverEnt.members[0]]
      return { st, pop, pref: PREF_NAMES[u0.pref] }
    })()
    : null
  const stLabel = { independent: '独立維持', negotiating: '協議中', bankrupt: '財政破綻', merged: '合併済み' } as const

  return (
    <div ref={wrapRef} className="relative h-full w-full overflow-hidden bg-[#070d1b]">
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full cursor-grab touch-none active:cursor-grabbing"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onLeave}
      />
      <div className="pointer-events-none absolute left-2 top-2 flex flex-wrap gap-1">
        {REGIONS.map((r) => (
          <button
            key={r.name}
            className="pointer-events-auto rounded bg-slate-900/80 px-2 py-1 text-[11px] text-slate-200 ring-1 ring-slate-600/60 backdrop-blur hover:bg-slate-700"
            onClick={() => fitRegion(r.box)}
          >
            {r.name}
          </button>
        ))}
      </div>
      <Legend mode={mode} />
      {hover && hoverEnt && hoverInfo && (
        <div
          className="pointer-events-none absolute z-10 max-w-60 rounded-md border border-slate-600 bg-slate-900/95 px-2.5 py-1.5 text-xs shadow-xl"
          style={{ left: Math.min(hover.x + 14, size.current.w - 230), top: Math.min(hover.y + 14, size.current.h - 80) }}
        >
          <div className="font-bold text-slate-50">
            {hoverEnt.name}
            <span className="ml-1.5 rounded bg-slate-700 px-1 py-0.5 text-[10px] font-normal text-slate-200">{stLabel[hoverInfo.st]}</span>
          </div>
          <div className="text-slate-400">{hoverInfo.pref} ／ 人口 {Math.round(hoverInfo.pop).toLocaleString()}人</div>
          {hoverEnt.merged && <div className="text-amber-200/90">旧: {hoverEnt.members.map((m) => sim.units[m].name).join('・')}</div>}
        </div>
      )}
    </div>
  )
}

function Legend({ mode }: { mode: ColorMode }) {
  return (
    <div className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-slate-900/85 px-2.5 py-2 text-[11px] text-slate-300 ring-1 ring-slate-700 backdrop-blur">
      {mode === 'status' && (
        <div className="flex flex-col gap-1">
          <Chip c="#2b3a52" t="未合併（独立維持）" />
          <Chip c="#f59e0b" t="協議会に参加中" />
          <Chip c="#b91c1c" t="財政再生団体（破綻）" />
          <Chip c="hsl(210 58% 46%)" t="合併済み（色は自治体ごと）" />
        </div>
      )}
      {mode === 'pop' && (
        <div>
          <div className="mb-1">人口規模（対数）</div>
          <div className="h-2 w-40 rounded" style={{ background: 'linear-gradient(90deg,hsl(235 70% 18%),hsl(170 70% 35%),hsl(55 70% 63%))' }} />
          <div className="flex justify-between text-[10px] text-slate-400"><span>500</span><span>5万</span><span>500万</span></div>
        </div>
      )}
      {mode === 'crisis' && (
        <div>
          <div className="mb-1">危機度（合併済みは暗緑）</div>
          <div className="h-2 w-40 rounded" style={{ background: 'linear-gradient(90deg,hsl(150 65% 28%),hsl(75 65% 34%),hsl(0 65% 40%))' }} />
          <div className="flex justify-between text-[10px] text-slate-400"><span>安定</span><span>危機</span></div>
        </div>
      )}
      <div className="mt-1 text-[10px] text-slate-500">ドラッグで移動・ホイールで拡大・クリックで詳細</div>
    </div>
  )
}
const Chip = ({ c, t }: { c: string; t: string }) => (
  <div className="flex items-center gap-1.5"><span className="inline-block h-3 w-3 rounded-sm" style={{ background: c }} />{t}</div>
)
