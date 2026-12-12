import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowLeft, ArrowUpRight, Bell, BookOpen, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight,
  CircleCheck, CircleHelp, ClipboardCheck, Clock3, Copy, FileCheck2, FilePlus2, FolderKanban, Gauge,
  HelpCircle, LayoutDashboard, LogOut, Menu, MessageCircleQuestion, MoreHorizontal, PanelLeft, Pencil, Plus,
  RotateCcw, Search, Send, Settings2, Sparkles, Tag, Trash2, WandSparkles, X, Zap,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { AppWindow, Building2, Images, Newspaper, Puzzle, ShoppingBag, Smartphone } from 'lucide-react'
import BrandMark from './components/BrandMark'
import { emptyStudioDraft, initialProjects, navItems, starterRequest, studioFeatures, studioPages, studioTypes, workspaceProfile } from './data'
import type { Project, Requirement, RequirementClass, StudioDraft } from './types'
import { analyzeProject, asApiUser, createProject as createProjectApi, EmailVerificationPending, listProjects, login, register, requestPasswordReset, updatePassword, updateProject as updateProjectApi } from './api'
import type { AnalysisData, ApiUser, AuthSession } from './api'
import { supabase } from './supabase'
import AetherFlowHero from './components/ui/aether-flow-hero'
import PendulumWipeHero from './components/ui/pendulum-wipe-hero'
import UiverseLoader from './components/ui/uiverse-loader'
import LiquidGlassSidebar from './components/ui/liquid-glass-sidebar'
import type { GlassNavGroup } from './components/ui/liquid-glass-sidebar'
import BriefBento from './components/ui/brief-bento'
import AppSearch from './components/AppSearch'
import ProjectsBoard from './components/ProjectsBoard'
import SettingsPage from './components/SettingsPage'

type View = 'Overview' | 'Projects' | 'Clarifications' | 'Approvals' | 'New brief' | 'Client studio' | 'Settings'
type Session = AuthSession

const iconMap: Record<string, LucideIcon> = { LayoutDashboard, FolderKanban, MessageCircleQuestion, CircleCheck }

const fadeUp = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.38, ease: [0.22, 1, 0.36, 1] },
}

const studioTypeIcons: Record<string, LucideIcon> = {
  'Business website': Building2, 'Portfolio': Images, 'E-commerce website': ShoppingBag, 'Web application': AppWindow,
  'Dashboard': LayoutDashboard, 'Blog': Newspaper, 'Mobile application': Smartphone, 'Custom project': Puzzle,
}

// Pictures for the Client Studio cards (files in public/images). A type without one shows its icon.
const studioTypeImages: Record<string, string> = {
  'Business website': 'type-business', 'Portfolio': 'type-portfolio', 'E-commerce website': 'type-ecommerce', 'Web application': 'type-webapp',
  'Dashboard': 'type-dashboard', 'Blog': 'type-blog', 'Mobile application': 'type-mobile', 'Custom project': 'type-custom',
}

