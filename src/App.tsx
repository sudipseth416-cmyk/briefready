import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowLeft, ArrowUpRight, Bell, BookOpen, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight,
  CircleCheck, CircleHelp, ClipboardCheck, Clock3, Copy, FileCheck2, FilePlus2, FolderKanban, Gauge,
  HelpCircle, LayoutDashboard, LogOut, Menu, MessageCircleQuestion, MoreHorizontal, PanelLeft, Pencil, Plus,
  RotateCcw, Search, Send, Settings2, Sparkles, Tag, Trash2, WandSparkles, X, Zap,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { emptyStudioDraft, initialProjects, navItems, starterRequest, studioFeatures, studioPages, studioTypes, workspaceProfile } from './data'
import { loadProjects, loadStudio, saveProjects, saveStudio } from './storage'
import type { Project, Requirement, RequirementClass, StudioDraft } from './types'
import { analyzeProject, createProject as createProjectApi, listProjects, login, register, updateProject as updateProjectApi } from './api'
import type { AnalysisData, ApiUser } from './api'
import AetherFlowHero from './components/ui/aether-flow-hero'
import PendulumWipeHero from './components/ui/pendulum-wipe-hero'
import UiverseLoader from './components/ui/uiverse-loader'

type View = 'Overview' | 'Projects' | 'Clarifications' | 'Approvals' | 'New brief' | 'Client studio'
type Session = { token: string; user: ApiUser }

const iconMap: Record<string, LucideIcon> = { LayoutDashboard, FolderKanban, MessageCircleQuestion, CircleCheck }

const fadeUp = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.38, ease: [0.22, 1, 0.36, 1] },
}

function makeId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}

function loadSession(): Session | null {
  try { const saved = localStorage.getItem('briefready.session.v1'); return saved ? JSON.parse(saved) as Session : null } catch { return null }
}

function projectFromAnalysis(request: string, title: string, client: string, analysis: AnalysisData): Project {
  const makeRequirement = (item: { text: string; sourceQuote?: string | null; detail: string }, classification: RequirementClass): Requirement => ({ id: makeId('req'), text: item.text, classification, sourceQuote: item.sourceQuote || undefined, detail: item.detail, approved: classification === 'Confirmed' })
  return { id: makeId('project'), title: title.trim() || 'Untitled brief', client: client.trim() || 'New client', type: 'Assisted brief', status: 'Awaiting clarification', updatedAt: 'Just now', completion: 36, color: '#edcfbd', originalRequest: request, requirements: [...analysis.confirmedRequirements.map((item) => makeRequirement(item, 'Confirmed')), ...analysis.ambiguousRequirements.map((item) => makeRequirement(item, 'Ambiguous')), ...analysis.missingInformation.map((item) => makeRequirement(item, 'Missing')), ...analysis.suggestions.map((item) => makeRequirement(item, 'Suggested'))], questions: analysis.clarificationQuestions, deliverables: analysis.deliverables }
}

function analyzeRequest(request: string, title: string, client: string): Project {
  const source = request.trim() || starterRequest
  const lower = source.toLowerCase()
  const requirements: Requirement[] = []
  const add = (text: string, classification: RequirementClass, quote: string | undefined, detail: string) => requirements.push({ id: makeId('req'), text, classification, sourceQuote: quote, detail, approved: classification === 'Confirmed' })
  if (lower.includes('website') || lower.includes('web')) add('A responsive website', 'Confirmed', source.match(/.{0,20}(website|web).{0,38}/i)?.[0].trim(), 'The request names a web presence. The final page count still needs confirmation.')
  if (lower.includes('product')) add('Product pages or a product catalog', 'Confirmed', source.match(/.{0,22}product.{0,42}/i)?.[0].trim(), 'Product content is explicitly mentioned in the request.')
  if (lower.includes('contact')) add('A way for customers to contact the business', 'Confirmed', source.match(/.{0,22}contact.{0,35}/i)?.[0].trim(), 'Contact functionality is requested; the preferred channel is still open.')
  if (lower.includes('dashboard')) add('A dashboard for the intended team', 'Confirmed', source.match(/.{0,22}dashboard.{0,42}/i)?.[0].trim(), 'The request names a dashboard but does not yet define the data model or roles.')
  if (lower.includes('reserve') || lower.includes('booking')) add('A reservation or booking path', 'Confirmed', source.match(/.{0,20}(reserve|booking).{0,40}/i)?.[0].trim(), 'A booking experience is requested; the provider and rules need confirmation.')
  if (lower.includes('modern') || lower.includes('professional') || lower.includes('warm') || lower.includes('simple')) add('A specific visual tone', 'Ambiguous', source.match(/.{0,24}(modern|professional|warm|simple).{0,26}/i)?.[0].trim(), 'Words that describe a feeling are useful signals, but they need a reference, examples, or a short design direction.')
  if (lower.includes('quick') || lower.includes('fast') || lower.includes('soon')) add('A fast delivery timeline', 'Ambiguous', source.match(/.{0,20}(quick|fast|soon).{0,30}/i)?.[0].trim(), 'The urgency is clear, but no date or milestone has been specified.')
  add('Exact scope and content responsibility', 'Missing', undefined, 'The request does not provide enough detail to confirm page count, content ownership, or handoff expectations.')
  add('A lightweight search or filter experience', 'Suggested', undefined, 'A possible enhancement based on the need to help users find information quickly. This remains a proposal until approved.')
  return {
    id: makeId('project'), title: title.trim() || 'Untitled brief', client: client.trim() || 'New client', type: 'Assisted brief', status: 'Awaiting clarification', updatedAt: 'Just now', completion: 36, color: '#edcfbd', originalRequest: source, requirements,
    questions: ['What does the first release need to include?', 'Do you have visual references or existing brand assets?', 'Who will provide the copy, imagery, and other content?'],
    deliverables: ['Project scope and requirements', 'Responsive experience', 'Content and asset checklist', 'Review-ready specification'],
  }
}

