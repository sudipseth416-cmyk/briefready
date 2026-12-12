import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ArrowUpRight, FilePlus2, PanelLeft } from 'lucide-react'
import type { ApiUser } from '../../api'

/* ------------------------------------------------------------------ */
/*  BriefBento: dark overview dashboard for BriefReady.               */
/*  Layout and look adapted from the "Finance Bento" component on     */
/*  21st.dev, but every number here comes from your real projects.    */
/*  No extra packages. All styles are scoped under .bb                */
/* ------------------------------------------------------------------ */

export type BentoProject = {
  id: string
  title: string
  client: string
  type: string
  status: string
  updatedAt: string
  completion: number
  requirements: { classification: string }[]
  questions: string[]
}

type BriefBentoProps<T extends BentoProject> = {
  firstName: string
  projects: T[]
  onOpen: (project: T) => void
  onCreate: () => void
  onStudio: () => void
  role: ApiUser['role']
}

const ACCENT = '#ff8a5c'

const STATUSES = [
  { key: 'Draft', label: 'Draft', color: '#ffffff' },
  { key: 'Awaiting clarification', label: 'Needs clarity', color: '#ffb37a' },
  { key: 'Ready for review', label: 'Ready for review', color: '#c9cfff' },
  { key: 'Approved', label: 'Approved', color: '#8cf0b5' },
]

const REQUIREMENT_CLASSES = [
  { key: 'Confirmed', color: '#ffffff' },
  { key: 'Suggested', color: '#a9b2ff' },
  { key: 'Missing', color: '#ffb37a' },
]

