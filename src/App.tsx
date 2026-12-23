import { useState } from 'react'
import { MapView } from './components/MapView'
import type { ColorMode } from './components/MapView'
import { DetailPanel, LogPanel, StatsPanel } from './components/Side'
import { SPEEDS, useSim } from './sim/useSim'
import { START_YEAR, TOTAL_WEEKS, weekToDate } from './sim/engine'
import { Spec } from './spec/Spec'

type Page = 'sim' | 'spec'
type Side = 'log' | 'detail' | 'stats'

export default function App() {
  const [page, setPage] = useState<Page>('sim')
  const [side, setSide] = useState<Side>('log')
  const [mode, setMode] = useState<ColorMode>('status')
  const [selected, setSelected] = useState<number | null>(null)
  const [focus, setFocus] = useState<{ eid: number; n: number } | null>(null)
  const { sim, playing, setPlaying, speedIdx, setSpeedIdx, epoch, reset } = useSim()

  const d = weekToDate(Math.min(sim.week, TOTAL_WEEKS))
  const progress = sim.week / TOTAL_WEEKS

  const doReset = (newSeed: boolean) => {
    reset(newSeed)
    setSelected(null)
    setFocus(null)
  }
  const pick = (eid: number) => {
    setSelected(eid)
    setFocus({ eid, n: Date.now() })
    setSide('detail')
  }
  const select = (eid: number | null) => {
    setSelected(eid)
    if (eid != null) setSide('detail')
  }

  return (
    <div className="flex h-screen min-h-0 flex-col bg-slate-950 text-slate-100" style={{ fontFamily: '"Hiragino Sans","Noto Sans JP","Yu Gothic",sans-serif' }}>
      <header className="shrink-0 border-b border-slate-800 bg-slate-900/90 px-3 py-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-2">
            <div className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-rose-500 to-amber-400 text-lg">🗾</div>
            <div className="leading-tight">
              <h1 className="text-sm font-black tracking-wide sm:text-base">令和の大合併 完全自動シミュレーター</h1>
              <div className="text-[10px] text-slate-400">全{sim.N.toLocaleString()}市区町村（政令市は1団体として集約）が自律エージェントとして交渉</div>
            </div>
          </div>
          <nav className="flex rounded-lg bg-slate-800 p-0.5 text-xs">
            {([['sim', '🗺 シミュレーター'], ['spec', '📘 設計書']] as const).map(([k, l]) => (
              <button key={k} onClick={() => setPage(k)} className={`rounded-md px-3 py-1.5 font-bold transition ${page === k ? 'bg-sky-500 text-white' : 'text-slate-300 hover:text-white'}`}>{l}</button>
            ))}
          </nav>
          {page === 'sim' && (
            <>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => (sim.finished ? doReset(false) : setPlaying(!playing))}
                  className={`flex h-9 w-24 items-center justify-center gap-1 rounded-lg text-sm font-bold text-white shadow ${playing ? 'bg-amber-500' : 'bg-emerald-500 hover:bg-emerald-400'}`}
                >
                  {sim.finished ? '↺ 最初から' : playing ? '⏸ 停止' : '▶ 再生'}
                </button>
                <select
                  value={speedIdx}
                  onChange={(e) => setSpeedIdx(+e.target.value)}
                  className="h-9 rounded-lg border border-slate-600 bg-slate-800 px-2 text-xs text-slate-100"
                  aria-label="速度"
                >
                  {SPEEDS.map((s, i) => <option key={s.label} value={i}>速度: {s.label}</option>)}
                </select>
                <button onClick={() => doReset(false)} title="同じ初期条件でやり直す" className="h-9 rounded-lg border border-slate-600 px-2 text-xs text-slate-300 hover:bg-slate-800">↺ リセット</button>
                <button onClick={() => doReset(true)} title="乱数を変えて別の未来を見る" className="h-9 rounded-lg border border-slate-600 px-2 text-xs text-slate-300 hover:bg-slate-800">🎲 別の未来</button>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <div className="text-xl font-black tabular-nums leading-none">{d.y}<span className="text-xs font-normal text-slate-400">年</span>{d.m}<span className="text-xs font-normal text-slate-400">月</span>{d.d}<span className="text-xs font-normal text-slate-400">日週</span></div>
                  <div className="text-[10px] text-slate-500">{START_YEAR}年1月 → {START_YEAR + 25}年1月（第{Math.min(sim.week + 1, TOTAL_WEEKS)}/{TOTAL_WEEKS}週）</div>
                </div>
                <div className="rounded-lg bg-slate-800 px-3 py-1 text-center">
                  <div className="text-[10px] text-slate-400">自治体数</div>
                  <div className="text-lg font-black tabular-nums leading-tight text-sky-300">{sim.entityCount().toLocaleString()}</div>
                </div>
              </div>
              <div className="ml-auto flex rounded-lg bg-slate-800 p-0.5 text-[11px]">
                {([['status', '合併状況'], ['pop', '人口'], ['crisis', '危機度']] as const).map(([k, l]) => (
                  <button key={k} onClick={() => setMode(k)} className={`rounded-md px-2.5 py-1.5 font-bold ${mode === k ? 'bg-slate-200 text-slate-900' : 'text-slate-300'}`}>{l}</button>
                ))}
              </div>
            </>
          )}
        </div>
        {page === 'sim' && (
          <div className="mt-2 h-1 overflow-hidden rounded bg-slate-800"><div className="h-full bg-gradient-to-r from-sky-500 via-emerald-400 to-amber-400" style={{ width: `${progress * 100}%` }} /></div>
        )}
      </header>

      {page === 'sim' ? (
        <main className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <section className="relative min-h-[45vh] flex-1 lg:min-h-0">
            <MapView sim={sim} epoch={epoch} mode={mode} selected={selected} focus={focus} onSelect={select} />
          </section>
          <aside className="flex h-[48vh] w-full shrink-0 flex-col border-t border-slate-800 bg-slate-900 lg:h-auto lg:w-[400px] lg:border-l lg:border-t-0">
            <div className="flex shrink-0 border-b border-slate-800 text-xs">
              {([['log', '📰 ニュース'], ['detail', '🏘 自治体詳細'], ['stats', '📊 統計']] as const).map(([k, l]) => (
                <button key={k} onClick={() => setSide(k)} className={`flex-1 py-2 font-bold ${side === k ? 'border-b-2 border-sky-400 text-sky-300' : 'text-slate-400 hover:text-slate-200'}`}>{l}</button>
              ))}
            </div>
            <div className="min-h-0 flex-1">
              {side === 'log' && <LogPanel sim={sim} onPick={pick} />}
              {side === 'detail' && <DetailPanel sim={sim} selected={selected} onPick={pick} />}
              {side === 'stats' && <StatsPanel sim={sim} />}
            </div>
          </aside>
        </main>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto"><Spec /></div>
      )}
    </div>
  )
}