function App() {
  const [session, setSession] = useState<Session | null>(() => loadSession())
  const [view, setView] = useState<View>('Overview')
  const [projects, setProjects] = useState<Project[]>(() => loadProjects(initialProjects))
  const [studio, setStudio] = useState<StudioDraft>(() => loadStudio(emptyStudioDraft))
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null)
  const [toast, setToast] = useState('')
  const [mobileNav, setMobileNav] = useState(false)

  useEffect(() => {
    if (session) localStorage.setItem('briefready.session.v1', JSON.stringify(session))
    else localStorage.removeItem('briefready.session.v1')
  }, [session])
  useEffect(() => saveProjects(projects), [projects])
  useEffect(() => saveStudio(studio), [studio])
  useEffect(() => {
    if (!session?.token) return
    listProjects(session.token).then(({ projects: remoteProjects }) => setProjects(remoteProjects)).catch((error: Error) => setToast(error.message))
  }, [session])
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 2600)
    return () => window.clearTimeout(timer)
  }, [toast])

  if (!session) return <PendulumAuthScreen onAuthenticated={setSession} onDemo={() => setSession({ token: '', user: { id: 'demo-user', name: workspaceProfile.name, email: workspaceProfile.email, role: 'freelancer' } })} />

  const selectedProject = projects.find((project) => project.id === selectedProjectId) ?? null
  const openProject = (project: Project) => { setSelectedProjectId(project.id); setView('Projects'); setMobileNav(false) }
  const updateProject = (updated: Project) => {
    setProjects((current) => current.map((project) => project.id === updated.id ? updated : project))
    if (session.token) updateProjectApi(session.token, updated).catch((error: Error) => setToast(error.message))
  }
  const createBrief = async (request: string, title: string, client: string) => {
    try {
      const project = session.token ? projectFromAnalysis(request, title, client, (await analyzeProject(session.token, request)).data) : analyzeRequest(request, title, client)
      const savedProject = session.token ? (await createProjectApi(session.token, project)).project : project
      setProjects((current) => [savedProject, ...current.filter((item) => item.id !== savedProject.id)])
      setSelectedProjectId(savedProject.id)
      setView('Projects')
      setToast('Brief analyzed and saved to Projects')
    } catch (error) {
      setToast(error instanceof Error ? error.message : 'Unable to analyze request')
    }
  }
  const duplicateProject = async (project: Project) => {
    const copy = { ...project, id: makeId('project'), title: `${project.title} copy`, status: 'Draft' as const, updatedAt: 'Just now' }
    const savedCopy = session.token ? (await createProjectApi(session.token, copy)).project : copy
    setProjects((current) => [savedCopy, ...current])
    setToast('Project duplicated')
  }
  const finishStudio = async (project: Project) => {
    try {
      const savedProject = session.token ? (await createProjectApi(session.token, project)).project : project
      setProjects((current) => [savedProject, ...current])
      setView('Projects')
      setSelectedProjectId(savedProject.id)
      setToast('Studio project created')
    } catch (error) { setToast(error instanceof Error ? error.message : 'Unable to save Studio project') }
  }

  return (
    <div className="app-shell">
      <Sidebar view={view} setView={(next) => { setView(next); setSelectedProjectId(null); setMobileNav(false) }} open={mobileNav} onLogout={() => setSession(null)} />
      <main className="main-shell">
        <Topbar onMenu={() => setMobileNav((open) => !open)} onCreate={() => { setView('New brief'); setSelectedProjectId(null) }} />
        <AnimatePresence mode="wait">
          <motion.div key={`${view}-${selectedProjectId ?? 'none'}`} className="page-wrap" {...fadeUp}>
            {view === 'Overview' && <Overview projects={projects} onOpen={openProject} onCreate={() => setView('New brief')} onStudio={() => setView('Client studio')} />}
            {view === 'Projects' && (selectedProject ? <ProjectDetail project={selectedProject} onBack={() => setSelectedProjectId(null)} onUpdate={updateProject} onDuplicate={() => duplicateProject(selectedProject)} onToast={setToast} /> : <ProjectsView projects={projects} onOpen={openProject} onCreate={() => setView('New brief')} />)}
            {view === 'Clarifications' && <QueueView kind="clarification" projects={projects} onOpen={openProject} />}
            {view === 'Approvals' && <QueueView kind="approval" projects={projects} onOpen={openProject} />}
            {view === 'New brief' && <NewBrief onCancel={() => setView('Overview')} onAnalyze={createBrief} />}
            {view === 'Client studio' && <ClientStudio value={studio} onChange={setStudio} onDone={finishStudio} />}
          </motion.div>
        </AnimatePresence>
      </main>
      <AnimatePresence>{toast && <motion.div className="toast" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 18 }}><CheckCircle2 size={17} /> {toast}</motion.div>}</AnimatePresence>
    </div>
  )
}

function LandingSections({ onCta }: { onCta: () => void }) {
  return <section className="landing-sections" aria-label="BriefReady product overview">
    <div className="landing-section-intro"><span className="section-kicker">The clear-work system</span><h2>Make the first conversation useful.</h2><p>BriefReady turns scattered thoughts into a shared starting point—clear enough to approve, practical enough to build from, and easy to keep moving.</p></div>
    <div className="landing-section-grid">
      <article id="how-it-works" className="landing-section-card landing-section-card-dark"><div className="landing-card-number">01 / HOW IT WORKS</div><div className="landing-card-icon"><Sparkles size={18} /></div><h3>Turn a rough message into a shared direction.</h3><p>Paste the request exactly as you received it. BriefReady finds what is confirmed, what is fuzzy, and what needs a decision before anyone starts building.</p><div className="landing-flow"><span>Request</span><i>→</i><span>Clarity</span><i>→</i><span>Approval</span></div><button className="landing-text-button" onClick={onCta}>See the flow <ArrowUpRight size={15} /></button></article>
      <article id="freelancers" className="landing-section-card"><div className="landing-card-number">02 / FREELANCER FLOW</div><div className="landing-card-icon landing-card-icon-coral"><ClipboardCheck size={18} /></div><h3>Know what you can promise before you start.</h3><p>Move from “make it good” to a brief you can scope, discuss, and send back for approval — without losing the client’s original voice.</p><ul className="landing-check-list"><li><Check size={14} /> Preserve the source request</li><li><Check size={14} /> Surface questions early</li><li><Check size={14} /> Align before production begins</li></ul><button className="landing-text-button" onClick={onCta}>Build a freelancer brief <ArrowUpRight size={15} /></button></article>
      <article id="clients" className="landing-section-card"><div className="landing-card-number">03 / CLIENT STUDIO</div><div className="landing-card-icon landing-card-icon-sage"><CircleCheck size={18} /></div><h3>Give your idea shape before it becomes a task list.</h3><p>Work through the decisions that matter — pages, visual direction, features, technical preferences, timing, and the details that make the project yours.</p><ul className="landing-check-list"><li><Check size={14} /> Describe the outcome you want</li><li><Check size={14} /> Review every choice together</li><li><Check size={14} /> Hand over a stronger starting point</li></ul><button className="landing-text-button" onClick={onCta}>Open Client Studio <ArrowUpRight size={15} /></button></article>
    </div>
    <div className="landing-bottom-cta"><div><span className="section-kicker">Make the next conversation count</span><h2>Bring the messy part.</h2><p>Leave with a brief everyone can understand.</p></div><button className="pwh-landing-cta" onClick={onCta}>Start a brief <ArrowUpRight size={17} /></button></div>
  </section>
}