function makeId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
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
  const [session, setSession] = useState<Session | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [passwordRecovery, setPasswordRecovery] = useState(false)
  const [view, setView] = useState<View>('Overview')
  const [projects, setProjects] = useState<Project[]>([])
  const [studio, setStudio] = useState<StudioDraft>(emptyStudioDraft)
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null)
  const [toast, setToast] = useState('')
  const [mobileNav, setMobileNav] = useState(false)

  useEffect(() => {
    if (!supabase) { setAuthReady(true); return }
    let active = true
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, authSession) => {
      if (!active) return
      if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true)
      setSession(authSession ? { token: authSession.access_token, user: asApiUser(authSession.user) } : null)
      setAuthReady(true)
    })
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return
      if (error) setToast(error.message)
      const authSession = data.session
      setSession(authSession ? { token: authSession.access_token, user: asApiUser(authSession.user) } : null)
      setAuthReady(true)
    })
    return () => { active = false; subscription.unsubscribe() }
  }, [])
  useEffect(() => {
    let active = true
    setSelectedProjectId(null)
    if (!session) { setProjects([]); return () => { active = false } }
    if (!session.token) { setProjects(initialProjects); return () => { active = false } }
    setProjects([])
    listProjects().then(({ projects: remoteProjects }) => { if (active) setProjects(remoteProjects) }).catch((error: Error) => { if (active) setToast(error.message) })
    return () => { active = false }
  }, [session?.user.id, session?.token])
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 2600)
    return () => window.clearTimeout(timer)
  }, [toast])
  useEffect(() => {
    document.documentElement.classList.toggle('dark', Boolean(session))
}, [session])
  if (passwordRecovery) return <PasswordRecoveryScreen onDone={() => setPasswordRecovery(false)} />
  if (!authReady) return <div className="pwh-auth-page"><UiverseLoader /></div>
  if (!session) return <PendulumAuthScreen onAuthenticated={setSession} onDemo={() => setSession({ token: '', user: { id: 'demo-user', name: workspaceProfile.name, email: workspaceProfile.email, role: 'freelancer' } })} />

  const selectedProject = projects.find((project) => project.id === selectedProjectId) ?? null
  const openProject = (project: Project) => { setSelectedProjectId(project.id); setView('Projects'); setMobileNav(false) }
  const updateProject = (updated: Project) => {
    setProjects((current) => current.map((project) => project.id === updated.id ? updated : project))
    if (session.token) updateProjectApi(updated).catch((error: Error) => setToast(error.message))
  }
  const createBrief = async (request: string, title: string, client: string) => {
    let stage = 'Analyzing the request'
    try {
      const project = session.token ? projectFromAnalysis(request, title, client, (await analyzeProject(session.token, request)).data) : analyzeRequest(request, title, client)
      stage = 'Saving the brief to your Supabase account'
      const savedProject = session.token ? (await createProjectApi(project, session.user.id)).project : project
      setProjects((current) => [savedProject, ...current.filter((item) => item.id !== savedProject.id)])
      setSelectedProjectId(savedProject.id)
      setView('Projects')
      setToast('Brief analyzed and saved to Projects')
    } catch (error) {
      setToast(`${stage}: ${error instanceof Error ? error.message : 'Unexpected error'}`)
    }
  }
  const duplicateProject = async (project: Project) => {
    const copy = { ...project, id: makeId('project'), title: `${project.title} copy`, status: 'Draft' as const, updatedAt: 'Just now' }
    const savedCopy = session.token ? (await createProjectApi(copy, session.user.id)).project : copy
    setProjects((current) => [savedCopy, ...current])
    setToast('Project duplicated')
  }
  const finishStudio = async (project: Project) => {
    try {
      const savedProject = session.token ? (await createProjectApi(project, session.user.id)).project : project
      setProjects((current) => [savedProject, ...current])
      setView('Projects')
      setSelectedProjectId(savedProject.id)
      setToast('Studio project created')
    } catch (error) { setToast(error instanceof Error ? error.message : 'Unable to save Studio project') }
  }

  return (
    <div className="app-shell">
      <Sidebar profile={session.user} view={view} setView={(next) => { setView(next); setSelectedProjectId(null); setMobileNav(false) }} open={mobileNav} onLogout={() => { void supabase?.auth.signOut(); setSession(null); setProjects([]) }} />
      <main className="main-shell">
        <Topbar workspaceTitle={session.user.role === 'client' ? 'Client home' : 'Freelancer home'} onMenu={() => setMobileNav((open) => !open)} onCreate={() => { setView('New brief'); setSelectedProjectId(null) }} search={<AppSearch projects={projects} onOpen={openProject} onView={(next) => { setView(next); setSelectedProjectId(null) }} />} />
        <AnimatePresence mode="wait">
          <motion.div key={`${view}-${selectedProjectId ?? 'none'}`} className="page-wrap" {...fadeUp}>
            {view === 'Overview' && <Overview firstName={session.user.name.trim().split(/\s+/)[0] || session.user.email.split('@')[0]} projects={projects} onOpen={openProject} onCreate={() => setView('New brief')} onStudio={() => setView('Client studio')} />}
            {view === 'Projects' && (selectedProject ? <ProjectDetail project={selectedProject} actorName={session.user.name} onBack={() => setSelectedProjectId(null)} onUpdate={updateProject} onDuplicate={() => duplicateProject(selectedProject)} onToast={setToast} /> : <ProjectsBoard projects={projects} onUpdate={updateProject}><ProjectsView projects={projects} onOpen={openProject} onCreate={() => setView('New brief')} /></ProjectsBoard>)}
            {view === 'Clarifications' && <QueueView kind="clarification" projects={projects} onOpen={openProject} />}
            {view === 'Approvals' && <QueueView kind="approval" projects={projects} onOpen={openProject} />}
            {view === 'New brief' && <NewBrief onCancel={() => setView('Overview')} onAnalyze={createBrief} />}
            {view === 'Client studio' && <ClientStudio value={studio} onChange={setStudio} onDone={finishStudio} />}
            {view === 'Settings' && <SettingsPage user={session.user} isDemo={!session.token} onToast={setToast} onSaved={(name) => setSession((current) => current && { ...current, user: { ...current.user, name } })} />}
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
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setError(''); setNotice(''); setBusy(true)
      try { onAuthenticated(mode === 'login' ? await login(email, password) : await register(name, email, password, role)) } catch (requestError) { if (requestError instanceof EmailVerificationPending) setNotice(requestError.message); else setError(requestError instanceof Error ? requestError.message : 'Unable to continue') } finally { setBusy(false) }
  }
  const sendReset = async () => {
    if (!email.trim()) { setError('Enter your email address first.'); return }
    setError(''); setNotice(''); setBusy(true)
    try { await requestPasswordReset(email); setNotice('If an account matches, a password reset email has been sent.') }
    catch (requestError) { setError(requestError instanceof Error ? requestError.message : 'Unable to send a reset email') }
    finally { setBusy(false) }
  }
  return <div className="pwh-auth-page"><PendulumWipeHero brand="briefready" questions={['CLIENT SAYS\n“MAKE IT GOOD.”', 'SCOPE KEEPS\nSHIFTING?', 'DETAILS STILL\nMISSING?']} answers={['BRIEF\nREADY.', 'DECISIONS\nCLEAR.', 'WORK\nALIGNED.']} tagline="BriefReady turns vague requests into clear, approval-ready project briefs." ctaLabel="Start a brief" onCta={() => { setShowForm(true); setError(''); setNotice('') }} /><LandingSections onCta={() => { setShowForm(true); setError(''); setNotice('') }} />{showForm && <motion.div className="pwh-auth-sheet" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}><motion.div className="pwh-auth-card" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}><button className="pwh-auth-close" onClick={() => setShowForm(false)} aria-label="Close sign in"><X size={18} /></button><div className="auth-form-header"><BrandMark size={72} /><span className="section-kicker">{mode === 'login' ? 'Welcome back' : 'Create your workspace'}</span><h2>{mode === 'login' ? 'Sign in to BriefReady' : 'Start with a clear brief'}</h2><p>{mode === 'login' ? 'Your project decisions are waiting.' : 'A professional home for the work before the work.'}</p></div><form className="auth-form" onSubmit={submit}>{mode === 'register' && <Field label="Your name" placeholder="e.g. Alex Kim" value={name} onChange={setName} />}<Field label="Email address" placeholder="you@studio.co" value={email} onChange={setEmail} /><label className="field-label">Password<input type="password" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" required /></label>{mode === 'login' && <button type="button" className="text-button" onClick={sendReset}>Forgot password?</button>}{mode === 'register' && <div className="role-choice"><span className="field-label">I’m joining as</span><div className="segmented"><button type="button" className={role === 'freelancer' ? 'selected' : ''} onClick={() => setRole('freelancer')}>Freelancer</button><button type="button" className={role === 'client' ? 'selected' : ''} onClick={() => setRole('client')}>Client</button></div></div>}{error && <div className="auth-error"><CircleHelp size={15} /> {error}</div>}{notice && <div className="auth-success"><CheckCircle2 size={15} /> {notice}</div>}<button className="primary-button auth-submit" disabled={busy}>{busy ? <><UiverseLoader compact /> Connecting…</> : mode === 'login' ? <>Sign in <ArrowUpRight size={16} /></> : <>Create account <ArrowUpRight size={16} /></>}</button></form><div className="auth-divider"><span>or</span></div><button className="outline-button auth-demo" onClick={onDemo}><WandSparkles size={16} /> Explore demo workspace</button><p className="auth-switch">{mode === 'login' ? 'New to BriefReady?' : 'Already have an account?'} <button onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); setNotice('') }}>{mode === 'login' ? 'Create an account' : 'Sign in'}</button></p><small className="auth-note">Demo data is separate from accounts. Signed-in work saves to your private Supabase account.</small></motion.div></motion.div>}</div>
}

