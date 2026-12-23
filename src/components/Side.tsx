import { useMemo, useState } from 'react'
import { KIND_LABEL, PATTERN_LABELS, TOTAL_WEEKS, fmtDate, nextThreshold } from '../sim/engine'
import type { EventType, Sim } from '../sim/engine'
import { PREF_NAMES, REGION_NAMES } from '../data/names'

const EV: Record<EventType, { label: string; cls: string; icon: string }> = {
  merge: { label: '合併', cls: 'bg-emerald-500/20 text-emerald-300 ring-emerald-500/40', icon: '🏛️' },
  council: { label: '協議会', cls: 'bg-sky-500/20 text-sky-300 ring-sky-500/40', icon: '🤝' },
  abort: { label: '破談', cls: 'bg-rose-500/20 text-rose-300 ring-rose-500/40', icon: '💢' },
  alliance: { label: '提携', cls: 'bg-teal-500/20 text-teal-300 ring-teal-500/40', icon: '🔗' },
  withdraw: { label: '離脱', cls: 'bg-orange-500/20 text-orange-300 ring-orange-500/40', icon: '🚪' },
  bankrupt: { label: '破綻', cls: 'bg-red-600/25 text-red-300 ring-red-500/40', icon: '📉' },
  dispute: { label: '紛糾', cls: 'bg-amber-500/20 text-amber-300 ring-amber-500/40', icon: '🔥' },
  shock: { label: '災害', cls: 'bg-purple-500/20 text-purple-300 ring-purple-500/40', icon: '🌀' },
  year: { label: '年次', cls: 'bg-slate-500/20 text-slate-300 ring-slate-500/40', icon: '📅' },
}
const GROUPS: { key: string; label: string; types: EventType[]; on: boolean }[] = [
  { key: 'merge', label: '合併', types: ['merge'], on: true },
  { key: 'abort', label: '破談・離脱', types: ['abort', 'withdraw'], on: true },
  { key: 'alliance', label: '提携', types: ['alliance'], on: true },
  { key: 'bankrupt', label: '破綻', types: ['bankrupt'], on: true },
  { key: 'talk', label: '協議・紛糾', types: ['council', 'dispute'], on: false },
  { key: 'shock', label: '災害', types: ['shock'], on: false },
  { key: 'year', label: '年次', types: ['year'], on: true },
]

interface PanelProps {
  sim: Sim
  onPick: (eid: number) => void
}