function PendulumAuthScreen({ onAuthenticated, onDemo }: { onAuthenticated: (session: Session) => void; onDemo: () => void }) {
  const [showForm, setShowForm] = useState(false)
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<ApiUser['role']>('freelancer')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setError(''); setBusy(true)
      try { onAuthenticated(mode === 'login' ? await login(email, password) : await register(name, email, password, role)) } catch (requestError) { setError(requestError instanceof Error ? requestError.message : 'Unable to continue') } finally { setBusy(false) }
  }
  return <div className="pwh-auth-page"><PendulumWipeHero brand="briefready" questions={['CLIENT SAYS\n“MAKE IT GOOD.”', 'SCOPE KEEPS\nSHIFTING?', 'DETAILS STILL\nMISSING?']} answers={['BRIEF\nREADY.', 'DECISIONS\nCLEAR.', 'WORK\nALIGNED.']} tagline="BriefReady turns vague requests into clear, approval-ready project briefs." ctaLabel="Start a brief" onCta={() => { setShowForm(true); setError('') }} /><LandingSections onCta={() => { setShowForm(true); setError('') }} />{showForm && <motion.div className="pwh-auth-sheet" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}><motion.div className="pwh-auth-card" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}><button className="pwh-auth-close" onClick={() => setShowForm(false)} aria-label="Close sign in"><X size={18} /></button><div className="auth-form-header"><span className="section-kicker">{mode === 'login' ? 'Welcome back' : 'Create your workspace'}</span><h2>{mode === 'login' ? 'Sign in to BriefReady' : 'Start with a clear brief'}</h2><p>{mode === 'login' ? 'Your project decisions are waiting.' : 'A professional home for the work before the work.'}</p></div><form className="auth-form" onSubmit={submit}>{mode === 'register' && <Field label="Your name" placeholder="e.g. Alex Kim" value={name} onChange={setName} />}<Field label="Email address" placeholder="you@studio.co" value={email} onChange={setEmail} /><label className="field-label">Password<input type="password" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" required /></label>{mode === 'register' && <div className="role-choice"><span className="field-label">I’m joining as</span><div className="segmented"><button type="button" className={role === 'freelancer' ? 'selected' : ''} onClick={() => setRole('freelancer')}>Freelancer</button><button type="button" className={role === 'client' ? 'selected' : ''} onClick={() => setRole('client')}>Client</button></div></div>}{error && <div className="auth-error"><CircleHelp size={15} /> {error}</div>}<button className="primary-button auth-submit" disabled={busy}>{busy ? <><UiverseLoader compact /> Connecting…</> : <>Sign in <ArrowUpRight size={16} /></>}</button></form><div className="auth-divider"><span>or</span></div><button className="outline-button auth-demo" onClick={onDemo}><WandSparkles size={16} /> Explore demo workspace</button><p className="auth-switch">{mode === 'login' ? 'New to BriefReady?' : 'Already have an account?'} <button onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError('') }}>{mode === 'login' ? 'Create an account' : 'Sign in'}</button></p><small className="auth-note">Demo mode keeps your work in this browser. Live accounts save through the local API.</small></motion.div></motion.div>}</div>
}

function AuthScreen({ onAuthenticated, onDemo }: { onAuthenticated: (session: Session) => void; onDemo: () => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<ApiUser['role']>('freelancer')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      const result = mode === 'login' ? await login(email, password) : await register(name, email, password, role)
      onAuthenticated(result)
    } catch (requestError) { setError(requestError instanceof Error ? requestError.message : 'Unable to continue') }
    finally { setBusy(false) }
  }
  return <div className="auth-shell"><div className="auth-art"><AetherFlowHero className="auth-aether-hero" trustBadge="Clear work starts here" headline={{ line1: 'Make the', line2: 'messy meaningful.' }} subtitle="Turn the first conversation into a shared understanding your whole team can trust." /><div className="auth-brand auth-brand-overlay"><div className="brand-mark"><Sparkles size={16} /></div><span>briefready</span></div><div className="auth-mini-card"><CheckCircle2 size={16} /><span>scope is clear</span></div></div><div className="auth-form-wrap"><div className="auth-form-header"><span className="section-kicker">{mode === 'login' ? 'Welcome back' : 'Create your workspace'}</span><h2>{mode === 'login' ? 'Sign in to BriefReady' : 'Start with a clear brief'}</h2><p>{mode === 'login' ? 'Your project decisions are waiting.' : 'A professional home for the work before the work.'}</p></div><form className="auth-form" onSubmit={submit}>{mode === 'register' && <Field label="Your name" placeholder="e.g. Alex Kim" value={name} onChange={setName} />}<Field label="Email address" placeholder="you@studio.co" value={email} onChange={setEmail} /><label className="field-label">Password<input type="password" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" required /></label>{mode === 'register' && <div className="role-choice"><span className="field-label">I’m joining as</span><div className="segmented"><button type="button" className={role === 'freelancer' ? 'selected' : ''} onClick={() => setRole('freelancer')}>Freelancer</button><button type="button" className={role === 'client' ? 'selected' : ''} onClick={() => setRole('client')}>Client</button></div></div>}{error && <div className="auth-error"><CircleHelp size={15} /> {error}</div>}<button className="primary-button auth-submit" disabled={busy}>{busy ? 'Connecting…' : mode === 'login' ? 'Sign in' : 'Create account'} <ArrowUpRight size={16} /></button></form><div className="auth-divider"><span>or</span></div><button className="outline-button auth-demo" onClick={onDemo}><WandSparkles size={16} /> Explore demo workspace</button><p className="auth-switch">{mode === 'login' ? 'New to BriefReady?' : 'Already have an account?'} <button onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError('') }}>{mode === 'login' ? 'Create an account' : 'Sign in'}</button></p><small className="auth-note">Demo mode keeps your work in this browser. Live accounts save through the local API.</small></div></div>
}