const CSS = `
.bb{font-family:'DM Sans',ui-sans-serif,system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased;color:#fff;width:100%;
  --acc:${ACCENT};--t2:rgba(255,255,255,.66);--t3:rgba(255,255,255,.42);--hair:rgba(255,255,255,.12);--ease:cubic-bezier(.32,.72,0,1)}
.bb *{box-sizing:border-box}
.bb button{font-family:inherit}
.bb-canvas{position:relative;padding:22px;border-radius:28px;overflow:hidden;
  background:radial-gradient(640px 320px at 92% -8%,rgba(255,138,92,.18),transparent 62%),radial-gradient(520px 320px at 0% 104%,rgba(90,110,255,.16),transparent 62%),#000}
.bb-top{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-bottom:20px}
.bb .bb-top h1{margin:0;color:#fff;font-size:30px;font-weight:700;letter-spacing:-.03em;line-height:1.1}
.bb .bb-top p{margin:7px 0 0;color:var(--t2);font-size:13.5px;line-height:1.4}
.bb-actions{display:flex;gap:10px;flex-wrap:wrap}
.bb-btn{display:inline-flex;align-items:center;gap:8px;height:40px;padding:0 16px;border-radius:13px;font-size:13px;font-weight:600;cursor:pointer;border:1px solid transparent;transition:transform .2s,background .2s}
.bb-btn:hover{transform:translateY(-1px)}
.bb-btn:focus-visible,.bb-row-btn:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
.bb-btn.pri{background:var(--acc);color:#0b0b0c}
.bb-btn.sec{background:rgba(255,255,255,.08);border-color:var(--hair);color:#fff}
.bb-btn.sec:hover{background:rgba(255,255,255,.14)}

.bb-grid{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:14px}
.bb-pipe{grid-column:span 8;min-height:340px}
.bb-reqs{grid-column:span 4;min-height:340px}
.bb-kpi{grid-column:span 3;min-height:184px;display:flex;flex-direction:column}
.bb-recent{grid-column:span 7}
.bb-qs{grid-column:span 5}
@media (max-width:1199px){
  .bb-pipe,.bb-reqs,.bb-recent,.bb-qs{grid-column:span 12}
  .bb-kpi{grid-column:span 6}
}
@media (max-width:560px){
  .bb-canvas{padding:16px 14px}
  .bb-kpi{grid-column:span 12}
  .bb .bb-top h1{font-size:25px}
}

.bb-card{position:relative;border-radius:26px;overflow:hidden;padding:22px 24px;opacity:0;transform:translateY(14px) scale(.985);
  transition:opacity .7s ease,transform .9s var(--ease)}
.bb-in .bb-card{opacity:1;transform:none}
.bb-card::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:2;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.2),inset 0 0 0 1px rgba(255,255,255,.06)}
.bb-card>*{position:relative;z-index:1}
.bb-glow::before{content:"";position:absolute;left:10%;right:10%;top:16%;bottom:-6%;border-radius:90px;filter:blur(60px);z-index:0}
.bb-blue{background:linear-gradient(180deg,#b9a6ff 0%,#2e43ff 36%,#2e43ff 74%,#6d7dff 100%)}
.bb-blue::before{background:#05082a}
.bb-graph{background:linear-gradient(180deg,#9a9aa8 0%,#3a3a44 36%,#3a3a44 74%,#55555f 100%)}
.bb-graph::before{background:#060608}
.bb-copper{background:linear-gradient(180deg,#f6bf96 0%,#c2683a 36%,#c2683a 74%,#dc8a5c 100%)}
.bb-copper::before{background:#1d0b05}
.bb-solid{background:var(--acc);color:#0b0b0c}
.bb-solid::after{box-shadow:inset 0 1px 0 rgba(255,255,255,.5)}
.bb-glass{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px)}
.bb-glass::after{display:none}

.bb-row{display:flex;align-items:center;gap:12px}
.bb-between{justify-content:space-between}
.bb-ttl{font-size:18px;font-weight:600;letter-spacing:-.02em}
.bb-cap{font-size:13px;font-weight:600;color:var(--t2)}
.bb-solid .bb-cap{color:rgba(0,0,0,.62)}
.bb-muted{font-size:13px;color:var(--t2);font-weight:500}
.bb-solid .bb-muted{color:rgba(0,0,0,.6)}
.bb-chip{display:inline-flex;align-items:center;height:24px;padding:0 10px;border-radius:12px;background:rgba(0,0,0,.55);color:#fff;font-size:12px;font-weight:600}
.bb-big{font-size:68px;font-weight:200;letter-spacing:-.045em;line-height:1;font-variant-numeric:tabular-nums}
.bb-num{font-size:46px;font-weight:200;letter-spacing:-.04em;line-height:1;font-variant-numeric:tabular-nums}
.bb-bigrow{display:flex;align-items:flex-end;gap:14px;margin-top:18px}
.bb-bigrow .bb-muted{padding-bottom:8px}

.bb-stack{display:flex;gap:4px;height:16px;margin-top:30px}
.bb-seg{flex:1 1 0;min-width:0;border-radius:8px;transform:scaleX(0);transform-origin:left;transition:transform .9s var(--ease)}
.bb-in .bb-seg{transform:none}
.bb-legend{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-top:18px}
@media (max-width:700px){.bb-legend{grid-template-columns:repeat(2,minmax(0,1fr))}}
.bb-leg-top{display:flex;align-items:center;gap:7px;font-size:12.5px;font-weight:500;color:var(--t2)}
.bb-leg-top i{width:8px;height:8px;border-radius:50%;flex:none}
.bb-leg-val{margin-top:5px;font-size:24px;font-weight:300;letter-spacing:-.03em;font-variant-numeric:tabular-nums}
.bb-leg-val small{font-size:12.5px;color:var(--t3);font-weight:500;margin-left:6px;letter-spacing:0}

.bb-gauge{display:block;width:100%;max-width:300px;height:auto;margin:14px auto 4px}
@keyframes bbtk{to{opacity:1}}
.bb-rl{margin-top:6px}
.bb-rl-row{display:flex;align-items:center;gap:10px;height:34px}
.bb-rl-row+.bb-rl-row{border-top:1px solid rgba(255,255,255,.1)}
.bb-rl-row i{width:8px;height:8px;border-radius:50%;flex:none}
.bb-rl-row span{flex:1;font-size:13.5px;font-weight:600}
.bb-rl-row b{font-size:13.5px;font-weight:500;font-variant-numeric:tabular-nums}

.bb-ticks{display:flex;gap:3px;height:22px;align-items:flex-end}
.bb-ticks i{flex:1 1 0;min-width:0;height:62%;border-radius:2px;background:rgba(255,255,255,.22);transition:background .25s}
.bb-solid .bb-ticks i{background:rgba(0,0,0,.2)}
.bb-ticks i.tall{height:100%}
.bb-in .bb-ticks i.on{background:var(--c,#fff)}
.bb-kpi .bb-num{margin-top:14px}
.bb-kpi .bb-foot{margin:8px 0 18px;font-size:12.5px;color:var(--t2);font-weight:500}
.bb-kpi .bb-ticks{margin-top:auto}
.bb-solid .bb-foot{color:rgba(0,0,0,.62)}

.bb-list{margin-top:10px;display:flex;flex-direction:column}
.bb-row-btn{display:flex;align-items:center;gap:14px;width:100%;padding:12px 8px;margin:0;border:0;border-radius:16px;background:transparent;color:inherit;text-align:left;cursor:pointer;transition:background .2s}
.bb-row-btn+.bb-row-btn{box-shadow:0 -1px 0 rgba(255,255,255,.08)}
.bb-row-btn:hover{background:rgba(255,255,255,.07)}
.bb-avatar{width:38px;height:38px;border-radius:12px;display:grid;place-items:center;flex:none;font-size:14px;font-weight:700;color:#0b0b0c}
.bb-main{flex:1;min-width:0}
.bb-main strong{display:block;font-size:14.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bb-main small{display:block;margin-top:2px;font-size:12.5px;color:var(--t2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bb-state{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;white-space:nowrap}
.bb-state i{width:7px;height:7px;border-radius:50%}
.bb-prog{width:112px;flex:none}
.bb-prog .bb-ticks{height:14px}
.bb-prog span{display:block;margin-top:5px;font-size:11.5px;color:var(--t2);font-weight:600;text-align:right;font-variant-numeric:tabular-nums}
.bb-arrow{flex:none;color:var(--t3)}
.bb-row-btn:hover .bb-arrow{color:#fff}
@media (max-width:860px){.bb-prog,.bb-state{display:none}}

.bb-q strong{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;line-height:1.35}
.bb-copper .bb-row-btn:hover{background:rgba(0,0,0,.18)}
.bb-copper .bb-row-btn+.bb-row-btn{box-shadow:0 -1px 0 rgba(255,255,255,.18)}
.bb-copper .bb-arrow{color:rgba(255,255,255,.7)}
.bb-empty{margin:18px 0 6px;font-size:14px;color:var(--t2);line-height:1.5}

@media (prefers-reduced-motion:reduce){
  .bb-card,.bb-seg{transition:none;transform:none;opacity:1}
}
`