function PasswordRecoveryScreen({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    if (password !== confirmPassword) { setError('The passwords do not match.'); return }
    setBusy(true)
    try { await updatePassword(password); onDone() }
    catch (requestError) { setError(requestError instanceof Error ? requestError.message : 'Unable to update password') }
    finally { setBusy(false) }
  }

  return <div className="pwh-auth-page"><div className="pwh-auth-card"><div className="auth-form-header"><span className="section-kicker">Account recovery</span><h2>Choose a new password</h2><p>Use at least eight characters for your BriefReady account.</p></div><form className="auth-form" onSubmit={submit}><label className="field-label">New password<input type="password" minLength={8} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label><label className="field-label">Confirm new password<input type="password" minLength={8} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required /></label>{error && <div className="auth-error"><CircleHelp size={15} /> {error}</div>}<button className="primary-button auth-submit" disabled={busy}>{busy ? 'Saving…' : 'Update password'}</button></form></div></div>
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
  return <div className="auth-shell"><div className="auth-art"><AetherFlowHero className="auth-aether-hero" trustBadge="Clear work starts here" headline={{ line1: 'Make the', line2: 'messy meaningful.' }} subtitle="Turn the first conversation into a shared understanding your whole team can trust." /><div className="auth-brand auth-brand-overlay"><div className="brand-mark"><Sparkles size={16} /></div><span>briefready</span></div><div className="auth-mini-card"><CheckCircle2 size={16} /><span>scope is clear</span></div></div><div className="auth-form-wrap"><div className="auth-form-header"><span className="section-kicker">{mode === 'login' ? 'Welcome back' : 'Create your workspace'}</span><h2>{mode === 'login' ? 'Sign in to BriefReady' : 'Start with a clear brief'}</h2><p>{mode === 'login' ? 'Your project decisions are waiting.' : 'A professional home for the work before the work.'}</p></div><form className="auth-form" onSubmit={submit}>{mode === 'register' && <Field label="Your name" placeholder="e.g. Alex Kim" value={name} onChange={setName} />}<Field label="Email address" placeholder="you@studio.co" value={email} onChange={setEmail} /><label className="field-label">Password<input type="password" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" required /></label>{mode === 'register' && <div className="role-choice"><span className="field-label">I’m joining as</span><div className="segmented"><button type="button" className={role === 'freelancer' ? 'selected' : ''} onClick={() => setRole('freelancer')}>Freelancer</button><button type="button" className={role === 'client' ? 'selected' : ''} onClick={() => setRole('client')}>Client</button></div></div>}{error && <div className="auth-error"><CircleHelp size={15} /> {error}</div>}<button className="primary-button auth-submit" disabled={busy}>{busy ? 'Connecting…' : mode === 'login' ? 'Sign in' : 'Create account'} <ArrowUpRight size={16} /></button></form><div className="auth-divider"><span>or</span></div><button className="outline-button auth-demo" onClick={onDemo}><WandSparkles size={16} /> Explore demo workspace</button><p className="auth-switch">{mode === 'login' ? 'New to BriefReady?' : 'Already have an account?'} <button onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError('') }}>{mode === 'login' ? 'Create an account' : 'Sign in'}</button></p><small className="auth-note">Demo data stays separate from accounts. Signed-in work saves to your private Supabase account.</small></div></div>
}

