import type { ReactNode } from 'react'
import { PATTERN_LABELS, THRESHOLDS } from '../sim/engine'

const H2 = ({ id, n, children }: { id: string; n: string; children: ReactNode }) => (
  <h2 id={id} className="mb-4 mt-14 scroll-mt-4 border-b border-slate-700 pb-2 text-2xl font-black text-white">
    <span className="mr-2 rounded bg-sky-500 px-2 py-0.5 text-base">{n}</span>{children}
  </h2>
)
const H3 = ({ children }: { children: ReactNode }) => <h3 className="mb-2 mt-7 text-lg font-bold text-sky-300">{children}</h3>
const P = ({ children }: { children: ReactNode }) => <p className="my-2 text-[14px] leading-relaxed text-slate-300">{children}</p>
const Code = ({ children, title }: { children: string; title?: string }) => (
  <div className="my-3 overflow-hidden rounded-lg border border-slate-700 bg-slate-950">
    {title && <div className="border-b border-slate-700 bg-slate-800 px-3 py-1 text-[11px] font-bold text-slate-300">{title}</div>}
    <pre className="overflow-x-auto p-3 text-[12px] leading-relaxed text-emerald-200"><code>{children}</code></pre>
  </div>
)
const Formula = ({ children }: { children: string }) => (
  <pre className="my-3 overflow-x-auto rounded-lg border border-amber-500/30 bg-amber-950/20 p-3 text-[13px] leading-relaxed text-amber-100"><code>{children}</code></pre>
)
const Note = ({ children, tone = 'sky' }: { children: ReactNode; tone?: 'sky' | 'rose' }) => (
  <div className={`my-3 rounded-lg border p-3 text-[13px] leading-relaxed ${tone === 'sky' ? 'border-sky-500/40 bg-sky-950/30 text-sky-100' : 'border-rose-500/40 bg-rose-950/30 text-rose-100'}`}>{children}</div>
)
const Table = ({ head, rows }: { head: string[]; rows: ReactNode[][] }) => (
  <div className="my-3 overflow-x-auto rounded-lg border border-slate-700">
    <table className="w-full min-w-[560px] text-[12.5px]">
      <thead className="bg-slate-800 text-slate-300"><tr>{head.map((h) => <th key={h} className="px-3 py-2 text-left font-bold">{h}</th>)}</tr></thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-t border-slate-800 align-top text-slate-300">{r.map((c, j) => <td key={j} className="px-3 py-1.5 leading-relaxed">{c}</td>)}</tr>
        ))}
      </tbody>
    </table>
  </div>
)

const TOC = [
  ['s0', '0', '全体像とデータ基盤'], ['s1', '1', '関係性マトリクス（相性スコア）'], ['s2', '2', '人口獲得インセンティブと吸い上げ'],
  ['s3', '3', 'エージェントモデル'], ['s4', '4', '自動交渉アルゴリズム'], ['s5', '5', '自動命名＆由来生成'], ['s6', '6', '年次処理タイムライン'], ['s7', '7', '実装メモ・制約'],
]