function useCountUp(target: number, duration = 900) {
  const [value, setValue] = useState(0)
  const current = useRef(0)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      current.current = target
      setValue(target)
      return
    }
    const from = current.current
    const start = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - t, 3)
      const next = from + (target - from) * eased
      current.current = next
      setValue(next)
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, duration])
  return Math.round(value)
}

/** A row of small tick marks. `fraction` (0 to 1) of them light up. */
function Ticks({ fraction, count = 32, color }: { fraction: number; count?: number; color?: string }) {
  const filled = Math.round(Math.max(0, Math.min(1, fraction)) * count)
  return (
    <div className="bb-ticks" style={color ? ({ '--c': color } as CSSProperties) : undefined} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <i key={i} className={`${i < filled ? 'on' : ''} ${i % 6 === 0 ? 'tall' : ''}`} style={{ transitionDelay: `${300 + i * 14}ms` }} />
      ))}
    </div>
  )
}

function polar(radius: number, degrees: number): [number, number] {
  const a = (degrees * Math.PI) / 180
  return [radius * Math.cos(a), radius * Math.sin(a)]
}

function Gauge({ counts, total }: { counts: number[]; total: number }) {
  const ticks = 56
  const confirmedShare = total ? counts[0] / total : 0
  const lines = Array.from({ length: ticks + 1 }, (_, i) => {
    const f = i / ticks
    let color = 'rgba(255,255,255,.18)'
    let opacity = 1
    if (total) {
      const first = counts[0] / total
      const second = first + counts[1] / total
      const index = f <= first ? 0 : f <= second ? 1 : 2
      color = REQUIREMENT_CLASSES[index].color
    } else {
      opacity = 0.6
    }
    const a = 180 + f * 180
    const [x1, y1] = polar(136, a)
    const [x2, y2] = polar(i % 7 === 0 ? 112 : 119, a)
    return { x1, y1, x2, y2, color, opacity, i }
  })
  return (
    <svg className="bb-gauge" viewBox="-150 -150 300 168" role="img" aria-label={`${Math.round(confirmedShare * 100)} percent of requirements are confirmed`}>
      {lines.map((l) => (
        <line key={l.i} x1={l.x1.toFixed(1)} y1={l.y1.toFixed(1)} x2={l.x2.toFixed(1)} y2={l.y2.toFixed(1)} stroke={l.color} strokeOpacity={l.opacity}
          strokeWidth="3.2" strokeLinecap="round" style={{ opacity: 0, animation: `bbtk .4s ${l.i * 12}ms forwards` }} />
      ))}
      <text y="-20" textAnchor="middle" fontSize="52" fontWeight="200" fill="#fff" letterSpacing="-2" fontFamily="'DM Sans',sans-serif">
        {Math.round(confirmedShare * 100)}
        <tspan fontSize="17" dy="-24" fill="rgba(255,255,255,.66)">%</tspan>
      </text>
      <text y="2" textAnchor="middle" fontSize="12.5" fontWeight="500" fill="rgba(255,255,255,.66)" fontFamily="'DM Sans',sans-serif">confirmed</text>
    </svg>
  )
}