function Sidebar({ view, setView, open, onLogout }: { view: View; setView: (view: View) => void; open: boolean; onLogout: () => void }) {
  return <aside className={`sidebar ${open ? 'sidebar-open' : ''}`}>
    <div className="brand"><div className="brand-mark"><Sparkles size={16} strokeWidth={2.5} /></div><span>briefready</span></div>
    <div className="workspace-switcher"><div className="avatar avatar-coral">{workspaceProfile.initials}</div><div><strong>{workspaceProfile.name}</strong><small>{workspaceProfile.role}</small></div><ChevronDown size={15} /></div>
    <div className="sidebar-label">Workspace</div>
    <nav className="nav-list">
      {navItems.map((item) => { const Icon = iconMap[item.icon]; return <button className={`nav-item ${view === item.label ? 'active' : ''}`} key={item.label} onClick={() => setView(item.label as View)}><Icon size={18} /><span>{item.label}</span>{item.label === 'Clarifications' && <span className="nav-count">3</span>}</button> })}
    </nav>
    <div className="sidebar-label sidebar-label-space">Create</div>
    <button className={`nav-item ${view === 'New brief' ? 'active' : ''}`} onClick={() => setView('New brief')}><FilePlus2 size={18} /><span>New brief</span><span className="shortcut">N</span></button>
    <button className={`nav-item ${view === 'Client studio' ? 'active' : ''}`} onClick={() => setView('Client studio')}><WandSparkles size={18} /><span>Client studio</span></button>
    <div className="sidebar-bottom">
      <div className="sidebar-tip"><div className="tip-icon"><Zap size={16} /></div><div><strong>Make it clear</strong><p>Good briefs make good work feel easy.</p></div></div>
      <button className="nav-item"><Settings2 size={18} /><span>Settings</span></button>
      <div className="sidebar-footer"><div className="avatar avatar-navy">{workspaceProfile.initials}</div><div><strong>{workspaceProfile.name}</strong><small>{workspaceProfile.email}</small></div><button className="logout-button" onClick={onLogout} title="Sign out"><LogOut size={16} /></button></div>
    </div>
  </aside>
}

function Topbar({ onMenu, onCreate }: { onMenu: () => void; onCreate: () => void }) {
  return <header className="topbar"><button className="mobile-menu" onClick={onMenu}><Menu size={20} /></button><div className="crumb"><span>Workspace</span><ChevronRight size={14} /><strong>Freelancer home</strong></div><div className="topbar-actions"><div className="top-search"><Search size={16} /><span>Search anything</span><kbd>⌘ K</kbd></div><button className="icon-button"><Bell size={18} /><i /></button><button className="primary-button top-create" onClick={onCreate}><Plus size={17} /> New brief</button></div></header>
}

function Overview({ projects, onOpen, onCreate, onStudio }: { projects: Project[]; onOpen: (project: Project) => void; onCreate: () => void; onStudio: () => void }) {
  const awaiting = projects.filter((project) => project.status === 'Awaiting clarification').length
  const approved = projects.filter((project) => project.status === 'Approved').length
  const draft = projects.filter((project) => project.status === 'Draft').length
  const priorityProject = projects.find((project) => project.status === 'Awaiting clarification') ?? projects[0]
  const currentDate = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(new Date())
  return <div className="content-column">
    <section className="welcome-row">
      <div><div className="eyebrow"><span className="eyebrow-dot" /> {currentDate}</div><h1>Good morning, {workspaceProfile.name.split(' ')[0]} <span className="wave">✦</span></h1><p className="lede">Let’s turn a little uncertainty into a lot of momentum.</p></div>
      <button className="quiet-button"><BookOpen size={16} /> Read the guide</button>
    </section>
    <section className="hero-card">
      <div className="hero-copy"><div className="pill pill-light"><Sparkles size={14} /> Your workspace at a glance</div><h2>Clarity is a<br /><em>competitive edge.</em></h2><p>Bring every decision into the open before the work begins. Your best projects start here.</p><button className="dark-button" onClick={onCreate}>Create a new brief <ArrowUpRight size={16} /></button></div>
      <div className="hero-art"><div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="art-note art-note-top"><span className="mini-check"><Check size={12} /></span> scope is clear</div><div className="art-note art-note-mid"><span className="mini-icon"><Sparkles size={12} /></span> less back & forth</div><div className="paper-stack"><div className="paper paper-back" /><div className="paper paper-front"><div className="paper-line paper-line-title" /><div className="paper-line" /><div className="paper-line short" /><div className="paper-check"><Check size={11} /></div><div className="paper-line" /><div className="paper-line shorter" /></div></div><div className="art-stamp">BR<br /><span>clear</span></div></div>
    </section>
    <section className="metric-grid"><Metric label="Total projects" value={projects.length} delta="All your active work" icon={FolderKanban} tone="coral" /><Metric label="Awaiting clarity" value={awaiting} delta="Questions need answers" icon={MessageCircleQuestion} tone="amber" /><Metric label="In progress" value={draft + 1} delta="Moving forward" icon={Gauge} tone="blue" /><Metric label="Approved briefs" value={approved} delta="Ready to build" icon={CircleCheck} tone="green" /></section>
    <section className="dashboard-grid"><div className="panel recent-panel"><div className="panel-heading"><div><div className="section-kicker">Your work</div><h3>Recent projects</h3></div><button className="text-button" onClick={() => onOpen(projects[0])}>View all <ArrowUpRight size={15} /></button></div><div className="project-list">{projects.slice(0, 3).map((project) => <ProjectRow key={project.id} project={project} onClick={() => onOpen(project)} />)}</div></div><div className="panel next-panel"><div className="section-kicker">Next best action</div><h3>Keep the momentum going</h3><div className="next-illustration"><div className="spark spark-a">✦</div><div className="next-card"><div className="next-card-bar" /><div className="next-card-lines"><span /><span /><span /></div><CheckCircle2 size={24} /></div></div><p>Answering {priorityProject?.questions.length ?? 0} questions on {priorityProject?.title ?? 'your next project'} could get it ready for approval.</p><button className="outline-button" onClick={() => onOpen(priorityProject)}>Review clarifications <ArrowUpRight size={15} /></button></div></section>
    <section className="quick-start"><div><div className="section-kicker">Start somewhere new</div><h3>What are you working on?</h3></div><div className="quick-actions"><button onClick={onCreate}><span className="quick-icon quick-icon-coral"><FilePlus2 size={19} /></span><span><strong>Client request</strong><small>Turn a vague idea into a brief</small></span><ArrowUpRight size={16} /></button><button onClick={onStudio}><span className="quick-icon quick-icon-blue"><PanelLeft size={19} /></span><span><strong>From scratch</strong><small>Build it together in Client Studio</small></span><ArrowUpRight size={16} /></button></div></section>
  </div>
}

function Metric({ label, value, delta, icon: Icon, tone }: { label: string; value: number; delta: string; icon: LucideIcon; tone: string }) { return <motion.div className="metric-card" whileHover={{ y: -3 }}><div className={`metric-icon metric-${tone}`}><Icon size={18} /></div><div className="metric-value">{value}</div><div className="metric-label">{label}</div><div className="metric-delta">{delta}</div></motion.div> }