export function Spec() {
  return (
    <div className="mx-auto flex max-w-6xl gap-8 px-4 pb-24 pt-6">
      <nav className="sticky top-4 hidden h-fit w-56 shrink-0 rounded-xl border border-slate-800 bg-slate-900 p-3 lg:block">
        <div className="mb-2 text-xs font-bold text-slate-400">目次</div>
        {TOC.map(([id, n, t]) => (
          <a key={id} href={`#${id}`} onClick={(e) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }) }} className="block rounded px-2 py-1.5 text-[12px] text-slate-300 hover:bg-slate-800 hover:text-white">
            <span className="mr-1.5 text-sky-400">{n}</span>{t}
          </a>
        ))}
      </nav>

      <article className="min-w-0 flex-1">
        <div className="rounded-2xl border border-slate-700 bg-gradient-to-br from-slate-900 to-slate-800 p-6">
          <div className="text-xs font-bold text-sky-400">SYSTEM SPECIFICATION v1.0</div>
          <h1 className="mt-1 text-3xl font-black text-white">令和の大合併 完全自動シミュレーター<br /><span className="text-xl text-slate-300">システム仕様書・ロジック設計書</span></h1>
          <P>日本の実在する市区町村を独立したCPUエージェントとし、2025年1月〜2050年1月の25年間（1,300週）を1週間刻みで自動進行させるサンドボックス型マルチエージェント・シミュレーターの設計書です。ユーザー操作は「再生／停止／速度変更」と閲覧（地図のズーム・クリック）のみ。本ページの数式・閾値はすべて、左の「シミュレーター」タブで実際に動作しているコード（<code className="text-amber-200">src/sim/engine.ts</code>）と同一です。</P>
        </div>

        {/* ───────── 0 ───────── */}
        <H2 id="s0" n="0">全体像とデータ基盤</H2>
        <H3>0-1. エージェントの単位と数</H3>
        <Table
          head={['項目', '仕様']}
          rows={[
            ['エージェント数', '1,741団体 ＝ 市町村1,718 ＋ 東京特別区23。ただし政令指定都市の区は独立させず「市」を1エージェントに集約（札幌市・横浜市等）。依頼文の1,724はやや古い統計の値のため、国土数値情報の最新区分に合わせた実数を採用。'],
            ['地図データ', '国土数値情報（行政区域 N03）を TopoJSON 化したものを簡略化して使用。1,900余のポリゴンを1,741団体に束ねて描画。実際の地形のまま「どの自治体がどこと合併したか」を色分け・境界線の消滅で確認できる。'],
            ['人口', '令和2年国勢調査（日本人人口）を初期値とし、週次で更新。'],
            ['隣接関係', 'TopoJSON の共有アーク（実際の境界線共有）から隣接グラフを自動生成。離島48団体は最寄り2団体に「海上航路」エッジ（sea=true）で接続。'],
            ['公開データがない属性', '産業類型・財政力・通勤フロー・山地遮断・政治的因縁は、人口密度・近隣人口・乱数（固定シード）から推定する。推定ロジックは本書に明記。'],
          ]}
        />
        <H3>0-2. 絶対ルール（不変条件）</H3>
        <Note tone="rose">
          <b>【合併済み自治体は再合併しない】</b> 合併（編入・新設・救済合併のいずれも）に参加した旧自治体は <code>unit.entity !== unit.id</code> となり、以後は新規提案・受諾・協議会参加のすべてから恒久的に除外される。吸収した側（ホスト）も「合併済み」として扱う。
          多者合併（最大4団体）は1回の協議会内で同時成立させることで、「大きな自治体が少しずつ飲み込み続ける」ことを防ぐ。合併後も人口の吸い上げ（極化）だけは継続する。
        </Note>
        <H3>0-3. 全体アーキテクチャ</H3>
        <Code title="レイヤ構成">{`[Data Layer]    munis.json（団体・隣接・旧国・ふりがな） / topo.json（形状）
      ↓
[Sim Engine]    class Sim { units[], edges[], entities[], councils[], events[] }
                step() = 1週間（月〜日の7フェーズ）／ 1,300回呼び出しで25年
      ↓
[UI]            MapView(Canvas描画・ズーム・ホバー) / News / Detail(相性表) / Stats
                再生・停止・速度のみ。エンジンは rAF 内で step() を速度分だけ呼ぶ`}</Code>

        {/* ───────── 1 ───────── */}
        <H2 id="s1" n="1">自治体間の関係性マトリクス（相性スコア）</H2>
        <P>隣接する2団体 i, j（辺 e<sub>ij</sub>）ごとに、5つの関係性パラメータを 0〜1 で定義し、相性スコア RS<sub>ij</sub> を算出する。非隣接ペアは交渉対象外（RS=0）なので、マトリクスは疎行列（辺リスト 約4,500本）として保持する。</P>
        <H3>1-1. 5つのパラメータ</H3>
        <Table
          head={['記号', '名称', '算出方法（0〜1）', '更新']}
          rows={[
            ['T', '① 交通・地理的接続性', <>T = road × (1 − 0.8·mount) × (海上? 0.25 : 1) × (県境? 0.92 : 1)<br />road = 0.55 + 0.45·clamp(log10(pop_i+pop_j)/6)　（大きい街同士ほど道路網が太い）<br />mount = clamp(0.5·(rug_i+rug_j) + 0.5·(h_ij − 0.5))　rug＝人口密度の低さから推定した地形の険しさ、h＝辺ごとの固定乱数（山脈による遮断）</>, '静的'],
            ['C', '② 通勤・通学流動（生活圏の一致度）', <>重力モデル: w_ik = √pop_k / dist_ik^1.5 × (海上?0.3:1) × (1−0.5·mount)<br />c_ij = q_i · w_ij/Σ_k w_ik　（q_i＝流出率 = clamp(0.55 − 0.22·log10(pop_i/3000), 0.08, 0.5)）<br />C = clamp((c_ij + c_ji)/0.28) × (0.55 + 0.45·T)</>, '年次'],
            ['H', '③ 歴史的関係', <>同一郡=1.0／同一旧国（同県）=0.7／同県別旧国=0.35／同一地方=0.1／それ以外=0<br />（郡は国土数値情報の所属郡、旧国は県内アンカー点からの最近傍で推定。北海道は振興局）</>, '静的'],
            ['G', '④ 政治的因縁（負の関係）', <>初期: 人口15,000以上で人口比3倍未満の隣接ペアは12%、その他は3%の確率で G∈[0.35,0.85] と因縁理由を付与<br />動的: 破談 +0.30／離脱 +0.20／申込拒否 +0.04／連携協約 −0.10<br />年次減衰: G ← 0.96·G（約17年で半減）</>, '動的'],
            ['F', '⑤ 財政の補完性', <>F = 0.65·K[kind_i][kind_j] + 0.35·(1 − |debt_i − debt_j|) （＋財政力差が0.35超かつ片方0.6超なら+0.10）<br />K は産業類型の補完行列（下表）</>, '動的'],
          ]}
        />
        <Table
          head={['K[行][列]', '工業', '住宅', '商業', '観光', '農林漁']}
          rows={[
            ['工業', '0.30', <b key="a">0.95</b>, '0.55', '0.45', '0.70'],
            ['住宅', <b key="b">0.95</b>, '0.35', '0.70', '0.50', '0.55'],
            ['商業', '0.55', '0.70', '0.35', '0.75', <b key="c">0.80</b>],
            ['観光', '0.45', '0.50', '0.75', '0.30', '0.60'],
            ['農林漁', '0.70', '0.55', <b key="d">0.80</b>, '0.60', '0.30'],
          ]}
        />
        <P>産業類型は推定: 人口15万以上＝商業/工業/住宅、密度900/km²超かつ隣に2.5倍以上の街＝住宅型（ベッドタウン）、人口2万以上で密度150超＝工業中心の混成、それ以外の過疎地＝農林漁業型（地形が険しいと観光型が増える）。</P>
        <H3>1-2. 合成式（Relationship Score）</H3>
        <Formula>{`inner  = 0.25·T + 0.30·C + 0.20·H + 0.25·F
gate   = 0.40 + 0.60·T                        // 道路が断たれていれば他が良くても生活圏が成立しない
RS_ij  = clamp01( gate · inner  −  0.45·G_ij  +  bonus_ij  −  cross_ij )

bonus_ij : 連携協約を結ぶたびに +0.08（上限 +0.25）… 部分提携の信頼蓄積
cross_ij : 県境をまたぐ場合 0.08 のペナルティ（県をまたぐ合併は制度上ハードルが高い）`}</Formula>
        <Table
          head={['RS の帯', '意味', 'エンジン上の扱い']}
          rows={[
            ['< 0.28', '相性不成立', '候補から除外（オファー対象外）'],
            ['0.28〜0.45', '要説得', '危機度が高い側が打診した場合のみ成立しうる'],
            ['0.45〜0.65', '標準', '受諾確率50%超（z = 4.5·(RS−0.45)）'],
            ['> 0.65', '好相性', '多者合併の呼びかけ対象になりやすい'],
          ]}
        />
        <Note>「自治体詳細」タブでは、選択した自治体の隣接団体すべてについて RS と T/C/H/F/G の内訳をリアルタイム表示します（関係性マトリクスの1行に相当）。</Note>

        {/* ───────── 2 ───────── */}
        <H2 id="s2" n="2">人口獲得インセンティブと吸い上げロジック</H2>
        <H3>2-1. 人口閾値ごとのCPU目標</H3>
        <Table
          head={['到達目標人口', '得られる機能（動機）', '規模効用ボーナス']}
          rows={THRESHOLDS.map((t) => [t.pop.toLocaleString() + '人', t.label, `+${t.bonus.toFixed(2)}`])}
        />
        <Formula>{`target(pop)  = 現在人口より大きい最小の閾値   （100万超は pop×1.2）
U(p)         = ln(p) + Σ bonus[th]  （p ≥ th を満たす全閾値）
ΔU_ij        = clamp( (U(pop_i + pop_j) − U(pop_i)) / 2 , 0, 1 )   // 合併で閾値をまたぐほど魅力的
desire       = exp( −2.2 · (target − pop)/target )                 // 目標が近いほど欲しい`}</Formula>
        <H3>2-2. 人口の週次更新（月曜フェーズ）</H3>
        <Formula>{`(a) 自然増減    pop_u ← pop_u · (1 + nat_u/52)
                nat_u = −0.0015 − 0.07·(aging_u − 0.20)       // 高齢化率が高いほど自然減
                aging は毎年 +0.004（上限0.6）

(b) 隣接間の吸い上げ（極化）
   attr(E)  = ( log10(1 + pop_E/8000) )^1.25       // 自治体E の求心力。E は合併済みなら合算人口
   d        = attr(E_b) − attr(E_a)
   link     = T_ab · (0.5 + 0.5·clamp((c_ab+c_ba)/0.28)) · (連携協約あり? 0.7 : 1)
   d > 0.05 のとき  流量 a→b = pop_a · (0.006/52) · (d − 0.05) · link
   → 規模が大きくなるほど attr が上がり、周囲の孤立した過疎自治体から人口が自動で流れ込む

(c) 広域ハブへの極化（都市圏吸収）
   hub_u    = argmax_{v: pop_v ≥ 15万, dist<120km, pop_v>1.5·pop_u}  pop_v/(dist²+100)
              （なければ県内最大都市へ strength=0.35）
   流量 u→hub = pop_u · (0.0013/52) · strength · clamp(1 − attr(E_u)/2.6)

(d) 合併後の域内集約
   同一自治体内の旧団体間は、人口の多い側へ 0.0006/52·|ln(pop比)|·(link+0.3) で緩やかに集中`}</Formula>
        <P>合計人口は (a) の自然減で 2025年約1.215億人 → 2050年に約15〜17%減少（国の中位推計に近い水準）。(b)(c) は人口を保存するゼロサムの再配分であり、これが「勝ち組・負け組」を生む。</P>
        <H3>2-3. 政策モメンタム（令和の大合併の波）</H3>
        <Formula>{`M(t) = 0.35 + 0.90 · exp( −((year − 2035)/8)² )
// 2025年≈0.54 → 2035年≈1.25（ピーク）→ 2050年≈0.55。交渉開始確率に乗算される`}</Formula>

        {/* ───────── 3 ───────── */}
        <H2 id="s3" n="3">自治体CPUのエージェントモデル</H2>
        <H3>3-1. データ構造（TypeScript）</H3>
        <Code title="src/sim/engine.ts（抜粋）">{`type Kind = 'industrial' | 'residential' | 'commercial' | 'tourism' | 'agri'

interface Unit {                     // 実在の1自治体 = 1エージェント
  id: number; code: string; name: string; ruby: string
  pref: number; region: number; gun: string; prov: number   // 都道府県 / 地方 / 郡 / 旧国
  lon: number; lat: number; area: number
  pop: number; pop0: number; density: number
  kind: Kind;  rug: number                                   // 産業類型 / 地形の険しさ
  fiscal: number; reserve: number; debt: number              // 財政力指数 / 財政調整基金 / 債務
  aging: number; nat: number                                 // 高齢化率 / 自然増減率
  hub: number; hubStrength: number                           // 広域ハブ
  entity: number                                             // 所属する現在の自治体ID（合併後は新ID）
  lock: number                                               // 参加中の協議会ID（-1=なし）
  cool: number                                               // 次に交渉できる週（クールダウン）
  bankrupt: boolean; bankruptWeek: number
  crisis: number; pride: number; ambition: number; trend: number
}

interface Edge {                     // 隣接辺（関係性マトリクスの1要素）
  a: number; b: number; dist: number; sea: boolean; mount: number
  T: number; H: number; ca: number; cb: number               // 交通 / 歴史 / 通勤流 a→b, b→a
  G: number; reasons: string[]                               // 因縁値と、その由来テキスト履歴
  bonus: number; alliance: boolean; cross: boolean
}

interface Entity {                   // 現在の自治体（合併で増える）
  id: number; name: string; members: number[]; merged: boolean
  mtype: '編入' | '新設' | ''; pattern: number                // 合併種別 / 命名パターン(0-6)
  headline: string; story: string; hq: number; week: number
}

interface Council {                  // 合併協議会（交渉の状態機械）
  id: number; leader: number; members: number[]
  phase: 'council' | 'referendum' | 'pending'
  phaseEnd: number; cohesion: number                         // 結束度 0..1
  hq: boolean; nameDispute: boolean; fiscalDispute: boolean  // 揉め事フラグ（命名に反映）
  forced: boolean; effective: number; causes: string[]
}`}</Code>
        <H3>3-2. 状態指標の判定ロジック（火曜フェーズ・毎週）</H3>
        <Formula>{`■ 危機度 Crisis ∈ [0,1]
  S_pop  = 1 / (1 + (pop/15000)^1.2)               // 3,000人≈0.87 / 15,000人=0.5 / 5万≈0.19
  S_fis  = clamp( 0.6·(1 − fiscal/0.8) + 0.4·(1 − reserve) )
  S_dec  = clamp( −trend/0.025 )                    // 直近3年の人口年率。−2.5%/年で1.0
  S_age  = clamp( (aging − 0.30)/0.30 )
  S_svc  = clamp( 1 − pop/30000 )                   // 医療・学校の維持困難度
  Crisis = 0.30·S_pop + 0.25·S_fis + 0.20·S_dec + 0.15·S_age + 0.10·S_svc

■ プライド値 Pride ∈ [0,1]
  dominance = pop / (pop + 最大の隣接団体人口)
  isCity    = (pop ≥ 50,000 or 名称が「市」) ? 1 : 0
  Pride = 0.30·clamp(ln(pop)/ln(10⁶)) + 0.20·isCity + 0.20·min(1,fiscal)
        + 0.15·dominance + 0.15·min(1, ΣG_ij)       // 因縁の多い団体は意固地になる

■ 拡大志向度 Ambition ∈ [0,1]
  capacity = 0.5·min(1,fiscal) + 0.5·clamp(reserve)
  Ambition = 0.40·desire + 0.20·capacity + 0.25·dominance + 0.15·Pride

■ 欲求の強さ  Need = max( Crisis, 0.8·Ambition )

■ 財政調整基金（毎週）  reserve += 1.6/52 · [ 0.04·(fiscal−0.42) − 0.5·max(0,−trend) − 0.02·(debt−0.5) ]
   災害ショック: 週あたり 0.003% で reserve −0.1〜−0.3`}</Formula>
        <H3>3-3. ロール判定</H3>
        <Table
          head={['ロール', '条件', '行動']}
          rows={[
            ['救済希望（Seeker）', 'Crisis ≥ 0.55', '財政力のあるホスト候補へ打診。受け入れ側の「債務を背負う負担」が障壁'],
            ['拡大志向（Suitor）', 'Crisis < 0.55 かつ Ambition ≥ 0.40', '規模閾値を超えられる相手へ呼びかけ、必要なら多者合併を主導'],
            ['静観', 'それ以外', '自分からは動かない（他団体からの打診は受ける）'],
            ['破綻（Bankrupt）', 'reserve ≤ 0 かつ Crisis ≥ 0.72', '財政再生団体。6週後から救済先を毎週探索'],
            ['合併済み（Locked）', 'entity ≠ id', '一切の交渉から恒久除外（吸い上げの対象としてのみ存続）'],
          ]}
        />

        {/* ───────── 4 ───────── */}
        <H2 id="s4" n="4">自動交渉アルゴリズム</H2>
        <H3>4-1. 交渉開始（金曜フェーズ）</H3>
        <Formula>{`対象: entity=id かつ 協議会未参加 かつ cool ≤ 現在週 かつ 非破綻
p_act = M(t) · 0.55 · ( 0.0025 + 0.022·Need² )      // 週あたりの行動確率
行動する団体 i について、隣接する未合併・非協議中の j をスコアリング:

  RS_ij < 0.28 は除外
  Suitor:  O_ij = 0.55·RS_ij + 0.25·ΔU_ij + 0.20·Need_i − 0.25·Pride_i·[pop_j > 2·pop_i]
  Seeker:  O_ij = 0.50·RS_ij + 0.30·hostFit_j + 0.20·Crisis_i
           hostFit_j = 0.6·min(1,fiscal_j) + 0.4·[pop_j > pop_i ? 1 : 0.3]

  閾値  θ = Suitor: 0.50 − 0.10·Ambition_i   ／  Seeker: 0.42 − 0.10·Crisis_i
  max O_ij < θ → 見送り（8〜20週クールダウン）
  招待リスト = O が最大の j ＋ O ≥ θ+0.03 の候補（最大3団体 → 協議会は最大4団体）`}</Formula>
        <H3>4-2. 受諾条件（各招待先 j が判定）</H3>
        <Formula>{`humil  = pop_j < pop_i ? clamp( ln(pop_i/pop_j)/ln 5 ) : 0     // 吸収される屈辱度
ε ~ N(0, 0.35)

ゲスト（pop_j < 1.5·pop_i = 吸収される側／対等側）:
  z = 4.5·(RS−0.45) + 2.6·(Crisis_j−0.35) − 2.4·Pride_j·humil
      − 1.5·G_ij + 0.8·(fiscal_i − fiscal_j) + ε

ホスト（pop_j ≥ 1.5·pop_i = 受け入れる側）:
  z = 4.5·(RS−0.45) + 2.0·(Ambition_j−0.3) − 1.8·max(0,Crisis_i−0.5)·(1−min(1,fiscal_j))
      + 0.6·ΔU_j − 1.2·G_ij − 0.8·Pride_j·[pop_j < 2·pop_i] + ε

受諾確率 = sigmoid(z)。拒否した団体には G +0.04、13〜30週のクールダウン。
全員拒否 → 提案者に13〜39週のクールダウン。1団体以上受諾 → 協議会を設置し全員を lock。`}</Formula>
        <H3>4-3. 協議会の進行（木曜フェーズ）と分岐</H3>
        <Code title="状態遷移（テキスト表現）">{`  (独立) ──提案/受諾──▶ [council 協議中: 14〜44週] ──▶ [referendum 住民投票・議決: 6〜10週]
                              │ 週5%でイベント抽選                 │
                              │  本庁舎争い   cohesion −0.12        ├─ 賛成2団体以上 ─▶ [pending 施行待ち: 12〜26週] ─▶ (合併済み)
                              │  名称争い     cohesion −0.08        │      └ 反対団体は離脱（G+0.20, 52〜130週クールダウン）
                              │  債務格差     cohesion −0.10        ├─ 賛成1以下 かつ cohesion ≥ 0.20 ─▶ 【部分提携】連携協約 → (独立に戻る・RS向上)
                              │  合意進展     cohesion +0.05        └─ それ以外 ─▶ 【破談】G+0.30, 52〜156週クールダウン
                              └─ cohesion ≤ 0.05 ─▶ 【即時破談】

  (独立) ─ reserve≤0 ∧ Crisis≥0.72 ─▶ (破綻) ─ 6週後〜 毎週ホスト探索 ─▶ [pending: 強制編入, 命名権売却に傾く]`}</Code>
        <Formula>{`イベント種別の重み（週5%の抽選時）:
  wHq   = avgPride · closeness · 1.4            closeness = clamp(1.4 − ln(最大人口/2位人口)/ln 4)
  wName = avgPride · (0.4 + 0.6·closeness)
  wFis  = (債務最大 − 債務最小) · 1.2
  wGood = cohesion · 0.9

初期 cohesion = 受諾団体との平均 RS

住民投票（各メンバー m）:
  coh_m = cohesion + 0.4·(RS_leader,m − 0.5)
  z = 6·(coh_m − 0.35) + 2.5·(Crisis_m − 0.3) − 1.2·Pride_m·humil + N(0,0.4)
  賛成確率 = sigmoid(z)       （リーダーは常に賛成）

破談時: すべての (leader, m) 辺に G += 0.30 と「◯年の合併協議が『{原因}』で破談」を記録
        → 次回以降の RS が下がり、同じ組み合わせは再び成立しにくい（因縁の連鎖）`}</Formula>
        <H3>4-4. 合併種別の確定</H3>
        <Table
          head={['種別', '条件', '備考']}
          rows={[
            ['編入（吸収）', '人口1位÷2位 ≥ 3　または　1位÷(他の合計) ≥ 1.5　または　救済合併', 'ホストの名称を継承しやすい（命名①）。ホストも「合併済み」になる'],
            ['新設（対等）', '上記以外', '新名称を決定。本庁舎争い・名称争いが起きやすい'],
            ['部分合併', '住民投票で一部が離脱し2団体以上が賛成', '残った団体のみで合併。離脱団体は因縁を抱える'],
            ['部分提携', '賛成1以下だが cohesion ≥ 0.20', '連携協約・定住自立圏・広域連合のいずれか。bonus+0.08、G−0.10、reserve+0.04'],
            ['破談', 'それ以外／cohesion ≤ 0.05', '因縁G +0.30、長期クールダウン'],
            ['破綻→救済合併', 'ホスト候補（財政力≥0.35）が sigmoid(2·(fiscal−0.4)+1.5·(Ambition−0.3)) で受諾', 'ホスト不在なら破綻のまま存続（国の管理下）'],
          ]}
        />

        {/* ───────── 5 ───────── */}
        <H2 id="s5" n="5">自動命名＆由来生成ロジック</H2>
        <H3>5-1. 7パターンと選択重み</H3>
        <P>合併成立時、各パターンの重み w[k] を合併の背景から算出し、ルーレット選択する。名称生成に失敗した（重複・候補枯渇）パターンは除外して再抽選する。名称は「全1,741団体の語幹＋既出の新名称」と重複しないことを保証する。</P>
        <Table
          head={['#', 'パターン', '重み w[k]', '名称の生成規則', '由来文の骨子']}
          rows={[
            ['①', PATTERN_LABELS[0], '編入: 3（人口比5倍以上で+2、ホスト30万人以上で+12）／新設: 0.1', 'ホスト（最大人口）の語幹を継承', '「人口N人の◯◯が△△を編入。人口差X倍と大きく規模の大きい◯◯の名称を継承」'],
            ['②', PATTERN_LABELS[1], '(全員同郡? 1.6) ＋ (同一旧国? 0.5) ＋ 0.5·H̄', '共通の郡名（「◯◯郡」→「◯◯」）。なければ旧国名。使用済みなら失格', '「いずれも旧◯◯郡にゆかりがあり、歴史的一体感から採用」'],
            ['③', PATTERN_LABELS[2], '(地形険しさ平均>0.45? 0.9 : 0.5) ＋ (郡が異なる? 0.3)', '県ごとの山川湖海テーブル（石狩川・阿蘇山・琵琶湖…）から、険しければ山、そうでなければ川・湖・海を優先抽出', '「特定の自治体名を避け、◯◯県を代表する自然地名『△△山』から命名。◯◯は山麓/流域/湖畔に連なる」'],
            ['④', PATTERN_LABELS[3], '(本庁舎争い? 1.8) ＋ (名称争い? 2.0) ＋ 2·G_max ＋ (平均Pride>0.55 ∧ 比<2 ? 1)', 'ひらがな語彙（さくら・みらい…）または旧名のふりがなを2音ずつ接合（30%）', '揉め事の種類（名称/本庁舎/因縁/面子）で書き分け「どの旧町名にも偏らないひらがなで妥協」'],
            ['⑤', PATTERN_LABELS[4], '(平均Crisis>0.6? 1.5) ＋ (破綻団体を含む? 3.0) ＋ (財政力<0.3 ∧ 基金<0.25 ? 1.0)', '架空スポンサー名（ミライ電機・サンライズ食品…）。契約5/10/15/20年・年額0.6〜3.2億円を乱数決定', '「財政難を背景に◯◯とN年・年額X億円のネーミングライツ契約。住民の賛否が割れた」'],
            ['⑥', PATTERN_LABELS[5], '(新設 ∧ 2団体 ∧ 人口比<2.5 ? 0.9 : 0.1)', '各語幹の1文字ずつ（頭＋頭、頭＋末尾、…）。漢字2文字で重複しない組合せ', '「A市の『宮』とB市の『西』から一字ずつ取った折衷名」'],
            ['⑦', PATTERN_LABELS[6], '0.5 ＋ (県境をまたぐ? 0.6) ＋ (H̄<0.3 ? 0.4)', '45%: 県内での位置から決めた方位（東西南北中央）＋旧国名／それ以外: 瑞祥語（瑞穂・豊栄・朝日…）', '「新しい門出を祝し縁起のよい言葉から命名」／「地域の広がりを表すため◯を冠して命名」'],
          ]}
        />
        <Note>編入合併では ①の重みを高め、他パターンの重みを0.45倍に抑える（ただし本庁舎争い・名称争いが起きた編入は除く）。これにより「大都市が名前を変える」不自然さを避けつつ、揉めた編入では妥協名称が生まれる。</Note>
        <H3>5-2. 市町村の区別（接尾辞）</H3>
        <Formula>{`新自治体の合算人口 ≥ 50,000 → 「市」／ ≥ 3,000 → 「町」／ それ未満 → 「村」
名称 = 語幹 + 接尾辞    例: 「さくら」+ 52,310人 → さくら市`}</Formula>
        <H3>5-3. 由来文（ニュースログ）の生成ルール</H3>
        <Code title="生成パイプライン">{`story   = originStory(pattern, 文脈)            // パターンごとのテンプレート（5-1の最右列）
        + contextClauses.slice(0, 3)            // 背景文を優先度順に最大3文

contextClauses の優先度順:
  1. 因縁   G_max ≥ 0.3 の辺の理由 → 「『{reason}』という長年の因縁を乗り越えての合併となった。」
  2. 通勤   C̄ > 0.6               → 「両地域は通勤・通学で一体化した生活圏で、…」
  3. 財政   F̄ > 0.7               → 工業×住宅が成立すれば「◯◯の工業税収と△△の住宅人口が補い合う、ギブアンドテイク…」
  4. 交通   T̄ < 0.45              → 県境越えなら「県境と山地を越える合併で…」／それ以外「山間・海を隔てた不便さは…」
  5. 危機   平均Crisis > 0.6      → 「人口減少と財政難が決断を後押しした。」
  6. 救済   forced                → 「財政再生団体となった旧自治体の債務は、新自治体が国の支援のもとで引き継ぐ。」
  7. 本庁舎 hq フラグ              → 「本庁舎は◯◯に置き、△△は総合支所として存続することで決着した。」
                                     （60%の確率で人口の少ない側に本庁舎を置く＝妥協）

headline = {旧団体名}が{編入|新設}合併、「{新名称}」が誕生（人口N人）`}</Code>
        <Table
          head={['生成例（実際のログ形式）']}
          rows={[
            [<>【新設合併】南牧村・上野村が新設合併、「榛名村」が誕生（人口2,670人）<br /><span className="text-slate-400">由来: 特定の自治体名を避け、群馬県を代表する自然地名「榛名山」から命名。南牧村・上野村は榛名山の山麓に連なる地域である。人口減少と財政難が決断を後押しした。</span></>],
            [<>【編入合併】合志市・大津町が編入合併、「こもれび市」が誕生（人口95,334人）<br /><span className="text-slate-400">由来: 本庁舎の位置を巡る対立が名称協議にも飛び火し、どの旧町名にも偏らない「こもれび」とひらがな表記にすることで妥協した。大津町の工業税収と合志市の住宅人口が補い合う、ギブアンドテイクの関係が成立した。本庁舎は合志市に置き…</span></>],
            [<>【編入合併】釧路市が美幌町・弟子屈町を編入、「釧路市」体制へ（人口187,904人）<br /><span className="text-slate-400">由来: 人口162,688人の釧路市が美幌町・弟子屈町を編入。人口差は8.8倍と大きく、名称は規模の大きい釧路市を継承した。</span></>],
          ]}
        />

        {/* ───────── 6 ───────── */}
        <H2 id="s6" n="6">年次処理タイムライン</H2>
        <H3>6-1. 1週間（1tick）の実行優先順位 ―「曜日」フェーズ</H3>
        <P>1tick＝1週間を、依存関係の順に7つの曜日フェーズへ分割する。上流フェーズの結果が下流の入力になるため、順序の入れ替えは禁止。</P>
        <Table
          head={['優先', '曜日', '処理', '入力 → 出力']}
          rows={[
            ['1', '月', '人口動態: 自然増減 → 隣接間吸い上げ → 広域ハブ極化 → 域内集約', 'pop, attr, edge.T/C → pop'],
            ['2', '火', '指標更新: trend → reserve → Crisis → Pride → Ambition（未合併のみ）／災害ショック', 'pop, fiscal, G → crisis, pride, ambition'],
            ['3', '水', '破綻判定（reserve≤0 ∧ Crisis≥0.72）／破綻団体の救済ホスト探索（隔週）', 'crisis, reserve → bankrupt, 救済協議'],
            ['4', '木', '協議進行: イベント抽選 → cohesion更新 → 住民投票 → 合併確定/提携/破談/離脱', 'council, pride, debt → council.phase, G'],
            ['5', '金', '新規提案: 行動確率 p_act → オファー選定 → 受諾判定 → 協議会設置（lock）', 'Need, RS → council'],
            ['6', '土', '合併施行（pending かつ施行週到達）: 種別確定 → 命名 → 由来生成 → entity 付替え → ログ', 'council → Entity, SimEvent'],
            ['7', '日', '毎52週目のみ年次処理（下記）。週カウンタ+1', '—'],
          ]}
        />
        <H3>6-2. 年次処理（52週ごと・日曜フェーズ）</H3>
        <Code>{`1. 人口履歴 popHist[unit][year] を記録（trend 計算用）
2. aging += 0.004、nat を再計算
3. 因縁の自然減衰  G ← 0.96·G（0.02未満は0）
4. 通勤フロー c_ij を最新人口で再計算（重力モデル）
5. 年次スナップショット（自治体数・合併関与数・総人口）とニュース「◯◯年を迎える」を出力`}</Code>
        <H3>6-3. 25年間のフェーズ</H3>
        <Table
          head={['期間', 'M(t)', '典型的な出来事']}
          rows={[
            ['2025〜2028', '0.54→0.8', '好相性・高危機の団体が先行して協議会を設置。最初の合併は協議14〜44週＋投票6〜10週＋施行12〜26週を経て約1年後'],
            ['2029〜2037', '0.9→1.25', '政策の追い風が最大。多者合併・救済合併が集中。本庁舎争いによる破談と連携協約が増加'],
            ['2038〜2050', '1.2→0.55', '残った団体は「相性が悪い」「プライドが高い」「周囲が合併済み」で動けず、人口の吸い上げと破綻の時代へ'],
          ]}
        />
        <H3>6-4. 団体の状態遷移図（テキスト）</H3>
        <Code>{`                    ┌──────────── 申込拒否 / 破談 / 連携協約（クールダウン後に復帰）────────────┐
                    ▼                                                                           │
   ┌────────┐ 提案・受諾 ┌──────────┐ 住民投票可決 ┌─────────┐ 施行週 ┌──────────────┐ │
   │  独立  │──────────▶│  協議中  │─────────────▶│ 施行待ち │───────▶│ 合併済み(終端) │ │
   │(未合併)│            │(lock済み)│              │(lock済み)│        │ 再合併禁止     │ │
   └───┬────┘            └────┬─────┘              └─────────┘        └──────────────┘ │
       │                      └───────── 破談 / 提携 / 離脱 ───────────────────────────────┘
       │ reserve≤0 ∧ Crisis≥0.72                                   ▲
       ▼                                                           │ 救済ホスト受諾
   ┌────────┐───────────────────────────────────────────────────────┘
   │  破綻  │  （ホスト不在 → 破綻のまま存続し、人口の吸い上げで縮小）
   └────────┘`}</Code>

        {/* ───────── 7 ───────── */}
        <H2 id="s7" n="7">実装メモ・制約</H2>
        <Table
          head={['項目', '内容']}
          rows={[
            ['乱数', 'mulberry32 によるシード固定。同じシードなら同じ25年を再現（「別の未来」ボタンでシード変更）。'],
            ['計算量', '1週あたり O(ユニット1,741 + 辺4,496)。25年で約2〜3秒分の計算量。描画はCanvas2D＋Path2D、境界線は topojson.mesh で合併後の境界のみ再生成。'],
            ['沖縄県', '地図上は九州の西に移動表示（日本地図の慣例）。小笠原諸島は拡大して確認可能。'],
            ['推定値の扱い', '産業類型・財政・通勤・山地遮断・因縁は実データではなく推定値であり、「実在の自治体が将来こうなる」という予測ではない。社会シミュレーションとしての思考実験・可視化を目的とする。'],
            ['データ出典', '国土数値情報 行政区域データ（N03）／令和2年国勢調査／全国地方公共団体コード（ふりがな）。'],
            ['拡張余地', '都道府県境をまたぐ合併の特例法トリガ、住民投票の地域別集計、合併特例債のインセンティブ項、地価・鉄道ネットワークの動的反映など。'],
          ]}
        />
      </article>
    </div>
  )
}