function Sidebar({ profile, view, setView, open, onLogout }: { profile: ApiUser; view: View; setView: (view: View) => void; open: boolean; onLogout: () => void }) {
  const viewNames = ['Overview', 'Projects', 'Clarifications', 'Approvals', 'New brief', 'Client studio', 'Settings']
  const groups: GlassNavGroup[] = [
    {
      label: 'Workspace',
      items: navItems.map((item) => {
        const Icon = iconMap[item.icon]
        return { id: item.label, label: item.label, href: '#', icon: <Icon />, badge: item.label === 'Clarifications' ? '3 open' : undefined }
      }),
    },
    {
      label: 'Create',
      items: [
        { id: 'New brief', label: 'New brief', href: '#', icon: <FilePlus2 /> },
        { id: 'Client studio', label: 'Client studio', href: '#', icon: <WandSparkles /> },
      ],
    },
    {
      label: 'Account',
      items: [
        { id: 'Settings', label: 'Settings', href: '#', icon: <Settings2 /> },
        { id: 'Sign out', label: 'Sign out', href: '#', icon: <LogOut /> },
      ],
    },
  ]
  return (
    <aside className={`glass-rail ${open ? 'sidebar-open' : ''}`}>
      <LiquidGlassSidebar
        groups={groups}
        activeId={view}
        brand="briefready"
        brandDetail={profile.role === 'client' ? 'Client workspace' : 'Freelancer workspace'}
        brandIcon={<BrandMark />}
        account={{ name: profile.name, detail: profile.email, initials: profile.name.split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() || '').join(''), href: '#', id: 'Settings' }}
        glass={{ blur: 16, opacity: 0.55, tint: '#171a22' }}
        theme="dark"
        accent="#ff8a5c"
        onNavigate={(item, event) => {
          event.preventDefault()
          if (item.id === 'Sign out') onLogout()
          else if (viewNames.includes(item.id)) setView(item.id as View)
        }}
      />
    </aside>
  )
}

function Topbar({ workspaceTitle, onMenu, onCreate, search }: { workspaceTitle: string; onMenu: () => void; onCreate: () => void; search: React.ReactNode }) {
  return <header className="topbar"><button className="mobile-menu" onClick={onMenu}><Menu size={20} /></button><div className="crumb"><span>Workspace</span><ChevronRight size={14} /><strong>{workspaceTitle}</strong></div><div className="topbar-actions">{search}<button className="icon-button"><Bell size={18} /><i /></button><button className="primary-button top-create" onClick={onCreate}><Plus size={17} /> New brief</button></div></header>
}