function ProjectRow({ project, onClick }: { project: Project; onClick: () => void }) { return <button className="project-row" onClick={onClick}><span className="project-swatch" style={{ background: project.color }}><FileCheck2 size={18} /></span><span className="project-main"><strong>{project.title}</strong><small>{project.client} <i /> {project.type}</small></span><StatusBadge status={project.status} /><span className="row-date">{project.updatedAt}</span><ArrowUpRight className="row-arrow" size={17} /></button> }

function StatusBadge({ status }: { status: Project['status'] }) { const cls = status.toLowerCase().replace(/ /g, '-'); return <span className={`status-badge status-${cls}`}><span />{status}</span> }

function ProjectsView({ projects, onOpen, onCreate }: { projects: Project[]; onOpen: (project: Project) => void; onCreate: () => void }) {
  const [search, setSearch] = useState('')
  const filtered = projects.filter((project) => `${project.title} ${project.client} ${project.type}`.toLowerCase().includes(search.toLowerCase()))
  return <div className="content-column"><section className="page-heading"><div><div className="section-kicker">Workspace / Projects</div><h1>All projects</h1><p className="lede">A living record of the work, from first thought to final approval.</p></div><button className="primary-button" onClick={onCreate}><Plus size={17} /> New brief</button></section><div className="toolbar"><div className="search-field"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search projects" /></div><button className="filter-button">All statuses <ChevronDown size={15} /></button><button className="filter-button">Recently updated <ChevronDown size={15} /></button></div><section className="panel projects-table"><div className="table-header"><span>Project</span><span>Status</span><span>Last updated</span><span /></div>{filtered.map((project) => <ProjectRow key={project.id} project={project} onClick={() => onOpen(project)} />)}{filtered.length === 0 && <EmptyState text="No projects match that search." />}</section></div>
}

function QueueView({ kind, projects, onOpen }: { kind: 'clarification' | 'approval'; projects: Project[]; onOpen: (project: Project) => void }) {
  const filtered = projects.filter((project) => kind === 'clarification' ? project.status === 'Awaiting clarification' : project.status === 'Ready for review')
  const isClarification = kind === 'clarification'
  return <div className="content-column"><section className="page-heading"><div><div className="section-kicker">Workspace / {isClarification ? 'Clarifications' : 'Approvals'}</div><h1>{isClarification ? 'Questions to resolve' : 'Ready for approval'}</h1><p className="lede">{isClarification ? 'Keep decisions moving with the questions that matter most.' : 'Review the briefs that are ready for a client decision.'}</p></div></section><div className="queue-list">{filtered.map((project) => <motion.button whileHover={{ y: -3 }} className="queue-card" key={project.id} onClick={() => onOpen(project)}><span className="queue-number">{String(project.questions.length).padStart(2, '0')}</span><span className="queue-copy"><StatusBadge status={project.status} /><h3>{project.title}</h3><p>{isClarification ? `${project.questions.length} questions are waiting for an answer from ${project.client}.` : `${project.title} has been shaped into a review-ready specification.`}</p><small>Updated {project.updatedAt}</small></span><ArrowUpRight size={20} /></motion.button>)}{filtered.length === 0 && <EmptyState text={isClarification ? 'You are all caught up.' : 'No briefs are waiting for approval.'} />}</div></div>
}

function NewBrief({ onCancel, onAnalyze }: { onCancel: () => void; onAnalyze: (request: string, title: string, client: string) => void | Promise<void> }) {
  const [title, setTitle] = useState('')
  const [client, setClient] = useState('')
  const [request, setRequest] = useState('')
  const [context, setContext] = useState('')
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  return <div className="content-column narrow-column"><button className="back-link" onClick={onCancel}><ArrowLeft size={16} /> Back to overview</button><section className="page-heading compact-heading"><div><div className="section-kicker"><span className="sparkle-label"><Sparkles size={12} /> Assisted brief</span></div><h1>Start with the messy part.</h1><p className="lede">Paste the request as it arrived. BriefReady will show what is clear, what is fuzzy, and what still needs a decision.</p></div></section><div className="analysis-layout"><section className="panel form-panel"><div className="form-intro"><div className="number-badge">01</div><div><h3>Original request</h3><p>Keep the client's words intact. We'll use them as the source of truth.</p></div></div><div className="form-grid"><Field label="Project title" placeholder="e.g. Northline Studio website" value={title} onChange={setTitle} /><Field label="Client name" placeholder="e.g. Maya Chen" value={client} onChange={setClient} /></div><label className="field-label">Client request <span>Required</span></label><textarea className="large-textarea" value={request} onChange={(event) => setRequest(event.target.value)} placeholder="Paste the request exactly as you received it..." /><div className="example-row"><button onClick={() => setRequest(starterRequest)}><Sparkles size={14} /> Try an example</button><span>{request.length} characters</span></div><label className="field-label field-label-optional">Context <span>Optional</span></label><textarea className="small-textarea" value={context} onChange={(event) => setContext(event.target.value)} placeholder="Anything else that may help: where it came from, what you already know, or constraints..." /><div className="form-footer"><span><CircleHelp size={15} /> Your original request is always preserved.</span><button className="primary-button analyze-button" disabled={!request.trim() || isAnalyzing} onClick={async () => { setIsAnalyzing(true); try { await onAnalyze(request, title, client) } finally { setIsAnalyzing(false) } }}>{isAnalyzing ? <><UiverseLoader compact /> Analyzing…</> : <><Sparkles size={17} /> Analyze request <ArrowUpRight size={16} /></>}</button></div></section><aside className="analysis-aside"><div className="aside-orb"><div className="orb-inner"><Sparkles size={23} /></div></div><h3>What you'll get</h3><ul><li><span><Check size={13} /></span> Confirmed requirements</li><li><span><Check size={13} /></span> Ambiguities to clarify</li><li><span><Check size={13} /></span> Missing decisions</li><li><span><Check size={13} /></span> A first deliverables list</li></ul><div className="demo-note"><WandSparkles size={15} /><span>Demo mode is active. No API key needed.</span></div></aside></div></div>
}

function Field({ label, placeholder, value, onChange }: { label: string; placeholder: string; value: string; onChange: (value: string) => void }) { return <label className="field-label">{label}<input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} /></label> }