export function LogPanel({ sim, onPick }: PanelProps) {
  const [on, setOn] = useState<Record<string, boolean>>(Object.fromEntries(GROUPS.map((g) => [g.key, g.on])))
  const types = new Set<EventType>()
  GROUPS.forEach((g) => on[g.key] && g.types.forEach((t) => types.add(t)))
  const list: typeof sim.events = []
  for (let i = sim.events.length - 1; i >= 0 && list.length < 120; i--) if (types.has(sim.events[i].type)) list.push(sim.events[i])
  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap gap-1 border-b border-slate-700/60 p-2">
        {GROUPS.map((g) => (
          <button
            key={g.key}
            onClick={() => setOn({ ...on, [g.key]: !on[g.key] })}
            className={`rounded-full px-2 py-0.5 text-[11px] ring-1 transition ${on[g.key] ? 'bg-slate-200 text-slate-900 ring-slate-200' : 'bg-transparent text-slate-400 ring-slate-600 hover:text-slate-200'}`}
          >
            {g.label}
          </button>
        ))}
      </div>
      <div className="flex-1 space-y-1.5 overflow-y-auto p-2">
        {list.length === 0 && <div className="p-6 text-center text-sm text-slate-500">▶ 再生を押すと、ニュースがここに流れます</div>}
        {list.map((e) => {
          const m = EV[e.type]
          if (e.type === 'year') {
            return (
              <div key={e.id} className="rounded-md border border-slate-600/50 bg-slate-800/60 p-2">
                <div className="text-xs font-bold text-slate-200">{m.icon} {e.title}</div>
                <div className="mt-0.5 text-[11px] leading-relaxed text-slate-400">{e.body}</div>
              </div>
            )
          }
          const target = e.entity >= 0 ? e.entity : e.units.length ? sim.units[e.units[0]].entity : -1
          return (
            <button
              key={e.id}
              disabled={target < 0}
              onClick={() => target >= 0 && onPick(target)}
              className="block w-full rounded-md border border-slate-700/70 bg-slate-800/50 p-2 text-left transition hover:border-slate-500 hover:bg-slate-800"
            >
              <div className="flex items-center gap-1.5">
                <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ring-1 ${m.cls}`}>{m.icon} {m.label}</span>
                <span className="text-[10px] text-slate-500">{fmtDate(e.week)}</span>
                {e.pattern >= 0 && <span className="ml-auto text-[10px] text-slate-500">{PATTERN_LABELS[e.pattern]}</span>}
              </div>
              <div className="mt-1 text-[13px] font-semibold leading-snug text-slate-100">{e.title}</div>
              <div className={`mt-0.5 text-[11px] leading-relaxed text-slate-400 ${e.type === 'merge' ? '' : 'line-clamp-3'}`}>{e.body}</div>
            </button>
          )
        })}
      </div>
    </div>
  )
}

const Meter = ({ label, v, color, hint }: { label: string; v: number; color: string; hint?: string }) => (
  <div>
    <div className="flex justify-between text-[11px] text-slate-400"><span>{label}</span><span className="tabular-nums text-slate-200">{v.toFixed(2)}</span></div>
    <div className="h-1.5 overflow-hidden rounded bg-slate-700"><div className="h-full rounded" style={{ width: `${Math.max(0, Math.min(1, v)) * 100}%`, background: color }} /></div>
    {hint && <div className="text-[10px] text-slate-500">{hint}</div>}
  </div>
)

export function DetailPanel({ sim, selected, onPick }: PanelProps & { selected: number | null }) {
  const [q, setQ] = useState('')
  const results = useMemo(() => {
    if (!q.trim()) return []
    const out: { eid: number; label: string }[] = []
    for (const en of sim.entities) {
      const hit = en.name.includes(q) || (en.merged && en.members.some((m) => sim.units[m].name.includes(q)))
      if (!hit) continue
      if (!en.merged && sim.units[en.members[0]].entity !== en.id) continue
      out.push({ eid: en.id, label: en.merged ? `${en.name}（旧: ${en.members.map((m) => sim.units[m].name).join('・')}）` : `${PREF_NAMES[sim.units[en.members[0]].pref]} ${en.name}` })
      if (out.length >= 8) break
    }
    return out
  }, [q, sim, sim.version])

  const en = selected != null ? sim.entities[selected] : null
  return (
    <div className="h-full overflow-y-auto p-3 text-sm">
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="🔍 市区町村名で検索（例: 松江、長与）"
        className="w-full rounded-md border border-slate-600 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
      />
      {results.length > 0 && (
        <div className="mt-1 overflow-hidden rounded-md border border-slate-700">
          {results.map((r) => (
            <button key={r.eid} onClick={() => { onPick(r.eid); setQ('') }} className="block w-full border-b border-slate-800 bg-slate-800/70 px-2.5 py-1.5 text-left text-xs text-slate-200 last:border-0 hover:bg-slate-700">
              {r.label}
            </button>
          ))}
        </div>
      )}
      {!en && <div className="mt-8 text-center text-xs leading-relaxed text-slate-500">地図上の市区町村をクリックすると、<br />状態・相性スコア・合併の由来を表示します。</div>}
      {en && <EntityDetail sim={sim} eid={en.id} onPick={onPick} />}
    </div>
  )
}

function EntityDetail({ sim, eid, onPick }: { sim: Sim; eid: number; onPick: (e: number) => void }) {
  const en = sim.entities[eid]
  const st = sim.entityStatus(eid)
  const pop = sim.entityPop(eid)
  const stCls = { independent: 'bg-slate-600', negotiating: 'bg-amber-500 text-slate-900', bankrupt: 'bg-red-600', merged: 'bg-emerald-600' }[st]
  const stLabel = { independent: '独立維持', negotiating: '協議会参加中', bankrupt: '財政再生団体', merged: '合併済み' }[st]
  const u0 = sim.units[en.members[0]]
  return (
    <div className="mt-3 space-y-3">
      <div>
        <div className="flex items-center gap-2">
          <h3 className="text-lg font-bold text-slate-50">{en.name}</h3>
          <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold text-white ${stCls}`}>{stLabel}</span>
        </div>
        <div className="text-xs text-slate-400">{PREF_NAMES[u0.pref]}（{REGION_NAMES[u0.region]}）／ 人口 <b className="text-slate-100">{Math.round(pop).toLocaleString()}</b>人</div>
      </div>

      {en.merged ? (
        <>
          <div className="rounded-lg border border-emerald-600/40 bg-emerald-950/30 p-2.5">
            <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[10px]">
              <span className="rounded bg-emerald-600 px-1.5 py-0.5 font-bold text-white">{en.mtype}合併</span>
              <span className="rounded bg-slate-700 px-1.5 py-0.5 text-slate-200">{PATTERN_LABELS[en.pattern]}</span>
              <span className="text-slate-400">施行 {fmtDate(en.week)}</span>
            </div>
            <div className="text-xs font-semibold text-slate-100">{en.headline}</div>
            <div className="mt-1.5 text-[11px] leading-relaxed text-slate-300"><b className="text-emerald-300">【名称の由来】</b>{en.story}</div>
            <div className="mt-1 text-[11px] text-slate-400">本庁舎: {sim.units[en.hq].name}跡　※合併済みのため再合併はしません</div>
          </div>
          <table className="w-full text-[11px]">
            <thead><tr className="text-slate-500"><th className="text-left font-normal">旧自治体</th><th className="text-right font-normal">2020年</th><th className="text-right font-normal">現在</th></tr></thead>
            <tbody>
              {en.members.map((m) => {
                const u = sim.units[m]
                return (
                  <tr key={m} className="border-t border-slate-800 text-slate-300">
                    <td className="py-1">{u.name}<span className="ml-1 text-slate-500">{KIND_LABEL[u.kind]}</span></td>
                    <td className="text-right tabular-nums">{u.pop0.toLocaleString()}</td>
                    <td className="text-right tabular-nums">{Math.round(u.pop).toLocaleString()}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-lg border border-slate-700 bg-slate-800/40 p-2.5">
            <Meter label="危機度" v={u0.crisis} color="#ef4444" />
            <Meter label="プライド値" v={u0.pride} color="#a78bfa" />
            <Meter label="拡大志向度" v={u0.ambition} color="#38bdf8" />
            <Meter label="財政調整基金" v={Math.max(0, u0.reserve)} color="#34d399" />
            <Meter label="財政力指数" v={Math.min(1, u0.fiscal)} color="#fbbf24" />
            <Meter label="高齢化率" v={u0.aging} color="#fb923c" />
          </div>
          <div className="space-y-0.5 text-[11px] text-slate-400">
            <div>産業類型: <b className="text-slate-200">{KIND_LABEL[u0.kind]}</b>　人口トレンド: <b className={u0.trend < 0 ? 'text-rose-300' : 'text-emerald-300'}>{(u0.trend * 100).toFixed(2)}%/年</b></div>
            <div>目標規模: <b className="text-slate-200">{nextThreshold(u0.pop).pop.toLocaleString()}人</b>（{nextThreshold(u0.pop).label}）</div>
            <div>2020年人口 {u0.pop0.toLocaleString()}人 → 現在 {Math.round(u0.pop).toLocaleString()}人（{(((u0.pop / u0.pop0) - 1) * 100).toFixed(1)}%）</div>
            {u0.gun && <div>所属: {u0.gun}（旧国: {sim.provs[u0.prov]}）</div>}
          </div>
          <div>
            <div className="mb-1 text-xs font-bold text-slate-200">隣接自治体との相性スコア（関係性マトリクス）</div>
            <div className="space-y-1">
              {sim.relationsOf(u0.id).slice(0, 8).map((r) => {
                const v = sim.units[r.to]
                const done = v.entity !== v.id
                const target = v.entity
                return (
                  <button key={r.to} onClick={() => onPick(target)} className="block w-full rounded border border-slate-700/70 bg-slate-800/40 p-1.5 text-left hover:bg-slate-800">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-200">{v.name}{r.sea && <span className="ml-1 text-sky-400">⛴</span>}{r.alliance && <span className="ml-1 text-teal-300">🔗</span>}</span>
                      <span className="text-slate-500">{done ? `合併済(${sim.entities[v.entity].name})` : `${Math.round(v.pop).toLocaleString()}人`}</span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <div className="h-1.5 flex-1 overflow-hidden rounded bg-slate-700"><div className="h-full rounded bg-gradient-to-r from-sky-500 to-emerald-400" style={{ width: `${r.rs * 100}%` }} /></div>
                      <span className="w-8 text-right text-[11px] font-bold tabular-nums text-slate-100">{r.rs.toFixed(2)}</span>
                    </div>
                    <div className="mt-0.5 flex gap-2 text-[10px] text-slate-500">
                      <span>交通{r.T.toFixed(2)}</span><span>通勤{r.C.toFixed(2)}</span><span>歴史{r.H.toFixed(2)}</span><span>財政{r.F.toFixed(2)}</span>
                      <span className={r.G > 0.2 ? 'text-rose-400' : ''}>因縁{r.G.toFixed(2)}</span>
                    </div>
                    {r.G > 0.2 && r.reasons[0] && <div className="mt-0.5 text-[10px] text-rose-300/80">⚠ {r.reasons[r.reasons.length - 1]}</div>}
                  </button>
                )
              })}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

export function StatsPanel({ sim }: { sim: Sim }) {
  const key = Math.floor(sim.week / 13) + sim.version * 1000
  const top = useMemo(() => {
    const arr = sim.entities.filter((e) => e.merged || sim.units[e.members[0]].entity === e.id).map((e) => ({ e, p: sim.entityPop(e.id) }))
    arr.sort((a, b) => b.p - a.p)
    return arr.slice(0, 8)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, sim])
  const ys = [...sim.yearStats]
  const cur = sim.entityCount()
  const last = ys[ys.length - 1]
  if (last && (sim.week % 52 !== 0)) ys.push({ year: last.year + (sim.week % 52) / 52, count: cur, mergedUnits: sim.mergedUnits, pop: 0 })
  const W = 300, H = 90
  const maxC = ys[0].count, minC = Math.min(...ys.map((y) => y.count)) - 20
  const pts = ys.map((y, i) => `${(i / Math.max(1, 25)) * W},${H - ((y.count - minC) / (maxC - minC || 1)) * (H - 8) - 4}`).join(' ')
  const independent = sim.N - sim.mergedUnits
  const total = sim.patternCounts.reduce((s, x) => s + x, 0) || 1
  const maxPat = Math.max(1, ...sim.patternCounts)
  const pop = sim.totalPop()
  const card = (l: string, v: string, c = 'text-slate-50') => (
    <div className="rounded-lg border border-slate-700 bg-slate-800/50 p-2"><div className="text-[10px] text-slate-400">{l}</div><div className={`text-lg font-bold tabular-nums ${c}`}>{v}</div></div>
  )
  return (
    <div className="h-full space-y-3 overflow-y-auto p-3">
      <div className="grid grid-cols-2 gap-2">
        {card('全国の自治体数', cur.toLocaleString(), 'text-sky-300')}
        {card('総人口', `${(pop / 1e4).toFixed(0)}万人`)}
        {card('誕生した新自治体', sim.mergedEntities.toLocaleString(), 'text-emerald-300')}
        {card('合併に関与した旧自治体', `${sim.mergedUnits.toLocaleString()}（${((sim.mergedUnits / sim.N) * 100).toFixed(0)}%）`)}
        {card('未合併（独立維持）', independent.toLocaleString())}
        {card('編入 / 新設', `${sim.absorbs} / ${sim.equals}`)}
        {card('破談', sim.aborts.toLocaleString(), 'text-rose-300')}
        {card('連携協約など', sim.alliances.toLocaleString(), 'text-teal-300')}
        {card('財政破綻（累計）', sim.bankrupts.toLocaleString(), 'text-red-300')}
        {card('進行', `${((sim.week / TOTAL_WEEKS) * 100).toFixed(0)}%`)}
      </div>
      <div className="rounded-lg border border-slate-700 bg-slate-800/40 p-2.5">
        <div className="mb-1 text-xs font-bold text-slate-200">自治体数の推移（2025→2050）</div>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
          <polyline points={pts} fill="none" stroke="#38bdf8" strokeWidth="2" />
          <text x="2" y="10" fontSize="9" fill="#94a3b8">{maxC.toLocaleString()}</text>
          <text x={W - 2} y={H - 2} fontSize="9" fill="#94a3b8" textAnchor="end">{cur.toLocaleString()}</text>
        </svg>
      </div>
      <div className="rounded-lg border border-slate-700 bg-slate-800/40 p-2.5">
        <div className="mb-1.5 text-xs font-bold text-slate-200">新市名のパターン内訳</div>
        <div className="space-y-1">
          {PATTERN_LABELS.map((l, i) => (
            <div key={l} className="flex items-center gap-2 text-[11px]">
              <span className="w-28 shrink-0 text-slate-300">{l}</span>
              <div className="h-2 flex-1 overflow-hidden rounded bg-slate-700"><div className="h-full bg-amber-400" style={{ width: `${(sim.patternCounts[i] / maxPat) * 100}%` }} /></div>
              <span className="w-14 text-right tabular-nums text-slate-400">{sim.patternCounts[i]}（{Math.round((sim.patternCounts[i] / total) * 100)}%）</span>
            </div>
          ))}
        </div>
      </div>
      <div className="rounded-lg border border-slate-700 bg-slate-800/40 p-2.5">
        <div className="mb-1 text-xs font-bold text-slate-200">人口上位の自治体</div>
        <ol className="space-y-0.5 text-[11px]">
          {top.map(({ e, p }, i) => (
            <li key={e.id} className="flex justify-between text-slate-300"><span>{i + 1}. {e.name}{e.merged && <span className="ml-1 text-emerald-400">合併</span>}</span><span className="tabular-nums text-slate-400">{Math.round(p).toLocaleString()}人</span></li>
          ))}
        </ol>
      </div>
    </div>
  )
}