function Overview({ firstName, projects, onOpen, onCreate, onStudio }: { firstName: string; projects: Project[]; onOpen: (project: Project) => void; onCreate: () => void; onStudio: () => void }) {
  return (
    <div className="content-column bento-column">
      <BriefBento
        firstName={firstName}
        projects={projects}
        onOpen={onOpen}
        onCreate={onCreate}
        onStudio={onStudio}
      />
    </div>
  )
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

function ProjectDetail({ project, actorName, onBack, onUpdate, onDuplicate, onToast }: { project: Project; actorName: string; onBack: () => void; onUpdate: (project: Project) => void; onDuplicate: () => void; onToast: (message: string) => void }) {
  const [tab, setTab] = useState<'Brief' | 'Original request' | 'History'>('Brief')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [deliverables, setDeliverables] = useState<boolean[]>(project.deliverables.map(() => false))
  const confirmed = project.requirements.filter((requirement) => requirement.classification === 'Confirmed').length
  const updateRequirement = (id: string, changes: Partial<Requirement>) => onUpdate({ ...project, updatedAt: 'Just now', requirements: project.requirements.map((requirement) => requirement.id === id ? { ...requirement, ...changes } : requirement) })
  const approve = () => { onUpdate({ ...project, status: 'Approved', completion: 100, updatedAt: 'Just now' }); onToast('Approval recorded') }
  const copyBrief = async () => { const text = `${project.title}\n\nOriginal request\n${project.originalRequest}\n\nRequirements\n${project.requirements.map((item) => `- [${item.classification}] ${item.text}`).join('\n')}`; await navigator.clipboard?.writeText(text); onToast('Brief copied to clipboard') }
  return <div className="content-column"><button className="back-link" onClick={onBack}><ArrowLeft size={16} /> All projects</button><section className="detail-heading"><div className="detail-title"><span className="detail-swatch" style={{ background: project.color }}><FileCheck2 size={24} /></span><div><div className="section-kicker">{project.type} <span className="slash">/</span> {project.client}</div><h1>{project.title}</h1><div className="detail-meta"><StatusBadge status={project.status} /><span>Last edited {project.updatedAt}</span><span className="save-state"><Check size={13} /> Saved to your workspace</span></div></div></div><div className="detail-actions"><button className="icon-button bordered" onClick={onDuplicate} title="Duplicate"><Copy size={17} /></button><button className="outline-button" onClick={copyBrief}><Copy size={15} /> Copy brief</button>{project.status !== 'Approved' && <button className="primary-button" onClick={approve}><Check size={16} /> Mark approved</button>}</div></section><div className="detail-tabs">{(['Brief', 'Original request', 'History'] as const).map((item) => <button className={tab === item ? 'active' : ''} key={item} onClick={() => setTab(item)}>{item}{item === 'History' && <span className="tab-count">2</span>}</button>)}<span className="tab-spacer" /><button className="text-button"><MoreHorizontal size={17} /> More</button></div>{tab === 'Original request' && <section className="panel original-panel"><div className="panel-heading"><div><div className="section-kicker">Source of truth</div><h3>Original client request</h3></div><span className="pill pill-muted">Preserved verbatim</span></div><blockquote>“{project.originalRequest}”</blockquote><p className="original-note"><CircleHelp size={15} /> This stays separate from any generated or edited content.</p></section>}{tab === 'History' && <HistoryPanel project={project} actorName={actorName} />}{tab === 'Brief' && <div className="detail-grid"><main><section className="panel requirements-panel"><div className="panel-heading"><div><div className="section-kicker">Analysis / {confirmed} confirmed</div><h3>Requirements</h3></div><button className="outline-button small-button" onClick={() => onToast('New requirement row ready')}><Plus size={15} /> Add</button></div><div className="classification-legend"><span><i className="legend-confirmed" /> Confirmed</span><span><i className="legend-ambiguous" /> Needs clarity</span><span><i className="legend-missing" /> Missing</span><span><i className="legend-suggested" /> Suggested</span></div><div className="requirement-list">{project.requirements.map((requirement) => <RequirementRow key={requirement.id} item={requirement} editing={editingId === requirement.id} onEdit={() => setEditingId(requirement.id)} onSave={(text) => { updateRequirement(requirement.id, { text }); setEditingId(null) }} onDelete={() => onUpdate({ ...project, requirements: project.requirements.filter((item) => item.id !== requirement.id) })} onClassify={(classification) => updateRequirement(requirement.id, { classification })} />)}</div></section><section className="panel original-mini"><div className="section-kicker">Original request</div><p>“{project.originalRequest}”</p><button className="text-button" onClick={() => setTab('Original request')}>View full request <ArrowUpRight size={14} /></button></section></main><aside><section className="panel clarity-panel"><div className="panel-heading"><div><div className="section-kicker">Needs your attention</div><h3>Clarification questions</h3></div><span className="question-count">{project.questions.length}</span></div><div className="question-list">{project.questions.map((question, index) => <div className="question-item" key={question}><span>{String(index + 1).padStart(2, '0')}</span><p>{question}</p><button onClick={() => onToast('Question marked for client review')}><Send size={14} /></button></div>)}</div><ClientMessageBuilder project={project} senderName={actorName} onToast={onToast} /></section><section className="panel checklist-panel"><div className="panel-heading"><div><div className="section-kicker">Next up</div><h3>Deliverables</h3></div><ClipboardCheck size={19} /></div><div className="checklist">{project.deliverables.map((item, index) => <button key={item} className={deliverables[index] ? 'checked' : ''} onClick={() => setDeliverables((current) => current.map((done, doneIndex) => doneIndex === index ? !done : done))}><span>{deliverables[index] && <Check size={12} />}</span><em>{item}</em></button>)}</div></section></aside></div>}</div>
}

type MessageChannel = 'email' | 'whatsapp'

function buildClientMessage(project: Project, senderName: string, channel: MessageChannel) {
  const needsClarification = project.requirements.filter((item) => item.classification === 'Missing' || item.classification === 'Ambiguous' || (item.classification === 'Confirmed' && !item.approved))
  const suggestions = project.requirements.filter((item) => item.classification === 'Suggested')
  const bulletList = (items: Requirement[]) => items.map((item) => `• ${item.text}`).join('\n')
  const openDetails = needsClarification.length ? bulletList(needsClarification) : 'There are no specific open requirements at the moment.'
  const questions = project.questions.length ? project.questions.map((item) => `• ${item}`).join('\n') : ''
  const optionalIdeas = suggestions.length ? bulletList(suggestions) : ''

  if (channel === 'whatsapp') {
    return [
      `Hi ${project.client}! I’m preparing the brief for *${project.title}*. Could you confirm these details?`,
      openDetails,
      questions ? `A few quick questions:\n${questions}` : '',
      optionalIdeas ? `Optional ideas to approve or skip:\n${optionalIdeas}` : '',
      'Reply with any changes or let me know if the scope looks right. I’ll update the brief before we move ahead.',
      `Thanks!\n${senderName}`,
    ].filter(Boolean).join('\n\n')
  }

  return [
    `Subject: Please confirm a few details for ${project.title}`,
    '',
    `Hi ${project.client},`,
    '',
    `I’m preparing the project brief for ${project.title}. Could you review and confirm these details so I can make sure the scope matches what you need?`,
    '',
    `Details to clarify:\n${openDetails}`,
    questions ? `Questions:\n${questions}` : '',
    optionalIdeas ? `Optional ideas to approve or skip:\n${optionalIdeas}` : '',
    'Please reply with any corrections, or confirm that everything looks right. I’ll update the brief based on your response.',
    '',
    'Thanks,',
    senderName,
  ].filter(Boolean).join('\n')
}

function ClientMessageBuilder({ project, senderName, onToast }: { project: Project; senderName: string; onToast: (message: string) => void }) {
  const [channel, setChannel] = useState<MessageChannel>('email')
  const generatedMessage = buildClientMessage(project, senderName, channel)
  const [message, setMessage] = useState(generatedMessage)

  useEffect(() => setMessage(generatedMessage), [generatedMessage])

  const copyMessage = async () => {
    try {
      await navigator.clipboard.writeText(message)
      onToast('Client message copied')
    } catch {
      onToast('Select the message and copy it from the text box')
    }
  }

  return <div className="client-message-builder">
    <div className="message-builder-heading"><div><strong>Draft a message for the client</strong><span>Review or edit it before sending.</span></div><div className="message-channel-switch" aria-label="Message format"><button type="button" className={channel === 'email' ? 'active' : ''} aria-pressed={channel === 'email'} onClick={() => setChannel('email')}>Email</button><button type="button" className={channel === 'whatsapp' ? 'active' : ''} aria-pressed={channel === 'whatsapp'} onClick={() => setChannel('whatsapp')}>WhatsApp</button></div></div>
    <textarea className="client-message-textarea" aria-label={`${channel} message to client`} value={message} onChange={(event) => setMessage(event.target.value)} rows={channel === 'email' ? 14 : 12} />
    <div className="message-builder-footer"><span>Generated from missing, unclear, and unconfirmed items</span><button type="button" className="outline-button small-button" onClick={copyMessage}><Copy size={14} /> Copy message</button></div>
  </div>
}

function RequirementRow({ item, editing, onEdit, onSave, onDelete, onClassify }: { item: Requirement; editing: boolean; onEdit: () => void; onSave: (text: string) => void; onDelete: () => void; onClassify: (classification: RequirementClass) => void }) {
  const [draft, setDraft] = useState(item.text)
  const className = item.classification.toLowerCase()
  return <motion.div layout className={`requirement-row requirement-${className}`}><div className="requirement-bar" /><div className="requirement-content">{editing ? <div className="edit-requirement"><input value={draft} onChange={(event) => setDraft(event.target.value)} autoFocus /><button className="mini-save" onClick={() => onSave(draft)}><Check size={14} /></button></div> : <div className="requirement-title"><strong>{item.text}</strong><button className="edit-button" onClick={onEdit}><Pencil size={13} /></button></div>}{item.sourceQuote && <div className="source-quote"><Tag size={12} /> “{item.sourceQuote}”</div>}<p>{item.detail}</p></div><div className="requirement-actions"><span className={`requirement-tag tag-${className}`}>{item.classification}</span><button className="dots-button"><ChevronDown size={14} /></button><div className="requirement-menu"><button onClick={() => onClassify('Confirmed')}>Confirmed</button><button onClick={() => onClassify('Ambiguous')}>Ambiguous</button><button onClick={() => onClassify('Missing')}>Missing</button><button onClick={() => onClassify('Suggested')}>Suggested</button></div><button className="delete-button" onClick={onDelete}><Trash2 size={14} /></button></div></motion.div>
}

function HistoryPanel({ project, actorName }: { project: Project; actorName: string }) { return <section className="panel history-panel"><div className="panel-heading"><div><div className="section-kicker">A record of change</div><h3>Version history</h3></div><span className="pill pill-muted">2 versions</span></div><div className="history-item current"><span className="history-dot" /><div><strong>Version 2 · Current draft</strong><p>Requirements organized and clarification questions refined.</p><small>Today, 10:42 AM · {actorName}</small></div><span className="pill pill-coral">Current</span></div><div className="history-item"><span className="history-dot" /><div><strong>Version 1 · Generated analysis</strong><p>Initial structured analysis from the original request.</p><small>Today, 10:39 AM · BriefReady demo mode</small></div><button className="text-button">Restore</button></div></section> }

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

function StudioType({ value, onChange }: { value: string; onChange: (value: string) => void }) { return <div className="studio-step"><div className="studio-step-heading"><div className="step-number">01</div><div><h2>What are you making?</h2><p>Choose a starting point. Your answers will shape the questions that follow.</p></div></div><div className="type-grid">{studioTypes.map((type) => { const Icon = studioTypeIcons[type] ?? Puzzle; return <button className={value === type ? 'selected' : ''} key={type} onClick={() => onChange(type)}>{studioTypeImages[type] ? <img className="type-image" src={`/images/${studioTypeImages[type]}.png`} alt="" /> : <span className="type-icon" aria-hidden="true"><Icon size={26} /></span>} <strong>{type}</strong>{value === type && <CheckCircle2 size={17} />}</button> })}</div></div> }
function StudioOverview({ value, set }: { value: StudioDraft; set: <K extends keyof StudioDraft>(key: K, value: StudioDraft[K]) => void }) { return <div className="studio-step"><div className="studio-step-heading"><div className="step-number">02</div><div><h2>Start with the why.</h2><p>A little context gives every later choice more meaning.</p></div></div><div className="studio-fields"><Field label="Project name" placeholder="e.g. Northline Studio" value={value.projectName} onChange={(next) => set('projectName', next)} /><Field label="Business or organization" placeholder="e.g. Northline Goods" value={value.organization} onChange={(next) => set('organization', next)} /><Field label="Main purpose" placeholder="What should this help people do?" value={value.purpose} onChange={(next) => set('purpose', next)} /><Field label="Target audience" placeholder="Who is this for?" value={value.audience} onChange={(next) => set('audience', next)} /><label className="field-label full-span">Project description<textarea className="small-textarea" value={value.description} onChange={(event) => set('description', event.target.value)} placeholder="Describe the idea in your own words..." /></label></div></div> }
function StudioOptions({ title, description, options, selected, onChange }: { title: string; description: string; options: string[]; selected: string[]; onChange: (next: string[]) => void }) { const toggle = (option: string) => onChange(selected.includes(option) ? selected.filter((item) => item !== option) : [...selected, option]); return <div className="studio-step"><div className="studio-step-heading"><div className="step-number">03</div><div><h2>{title}</h2><p>{description}</p></div></div><div className="option-grid">{options.map((option) => <button key={option} className={selected.includes(option) ? 'selected' : ''} onClick={() => toggle(option)}><span className="option-check">{selected.includes(option) && <Check size={13} />}</span><strong>{option}</strong></button>)}</div><button className="undecided-button" onClick={() => onChange([])}><CircleHelp size={15} /> I’m not sure yet</button></div> }
function StudioDirection({ value, set }: { value: StudioDraft; set: <K extends keyof StudioDraft>(key: K, value: StudioDraft[K]) => void }) { const themes = ['Minimal', 'Modern', 'Editorial', 'Playful', 'Elegant', 'Futuristic']; return <div className="studio-step"><div className="studio-step-heading"><div className="step-number">04</div><div><h2>How should it feel?</h2><p>Choose a direction. This is a preference, not a locked design decision.</p></div></div><div className="theme-grid">{themes.map((theme) => <button className={value.theme === theme ? 'selected' : ''} key={theme} onClick={() => set('theme', theme)}><span className={`theme-preview theme-${theme.toLowerCase()}`} aria-hidden="true"><i /><b>Aa</b><s /><em>Button</em><u /></span><strong>{theme}</strong></button>)}</div><div className="mode-row"><div><label className="field-label">Color mode</label><div className="segmented">{['Light', 'Dark', 'System'].map((mode) => <button className={value.mode === mode ? 'selected' : ''} key={mode} onClick={() => set('mode', mode)}>{mode}</button>)}</div></div><div><label className="field-label">Primary color</label><div className="color-row"><button className="color-choice coral" onClick={() => set('primaryColor', '#d85d38')} /><button className="color-choice navy" onClick={() => set('primaryColor', '#24425b')} /><button className="color-choice green" onClick={() => set('primaryColor', '#718b69')} /><span>{value.primaryColor}</span></div></div></div></div> }
function StudioTech({ value, set }: { value: StudioDraft; set: <K extends keyof StudioDraft>(key: K, value: StudioDraft[K]) => void }) { return <div className="studio-step"><div className="studio-step-heading"><div className="step-number">06</div><div><h2>Any technology preferences?</h2><p>These are preferences for your freelancer to review, never guarantees.</p></div></div><div className="tech-fields"><SelectField label="Frontend" value={value.frontend} options={['No preference', 'React', 'Vue', 'HTML, CSS & JavaScript']} onChange={(next) => set('frontend', next)} /><SelectField label="Backend" value={value.backend} options={['No preference', 'Node.js', 'Python', 'PHP']} onChange={(next) => set('backend', next)} /></div><button className="recommend-button"><Sparkles size={15} /> Let the freelancer recommend</button></div> }
function StudioDetails({ value, set }: { value: StudioDraft; set: <K extends keyof StudioDraft>(key: K, value: StudioDraft[K]) => void }) { return <div className="studio-step"><div className="studio-step-heading"><div className="step-number">07</div><div><h2>What else should we know?</h2><p>These details help shape scope, handoff, and expectations without locking technical decisions too early.</p></div></div><div className="studio-fields"><SelectField label="Who provides the content?" value={value.contentOwner || 'Not decided'} options={['Not decided', 'Client', 'Freelancer', 'Shared responsibility']} onChange={(next) => set('contentOwner', next === 'Not decided' ? '' : next)} /><Field label="Expected deadline" placeholder="e.g. March 15, 2027 or Not decided" value={value.deadline} onChange={(next) => set('deadline', next)} /><Field label="Budget range" placeholder="e.g. ₹50,000–₹80,000 or Not decided" value={value.budget} onChange={(next) => set('budget', next)} /><label className="field-label full-span">Additional requirements<textarea className="small-textarea" value={value.notes} onChange={(event) => set('notes', event.target.value)} placeholder="Anything specific you want the freelancer to know..." /></label></div></div> }
function SelectField({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (value: string) => void }) { return <label className="field-label">{label}<div className="select-wrap"><select value={value} onChange={(event) => onChange(event.target.value)}>{options.map((option) => <option key={option}>{option}</option>)}</select><ChevronDown size={15} /></div></label> }
function StudioReview({ value, steps, onEdit }: { value: StudioDraft; steps: string[]; onEdit: (index: number) => void }) { const rows = [['Project', value.projectName || 'Not decided'], ['Type', value.projectType || 'Not decided'], ['Purpose', value.purpose || 'Not decided'], ['Pages', value.pages.length ? value.pages.join(', ') : 'Not decided'], ['Direction', value.theme || 'Not decided'], ['Features', value.features.length ? value.features.join(', ') : 'Not decided'], ['Technology', `${value.frontend} / ${value.backend}`], ['Content', value.contentOwner || 'Not decided'], ['Deadline', value.deadline || 'Not decided'], ['Budget', value.budget || 'Not decided']]; return <div className="studio-step"><div className="studio-step-heading"><div className="step-number">08</div><div><h2>Review your direction.</h2><p>Here’s the shape of the project before we turn it into a brief.</p></div></div><div className="review-list">{rows.map(([label, text], index) => <div key={label}><span>{label}</span><strong>{text}</strong><button onClick={() => onEdit(Math.min(index, steps.length - 2))}><Pencil size={14} /></button></div>)}</div><div className="review-note"><Sparkles size={17} /><p><strong>Your brief will keep the distinction clear.</strong><br />Client selections, open decisions, and freelancer recommendations will live in separate lanes.</p></div></div> }
function EmptyState({ text }: { text: string }) { return <div className="empty-state"><CircleHelp size={22} /><p>{text}</p></div> }

export default App