function ProjectDetail({ project, onBack, onUpdate, onDuplicate, onToast }: { project: Project; onBack: () => void; onUpdate: (project: Project) => void; onDuplicate: () => void; onToast: (message: string) => void }) {
  const [tab, setTab] = useState<'Brief' | 'Original request' | 'History'>('Brief')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [deliverables, setDeliverables] = useState<boolean[]>(project.deliverables.map(() => false))
  const confirmed = project.requirements.filter((requirement) => requirement.classification === 'Confirmed').length
  const updateRequirement = (id: string, changes: Partial<Requirement>) => onUpdate({ ...project, updatedAt: 'Just now', requirements: project.requirements.map((requirement) => requirement.id === id ? { ...requirement, ...changes } : requirement) })
  const approve = () => { onUpdate({ ...project, status: 'Approved', completion: 100, updatedAt: 'Just now' }); onToast('Approval recorded') }
  const copyBrief = async () => { const text = `${project.title}\n\nOriginal request\n${project.originalRequest}\n\nRequirements\n${project.requirements.map((item) => `- [${item.classification}] ${item.text}`).join('\n')}`; await navigator.clipboard?.writeText(text); onToast('Brief copied to clipboard') }
  return <div className="content-column"><button className="back-link" onClick={onBack}><ArrowLeft size={16} /> All projects</button><section className="detail-heading"><div className="detail-title"><span className="detail-swatch" style={{ background: project.color }}><FileCheck2 size={24} /></span><div><div className="section-kicker">{project.type} <span className="slash">/</span> {project.client}</div><h1>{project.title}</h1><div className="detail-meta"><StatusBadge status={project.status} /><span>Last edited {project.updatedAt}</span><span className="save-state"><Check size={13} /> Saved locally</span></div></div></div><div className="detail-actions"><button className="icon-button bordered" onClick={onDuplicate} title="Duplicate"><Copy size={17} /></button><button className="outline-button" onClick={copyBrief}><Copy size={15} /> Copy brief</button>{project.status !== 'Approved' && <button className="primary-button" onClick={approve}><Check size={16} /> Mark approved</button>}</div></section><div className="detail-tabs">{(['Brief', 'Original request', 'History'] as const).map((item) => <button className={tab === item ? 'active' : ''} key={item} onClick={() => setTab(item)}>{item}{item === 'History' && <span className="tab-count">2</span>}</button>)}<span className="tab-spacer" /><button className="text-button"><MoreHorizontal size={17} /> More</button></div>{tab === 'Original request' && <section className="panel original-panel"><div className="panel-heading"><div><div className="section-kicker">Source of truth</div><h3>Original client request</h3></div><span className="pill pill-muted">Preserved verbatim</span></div><blockquote>“{project.originalRequest}”</blockquote><p className="original-note"><CircleHelp size={15} /> This stays separate from any generated or edited content.</p></section>}{tab === 'History' && <HistoryPanel project={project} />}{tab === 'Brief' && <div className="detail-grid"><main><section className="panel requirements-panel"><div className="panel-heading"><div><div className="section-kicker">Analysis / {confirmed} confirmed</div><h3>Requirements</h3></div><button className="outline-button small-button" onClick={() => onToast('New requirement row ready')}><Plus size={15} /> Add</button></div><div className="classification-legend"><span><i className="legend-confirmed" /> Confirmed</span><span><i className="legend-ambiguous" /> Needs clarity</span><span><i className="legend-missing" /> Missing</span><span><i className="legend-suggested" /> Suggested</span></div><div className="requirement-list">{project.requirements.map((requirement) => <RequirementRow key={requirement.id} item={requirement} editing={editingId === requirement.id} onEdit={() => setEditingId(requirement.id)} onSave={(text) => { updateRequirement(requirement.id, { text }); setEditingId(null) }} onDelete={() => onUpdate({ ...project, requirements: project.requirements.filter((item) => item.id !== requirement.id) })} onClassify={(classification) => updateRequirement(requirement.id, { classification })} />)}</div></section><section className="panel original-mini"><div className="section-kicker">Original request</div><p>“{project.originalRequest}”</p><button className="text-button" onClick={() => setTab('Original request')}>View full request <ArrowUpRight size={14} /></button></section></main><aside><section className="panel clarity-panel"><div className="panel-heading"><div><div className="section-kicker">Needs your attention</div><h3>Clarification questions</h3></div><span className="question-count">{project.questions.length}</span></div><div className="question-list">{project.questions.map((question, index) => <div className="question-item" key={question}><span>{String(index + 1).padStart(2, '0')}</span><p>{question}</p><button onClick={() => onToast('Question marked for client review')}><Send size={14} /></button></div>)}</div><button className="outline-button full-button" onClick={() => onToast('Client review link copied')}>Share for review <Send size={15} /></button></section><section className="panel checklist-panel"><div className="panel-heading"><div><div className="section-kicker">Next up</div><h3>Deliverables</h3></div><ClipboardCheck size={19} /></div><div className="checklist">{project.deliverables.map((item, index) => <button key={item} className={deliverables[index] ? 'checked' : ''} onClick={() => setDeliverables((current) => current.map((done, doneIndex) => doneIndex === index ? !done : done))}><span>{deliverables[index] && <Check size={12} />}</span><em>{item}</em></button>)}</div></section></aside></div>}</div>
}

function RequirementRow({ item, editing, onEdit, onSave, onDelete, onClassify }: { item: Requirement; editing: boolean; onEdit: () => void; onSave: (text: string) => void; onDelete: () => void; onClassify: (classification: RequirementClass) => void }) {
  const [draft, setDraft] = useState(item.text)
  const className = item.classification.toLowerCase()
  return <motion.div layout className={`requirement-row requirement-${className}`}><div className="requirement-bar" /><div className="requirement-content">{editing ? <div className="edit-requirement"><input value={draft} onChange={(event) => setDraft(event.target.value)} autoFocus /><button className="mini-save" onClick={() => onSave(draft)}><Check size={14} /></button></div> : <div className="requirement-title"><strong>{item.text}</strong><button className="edit-button" onClick={onEdit}><Pencil size={13} /></button></div>}{item.sourceQuote && <div className="source-quote"><Tag size={12} /> “{item.sourceQuote}”</div>}<p>{item.detail}</p></div><div className="requirement-actions"><span className={`requirement-tag tag-${className}`}>{item.classification}</span><button className="dots-button"><ChevronDown size={14} /></button><div className="requirement-menu"><button onClick={() => onClassify('Confirmed')}>Confirmed</button><button onClick={() => onClassify('Ambiguous')}>Ambiguous</button><button onClick={() => onClassify('Missing')}>Missing</button><button onClick={() => onClassify('Suggested')}>Suggested</button></div><button className="delete-button" onClick={onDelete}><Trash2 size={14} /></button></div></motion.div>
}