export default function BriefBento<T extends BentoProject>({ firstName, projects, onOpen, onCreate, onStudio, role }: BriefBentoProps<T>) {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true))
    return () => cancelAnimationFrame(frame)
  }, [])

  const stats = useMemo(() => {
    const byStatus = STATUSES.map((s) => projects.filter((p) => p.status === s.key).length)
    const reqCounts = REQUIREMENT_CLASSES.map((c) => projects.reduce((sum, p) => sum + p.requirements.filter((r) => r.classification === c.key).length, 0))
    const average = projects.length ? Math.round(projects.reduce((sum, p) => sum + (p.completion || 0), 0) / projects.length) : 0
    const open = projects
      .filter((p) => p.status !== 'Approved')
      .flatMap((p) => p.questions.map((question) => ({ question, project: p })))
    return { byStatus, reqCounts, reqTotal: reqCounts.reduce((a, b) => a + b, 0), average, open }
  }, [projects])

  const total = projects.length
  const totalCount = useCountUp(total)
  const clarityCount = useCountUp(stats.byStatus[1])
  const reviewCount = useCountUp(stats.byStatus[2])
  const approvedCount = useCountUp(stats.byStatus[3])
  const averageCount = useCountUp(stats.average)

  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const today = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date())
  const share = (n: number) => (total ? n / total : 0)

  return (
    <div className="bb">
      <style>{CSS}</style>
      <div className={`bb-canvas ${ready ? 'bb-in' : ''}`}>
        <header className="bb-top">
          <div>
            <h1>{greeting}, {firstName}</h1>
            <p>{today}. Here is where your briefs stand.</p>
          </div>
          <div className="bb-actions">
            <button type="button" className="bb-btn pri" onClick={onCreate}><FilePlus2 size={16} /> {role === 'client' ? 'Create project brief' : 'Analyze a brief'}</button>
            {role === 'client' && <button type="button" className="bb-btn sec" onClick={onStudio}><PanelLeft size={16} /> Client Studio</button>}
          </div>
        </header>

        <div className="bb-grid">
          <section className="bb-card bb-glow bb-blue bb-pipe" aria-label="Pipeline">
            <div className="bb-row bb-between">
              <div className="bb-ttl">Your pipeline</div>
              <span className="bb-chip">{stats.average}% average completion</span>
            </div>
            <div className="bb-bigrow">
              <span className="bb-big">{totalCount}</span>
              <span className="bb-muted">{total === 1 ? 'brief' : 'briefs'} in your workspace</span>
            </div>
            <div className="bb-stack" role="img" aria-label="Projects by status">
              {total === 0 && <div className="bb-seg" style={{ background: 'rgba(255,255,255,.25)' }} />}
              {STATUSES.map((s, i) => stats.byStatus[i] > 0 && (
                <div key={s.key} className="bb-seg" style={{ flexGrow: stats.byStatus[i], background: s.color, transitionDelay: `${200 + i * 120}ms` }} />
              ))}
            </div>
            <div className="bb-legend">
              {STATUSES.map((s, i) => (
                <div key={s.key}>
                  <div className="bb-leg-top"><i style={{ background: s.color }} />{s.label}</div>
                  <div className="bb-leg-val">{stats.byStatus[i]}<small>{Math.round(share(stats.byStatus[i]) * 100)}%</small></div>
                </div>
              ))}
            </div>
          </section>

          <section className="bb-card bb-glow bb-graph bb-reqs" aria-label="Requirements">
            <div className="bb-row bb-between">
              <div className="bb-ttl">Requirements</div>
              <span className="bb-chip">{stats.reqTotal} total</span>
            </div>
            <Gauge counts={stats.reqCounts} total={stats.reqTotal} />
            <div className="bb-rl">
              {REQUIREMENT_CLASSES.map((c, i) => (
                <div className="bb-rl-row" key={c.key}>
                  <i style={{ background: c.color }} />
                  <span>{c.key}</span>
                  <b>{stats.reqCounts[i]}</b>
                </div>
              ))}
            </div>
          </section>

          <section className="bb-card bb-solid bb-kpi" aria-label="Needs clarity">
            <div className="bb-cap">Needs clarity</div>
            <div className="bb-num">{clarityCount}</div>
            <div className="bb-foot">Waiting on answers</div>
            <Ticks fraction={share(stats.byStatus[1])} />
          </section>
          <section className="bb-card bb-glass bb-kpi" aria-label="Ready for review">
            <div className="bb-cap">Ready for review</div>
            <div className="bb-num">{reviewCount}</div>
            <div className="bb-foot">Waiting for a decision</div>
            <Ticks fraction={share(stats.byStatus[2])} color="#c9cfff" />
          </section>
          <section className="bb-card bb-glass bb-kpi" aria-label="Approved">
            <div className="bb-cap">Approved</div>
            <div className="bb-num">{approvedCount}</div>
            <div className="bb-foot">Ready to build</div>
            <Ticks fraction={share(stats.byStatus[3])} color="#8cf0b5" />
          </section>
          <section className="bb-card bb-glass bb-kpi" aria-label="Average completion">
            <div className="bb-cap">Average completion</div>
            <div className="bb-num">{averageCount}%</div>
            <div className="bb-foot">Across all briefs</div>
            <Ticks fraction={stats.average / 100} color={ACCENT} />
          </section>

          <section className="bb-card bb-glass bb-recent" aria-label="Recent projects">
            <div className="bb-ttl">Recent projects</div>
            <div className="bb-list">
              {projects.slice(0, 5).map((p) => {
                const status = STATUSES.find((s) => s.key === p.status)
                return (
                  <button type="button" key={p.id} className="bb-row-btn" onClick={() => onOpen(p)}>
                    <span className="bb-avatar" style={{ background: status?.color ?? '#fff' }} aria-hidden="true">{p.title.charAt(0).toUpperCase()}</span>
                    <span className="bb-main"><strong>{p.title}</strong><small>{p.client}, {p.type}</small></span>
                    <span className="bb-state"><i style={{ background: status?.color ?? '#fff' }} />{status?.label ?? p.status}</span>
                    <span className="bb-prog">
                      <Ticks fraction={(p.completion || 0) / 100} count={18} color={status?.color} />
                      <span>{p.completion || 0}%</span>
                    </span>
                    <ArrowUpRight className="bb-arrow" size={17} aria-hidden="true" />
                  </button>
                )
              })}
              {projects.length === 0 && <p className="bb-empty">No briefs yet. Create your first one to see it here.</p>}
            </div>
          </section>

          <section className="bb-card bb-glow bb-copper bb-qs" aria-label="Open questions">
            <div className="bb-row bb-between">
              <div className="bb-ttl">Open questions</div>
              <span className="bb-chip">{stats.open.length} to answer</span>
            </div>
            <div className="bb-list">
              {stats.open.slice(0, 4).map(({ question, project }, i) => (
                <button type="button" key={`${project.id}-${i}`} className="bb-row-btn bb-q" onClick={() => onOpen(project)}>
                  <span className="bb-main"><strong>{question}</strong><small>{project.title}</small></span>
                  <ArrowUpRight className="bb-arrow" size={17} aria-hidden="true" />
                </button>
              ))}
              {stats.open.length === 0 && <p className="bb-empty">You are all caught up. Every open question has an answer.</p>}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