function HistoryPanel({ project }: { project: Project }) { return <section className="panel history-panel"><div className="panel-heading"><div><div className="section-kicker">A record of change</div><h3>Version history</h3></div><span className="pill pill-muted">2 versions</span></div><div className="history-item current"><span className="history-dot" /><div><strong>Version 2 · Current draft</strong><p>Requirements organized and clarification questions refined.</p><small>Today, 10:42 AM · Alex Kim</small></div><span className="pill pill-coral">Current</span></div><div className="history-item"><span className="history-dot" /><div><strong>Version 1 · Generated analysis</strong><p>Initial structured analysis from the original request.</p><small>Today, 10:39 AM · BriefReady demo mode</small></div><button className="text-button">Restore</button></div></section> }

function ClientStudio({ value, onChange, onDone }: { value: StudioDraft; onChange: (value: StudioDraft) => void; onDone: (project: Project) => void | Promise<void> }) {
  const [step, setStep] = useState(0)
  const [isGenerating, setIsGenerating] = useState(false)
  const steps = ['Project type', 'Overview', 'Structure', 'Direction', 'Features', 'Technology', 'Details', 'Review']
  const set = <K extends keyof StudioDraft>(key: K, next: StudioDraft[K]) => onChange({ ...value, [key]: next })
  const canNext = step === 0 ? Boolean(value.projectType) : step === 1 ? Boolean(value.projectName && value.purpose) : true
  const generate = async () => {
    const project: Project = { id: makeId('studio'), title: value.projectName || 'Studio project', client: value.organization || 'New client', type: value.projectType || 'Custom project', status: 'Draft', updatedAt: 'Just now', completion: 18, color: '#cbd9e8', originalRequest: value.description || value.purpose || 'Created in Client Studio.', requirements: [{ id: makeId('req'), text: value.purpose || 'Project purpose to be confirmed', classification: value.purpose ? 'Confirmed' : 'Missing', detail: value.purpose ? 'Provided by the client in Client Studio.' : 'No purpose has been provided yet.', approved: Boolean(value.purpose) }, ...value.pages.map((page) => ({ id: makeId('req'), text: `${page} page or view`, classification: 'Confirmed' as const, detail: 'Selected by the client in Client Studio.', approved: true })), ...value.features.map((feature) => ({ id: makeId('req'), text: `${feature} functionality`, classification: 'Suggested' as const, detail: 'Selected as a preference; implementation details remain for freelancer review.', approved: false })), { id: makeId('req'), text: `Content provided by ${value.contentOwner || 'an undecided owner'}`, classification: value.contentOwner ? 'Confirmed' : 'Missing', detail: value.contentOwner ? 'Content responsibility was selected in Client Studio.' : 'Content responsibility still needs a decision.', approved: Boolean(value.contentOwner) }, { id: makeId('req'), text: `Expected deadline: ${value.deadline || 'Not decided'}`, classification: value.deadline ? 'Confirmed' : 'Missing', detail: value.deadline ? 'Timeline preference provided by the client.' : 'No target deadline was provided.', approved: Boolean(value.deadline) }, { id: makeId('req'), text: `Budget range: ${value.budget || 'Not decided'}`, classification: value.budget ? 'Confirmed' : 'Missing', detail: value.budget ? 'Budget preference provided by the client.' : 'No budget range was provided.', approved: Boolean(value.budget) }], questions: ['What should be considered a successful first release?', 'Are there existing brand assets or content sources to use?'], deliverables: ['Structured project specification', 'Design direction', 'Feature and page checklist'] }
    setIsGenerating(true)
    try { await onDone(project) } finally { setIsGenerating(false) }
  }
  return <div className="content-column studio-column"><section className="page-heading"><div><div className="section-kicker"><span className="sparkle-label"><WandSparkles size={12} /> Client Studio</span></div><h1>Shape the work, your way.</h1><p className="lede">A guided space for getting your ideas out of your head and into a brief.</p></div><span className="autosave"><Check size={14} /> Autosaved</span></section><div className="studio-progress"><div className="progress-line"><span style={{ width: `${(step / (steps.length - 1)) * 100}%` }} /></div>{steps.map((item, index) => <button className={index <= step ? 'active' : ''} key={item} onClick={() => index < step && setStep(index)}><span>{index < step ? <Check size={13} /> : index + 1}</span><small>{item}</small></button>)}</div><AnimatePresence mode="wait"><motion.section key={step} className="panel studio-panel" initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -14 }} transition={{ duration: .25 }}>{step === 0 && <StudioType value={value.projectType} onChange={(next) => set('projectType', next)} />}{step === 1 && <StudioOverview value={value} set={set} />}{step === 2 && <StudioOptions title="What should be part of the experience?" description="Select the pages or views that feel important. You can add detail later." options={studioPages} selected={value.pages} onChange={(next) => set('pages', next)} />}{step === 3 && <StudioDirection value={value} set={set} />}{step === 4 && <StudioOptions title="What should it help people do?" description="Select capabilities, not technical solutions. We’ll keep implementation open for review." options={studioFeatures} selected={value.features} onChange={(next) => set('features', next)} />}{step === 5 && <StudioTech value={value} set={set} />}{step === 6 && <StudioDetails value={value} set={set} />}{step === 7 && <StudioReview value={value} steps={steps} onEdit={setStep} />}</motion.section></AnimatePresence><div className="studio-footer"><button className="quiet-button" onClick={() => step === 0 ? undefined : setStep(step - 1)} disabled={step === 0}><ChevronLeft size={16} /> Previous</button><span>Step {step + 1} of {steps.length}</span>{step < steps.length - 1 ? <button className="primary-button" disabled={!canNext} onClick={() => setStep(step + 1)}>Continue <ChevronRight size={16} /></button> : <button className="primary-button" disabled={isGenerating} onClick={generate}>{isGenerating ? <><UiverseLoader compact /> Generating…</> : <><Sparkles size={16} /> Generate brief</>}</button>}</div></div>
}

function StudioType({ value, onChange }: { value: string; onChange: (value: string) => void }) { return <div className="studio-step"><div className="studio-step-heading"><div className="step-number">01</div><div><h2>What are you making?</h2><p>Choose a starting point. Your answers will shape the questions that follow.</p></div></div><div className="type-grid">{studioTypes.map((type, index) => <button className={value === type ? 'selected' : ''} key={type} onClick={() => onChange(type)}><span className={`type-shape shape-${index % 4}`} /> <strong>{type}</strong>{value === type && <CheckCircle2 size={17} />}</button>)}</div></div> }
function StudioOverview({ value, set }: { value: StudioDraft; set: <K extends keyof StudioDraft>(key: K, value: StudioDraft[K]) => void }) { return <div className="studio-step"><div className="studio-step-heading"><div className="step-number">02</div><div><h2>Start with the why.</h2><p>A little context gives every later choice more meaning.</p></div></div><div className="studio-fields"><Field label="Project name" placeholder="e.g. Northline Studio" value={value.projectName} onChange={(next) => set('projectName', next)} /><Field label="Business or organization" placeholder="e.g. Northline Goods" value={value.organization} onChange={(next) => set('organization', next)} /><Field label="Main purpose" placeholder="What should this help people do?" value={value.purpose} onChange={(next) => set('purpose', next)} /><Field label="Target audience" placeholder="Who is this for?" value={value.audience} onChange={(next) => set('audience', next)} /><label className="field-label full-span">Project description<textarea className="small-textarea" value={value.description} onChange={(event) => set('description', event.target.value)} placeholder="Describe the idea in your own words..." /></label></div></div> }
function StudioOptions({ title, description, options, selected, onChange }: { title: string; description: string; options: string[]; selected: string[]; onChange: (next: string[]) => void }) { const toggle = (option: string) => onChange(selected.includes(option) ? selected.filter((item) => item !== option) : [...selected, option]); return <div className="studio-step"><div className="studio-step-heading"><div className="step-number">03</div><div><h2>{title}</h2><p>{description}</p></div></div><div className="option-grid">{options.map((option) => <button key={option} className={selected.includes(option) ? 'selected' : ''} onClick={() => toggle(option)}><span className="option-check">{selected.includes(option) && <Check size={13} />}</span><strong>{option}</strong></button>)}</div><button className="undecided-button" onClick={() => onChange([])}><CircleHelp size={15} /> I’m not sure yet</button></div> }
function StudioDirection({ value, set }: { value: StudioDraft; set: <K extends keyof StudioDraft>(key: K, value: StudioDraft[K]) => void }) { const themes = ['Minimal', 'Modern', 'Editorial', 'Playful', 'Elegant', 'Futuristic']; return <div className="studio-step"><div className="studio-step-heading"><div className="step-number">04</div><div><h2>How should it feel?</h2><p>Choose a direction. This is a preference, not a locked design decision.</p></div></div><div className="theme-grid">{themes.map((theme) => <button className={value.theme === theme ? 'selected' : ''} key={theme} onClick={() => set('theme', theme)}><span className={`theme-preview theme-${theme.toLowerCase()}`}><i /><b /><em /></span><strong>{theme}</strong></button>)}</div><div className="mode-row"><div><label className="field-label">Color mode</label><div className="segmented">{['Light', 'Dark', 'System'].map((mode) => <button className={value.mode === mode ? 'selected' : ''} key={mode} onClick={() => set('mode', mode)}>{mode}</button>)}</div></div><div><label className="field-label">Primary color</label><div className="color-row"><button className="color-choice coral" onClick={() => set('primaryColor', '#d85d38')} /><button className="color-choice navy" onClick={() => set('primaryColor', '#24425b')} /><button className="color-choice green" onClick={() => set('primaryColor', '#718b69')} /><span>{value.primaryColor}</span></div></div></div></div> }
function StudioTech({ value, set }: { value: StudioDraft; set: <K extends keyof StudioDraft>(key: K, value: StudioDraft[K]) => void }) { return <div className="studio-step"><div className="studio-step-heading"><div className="step-number">06</div><div><h2>Any technology preferences?</h2><p>These are preferences for your freelancer to review, never guarantees.</p></div></div><div className="tech-fields"><SelectField label="Frontend" value={value.frontend} options={['No preference', 'React', 'Vue', 'HTML, CSS & JavaScript']} onChange={(next) => set('frontend', next)} /><SelectField label="Backend" value={value.backend} options={['No preference', 'Node.js', 'Python', 'PHP']} onChange={(next) => set('backend', next)} /></div><button className="recommend-button"><Sparkles size={15} /> Let the freelancer recommend</button></div> }
function StudioDetails({ value, set }: { value: StudioDraft; set: <K extends keyof StudioDraft>(key: K, value: StudioDraft[K]) => void }) { return <div className="studio-step"><div className="studio-step-heading"><div className="step-number">07</div><div><h2>What else should we know?</h2><p>These details help shape scope, handoff, and expectations without locking technical decisions too early.</p></div></div><div className="studio-fields"><SelectField label="Who provides the content?" value={value.contentOwner || 'Not decided'} options={['Not decided', 'Client', 'Freelancer', 'Shared responsibility']} onChange={(next) => set('contentOwner', next === 'Not decided' ? '' : next)} /><Field label="Expected deadline" placeholder="e.g. March 15, 2027 or Not decided" value={value.deadline} onChange={(next) => set('deadline', next)} /><Field label="Budget range" placeholder="e.g. ₹50,000–₹80,000 or Not decided" value={value.budget} onChange={(next) => set('budget', next)} /><label className="field-label full-span">Additional requirements<textarea className="small-textarea" value={value.notes} onChange={(event) => set('notes', event.target.value)} placeholder="Anything specific you want the freelancer to know..." /></label></div></div> }
function SelectField({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (value: string) => void }) { return <label className="field-label">{label}<div className="select-wrap"><select value={value} onChange={(event) => onChange(event.target.value)}>{options.map((option) => <option key={option}>{option}</option>)}</select><ChevronDown size={15} /></div></label> }
function StudioReview({ value, steps, onEdit }: { value: StudioDraft; steps: string[]; onEdit: (index: number) => void }) { const rows = [['Project', value.projectName || 'Not decided'], ['Type', value.projectType || 'Not decided'], ['Purpose', value.purpose || 'Not decided'], ['Pages', value.pages.length ? value.pages.join(', ') : 'Not decided'], ['Direction', value.theme || 'Not decided'], ['Features', value.features.length ? value.features.join(', ') : 'Not decided'], ['Technology', `${value.frontend} / ${value.backend}`], ['Content', value.contentOwner || 'Not decided'], ['Deadline', value.deadline || 'Not decided'], ['Budget', value.budget || 'Not decided']]; return <div className="studio-step"><div className="studio-step-heading"><div className="step-number">08</div><div><h2>Review your direction.</h2><p>Here’s the shape of the project before we turn it into a brief.</p></div></div><div className="review-list">{rows.map(([label, text], index) => <div key={label}><span>{label}</span><strong>{text}</strong><button onClick={() => onEdit(Math.min(index, steps.length - 2))}><Pencil size={14} /></button></div>)}</div><div className="review-note"><Sparkles size={17} /><p><strong>Your brief will keep the distinction clear.</strong><br />Client selections, open decisions, and freelancer recommendations will live in separate lanes.</p></div></div> }
function EmptyState({ text }: { text: string }) { return <div className="empty-state"><CircleHelp size={22} /><p>{text}</p></div> }

export default App
