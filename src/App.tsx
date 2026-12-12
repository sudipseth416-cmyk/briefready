import { useEffect, useMemo, useRef, useState } from 'react'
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
import type { Project, ProjectMessage, Requirement, RequirementClass, StudioDraft } from './types'
import { analyzeProject, asApiUser, createProject as createProjectApi, emailClientReply, emailProjectInvitation, EmailVerificationPending, listProjectMessages, listProjects, login, register, requestPasswordReset, requestProjectApproval, respondToProjectApproval, saveDeliverables, sendProjectMessage, shareProjectDraft, shareProjectWithFreelancer, updatePassword, updateProject as updateProjectApi } from './api'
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
import { PdfButton } from './components/BriefExtras'
import SettingsPage from './components/SettingsPage'
import MyRequests from './components/MyRequests'
import { formatWhen, timeOf } from './lib/format'

type View = 'Overview' | 'Projects' | 'Messages' | 'Clarifications' | 'Approvals' | 'New brief' | 'Client Studio' | 'Settings' | 'My requests'
type Session = AuthSession

const isLocked = (project: Project) => Boolean(project.shared) && (project.status === 'Ready for review' || project.status === 'Approved')

const iconMap: Record<string, LucideIcon> = { LayoutDashboard, FolderKanban, MessageCircleQuestion, CircleCheck, Send }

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
  const [isProjectsLoading, setIsProjectsLoading] = useState(false)
  const [studio, setStudio] = useState<StudioDraft>(emptyStudioDraft)
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null)
  const [toast, setToast] = useState('')
  const [mobileNav, setMobileNav] = useState(false)
  const [sentConfirmation, setSentConfirmation] = useState<{ freelancerEmail: string; emailSent: boolean } | null>(null)
  const [messages, setMessages] = useState<ProjectMessage[]>([])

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
    if (!session) { setProjects([]); setIsProjectsLoading(false); return () => { active = false } }
    if (!session.token) { setProjects(initialProjects); setIsProjectsLoading(false); return () => { active = false } }
    setProjects([])
    setIsProjectsLoading(true)
    listProjects()
      .then(({ projects: remoteProjects }) => { if (active) setProjects(remoteProjects) })
      .catch((error: Error) => { if (active) setToast(error.message) })
      .finally(() => { if (active) setIsProjectsLoading(false) })
    return () => { active = false }
  }, [session?.user.id, session?.token])
  // Saves run one after another, so quick edits cannot overwrite each other.
  const saveQueue = useRef<Promise<unknown>>(Promise.resolve())
  const reloadProjects = async () => {
    await saveQueue.current
    const { projects: latest } = await listProjects()
    setProjects(latest)
  }
  // Clients start on their requests; freelancers on the overview.
  useEffect(() => {
    if (session) setView(session.user.role === 'client' ? 'My requests' : 'Overview')
  }, [session?.user.id])
  // Pick up changes made by the other person.
  useEffect(() => {
    if (session?.token) reloadProjects().catch(() => {})
  }, [view, messages.length])
  // Keep an unfinished Client Studio request after a page reload.
  const [studioOwner, setStudioOwner] = useState('')
  useEffect(() => {
    if (!session) return
    let saved: StudioDraft | null = null
    try { saved = JSON.parse(localStorage.getItem(`briefready-studio-${session.user.id}`) || 'null') } catch { /* storage unavailable */ }
    setStudio({ ...emptyStudioDraft, ...saved })
    setStudioOwner(session.user.id)
  }, [session?.user.id])
  useEffect(() => {
    if (!studioOwner || studioOwner !== session?.user.id) return
    try { localStorage.setItem(`briefready-studio-${studioOwner}`, JSON.stringify(studio)) } catch { /* storage unavailable */ }
  }, [studio, studioOwner])
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), Math.max(2600, toast.length * 70))
    return () => window.clearTimeout(timer)
  }, [toast])
  useEffect(() => {
    if (!session?.token || (view !== 'Messages' && view !== 'My requests' && !selectedProjectId)) return
    listProjectMessages().then(setMessages).catch((error: Error) => setToast(error.message))
  }, [session?.token, view, selectedProjectId])
  useEffect(() => {
    const client = supabase
    if (!session?.token || !client) return
    let active = true
    const channel = client.channel(`project-messages-${session.user.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'project_messages' }, () => {
        listProjectMessages().then((nextMessages) => { if (active) setMessages(nextMessages) }).catch((error: Error) => { if (active) setToast(error.message) })
      })
      .subscribe()
    return () => { active = false; void client.removeChannel(channel) }
  }, [session?.token, session?.user.id])
  useEffect(() => {
    document.documentElement.classList.toggle('dark', Boolean(session))
}, [session])
  if (passwordRecovery) return <PasswordRecoveryScreen onDone={() => setPasswordRecovery(false)} />
  if (!authReady) return <div className="pwh-auth-page"><UiverseLoader /></div>
  if (!session) return <PendulumAuthScreen onAuthenticated={setSession} onDemo={() => setSession({ token: '', user: { id: 'demo-user', name: workspaceProfile.name, email: workspaceProfile.email, role: 'freelancer' } })} />

  const selectedProject = projects.find((project) => project.id === selectedProjectId) ?? null
  const openProject = (project: Project) => { setSelectedProjectId(project.id); setView(session.user.role === 'client' ? 'My requests' : 'Projects'); setMobileNav(false) }
  const updateProject = (updated: Project) => {
    setProjects((current) => current.map((project) => project.id === updated.id ? updated : project))
    if (session.token) saveQueue.current = saveQueue.current.then(() => updateProjectApi(updated)).catch((error: Error) => {
      setToast(error.message)
      return listProjects().then(({ projects: latest }) => setProjects(latest)).catch(() => {})
    })
  }
  const toggleDeliverable = (project: Project, item: string) => {
    const done = project.deliverablesDone ?? []
    const next = done.includes(item) ? done.filter((entry) => entry !== item) : [...done, item]
    setProjects((current) => current.map((entry) => entry.id === project.id ? { ...entry, deliverablesDone: next } : entry))
    if (session.token) saveQueue.current = saveQueue.current.then(() => saveDeliverables(project.id, next)).catch((error: Error) => setToast(error.message))
  }
  const createBrief = async (request: string, title: string, client: string, context: string) => {
    // The context helps the analysis; the saved original request stays as the client wrote it.
    const input = context.trim() ? `${request}\n\nAdditional context: ${context.trim()}` : request
    let stage = 'Analyzing the request'
    try {
      const project = session.token ? projectFromAnalysis(request, title, client, (await analyzeProject(session.token, input)).data) : { ...analyzeRequest(input, title, client), originalRequest: request.trim() }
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
    const copy: Project = { ...project, id: makeId('project'), title: `${project.title} copy`, status: 'Draft', updatedAt: 'Just now', shared: false, clientEmail: undefined, clientPhone: undefined, deliverablesDone: [], requirements: project.requirements.map((item) => ({ ...item, id: makeId('req') })) }
    const savedCopy = session.token ? (await createProjectApi(copy, session.user.id)).project : copy
    setProjects((current) => [savedCopy, ...current])
    setToast('Project duplicated')
  }
  const finishStudio = async (project: Project, freelancerEmail: string) => {
    try {
      const savedProject = session.token ? (await createProjectApi(project, session.user.id)).project : project
      if (session.token && freelancerEmail.trim()) {
        await shareProjectWithFreelancer(savedProject.id, freelancerEmail, session.user.email, studio.clientPhone)
      }
      setProjects((current) => [{ ...savedProject, shared: Boolean(freelancerEmail.trim()) }, ...current.filter((item) => item.id !== savedProject.id)])
      setStudio(emptyStudioDraft)
      setView('My requests')
      let emailSent = false
      if (session.token && freelancerEmail.trim()) {
        try {
          await emailProjectInvitation(session.token, freelancerEmail, savedProject, session.user.email, studio.clientPhone)
          emailSent = true
        } catch { /* Account access is saved even if the email notification fails. */ }
      }
      setSentConfirmation({ freelancerEmail: freelancerEmail.trim(), emailSent })
    } catch (error) { setToast(error instanceof Error ? error.message : 'Unable to save Studio project') }
  }

  const refreshMessages = async () => setMessages(await listProjectMessages())
  const handleSendMessage = async (project: Project, body: string) => {
    await sendProjectMessage(project, session.user, body)
    await refreshMessages()
    setToast('Message sent in BriefReady')
  }
  const handleRequestApproval = async (project: Project) => {
    try {
      await requestProjectApproval(project.id)
      setProjects((current) => current.map((item) => item.id === project.id ? { ...item, status: 'Ready for review', updatedAt: 'Just now' } : item))
      await refreshMessages()
      setToast('Approval request sent to the client')
    } catch (error) { setToast(error instanceof Error ? error.message : 'Unable to request approval') }
  }
  const handleApprovalDecision = async (projectId: string, decision: 'approved' | 'changes_requested', note: string) => {
    await respondToProjectApproval(projectId, decision, note)
    await reloadProjects()
    await refreshMessages()
    setToast(decision === 'approved' ? 'Brief approved' : 'Changes requested; the freelancer has been notified')
  }
  const handleAnalyzeSharedProject = async (project: Project) => {
    try {
      if (project.requirements.length && !window.confirm('Analyze again? This replaces the current requirements, questions and deliverables, including your edits.')) return
      const fresh = session.token ? projectFromAnalysis(project.originalRequest, project.title, project.client, (await analyzeProject(session.token, project.originalRequest)).data) : analyzeRequest(project.originalRequest, project.title, project.client)
      const analyzed: Project = { ...project, updatedAt: 'Just now', status: project.status === 'Draft' ? 'Awaiting clarification' : project.status, requirements: fresh.requirements, questions: fresh.questions, deliverables: fresh.deliverables, deliverablesDone: [] }
      await saveQueue.current
      if (session.token) await updateProjectApi(analyzed)
      setProjects((current) => current.map((item) => item.id === project.id ? analyzed : item))
      setToast('Client request analyzed and brief updated')
    } catch (error) { setToast(error instanceof Error ? error.message : 'Unable to analyze this request') }
  }

  const handleSendDraft = async (project: Project) => {
    try {
      await saveQueue.current
      await shareProjectDraft(project.id)
      await refreshMessages()
      setToast('Draft sent to the client')
    } catch (error) { setToast(error instanceof Error ? error.message : 'Unable to send the draft') }
  }

  return (
    <div className="app-shell">
      <Sidebar openCount={projects.filter((project) => project.status === 'Awaiting clarification').length} profile={session.user} view={view} setView={(next) => { setView(next); setSelectedProjectId(null); setMobileNav(false) }} open={mobileNav} onLogout={() => { void supabase?.auth.signOut(); setSession(null); setProjects([]); setMessages([]) }} />
      <main className="main-shell">
        <Topbar createLabel={session.user.role === 'client' ? 'New request' : 'New brief'} workspaceTitle={session.user.role === 'client' ? 'Client home' : 'Freelancer home'} onMenu={() => setMobileNav((open) => !open)} onCreate={() => { setView(session.user.role === 'client' ? 'Client Studio' : 'New brief'); setSelectedProjectId(null) }} search={<AppSearch projects={projects} onOpen={openProject} onView={(next) => { setView(next); setSelectedProjectId(null) }} role={session.user.role} />} />
        {/* No AnimatePresence here: waiting for the old page to animate out could leave the screen stuck on it. */}
          <motion.div key={`${view}-${selectedProjectId ?? 'none'}`} className="page-wrap" {...fadeUp}>
            {view === 'My requests' && session.user.role === 'client' && <MyRequests projects={projects} messages={messages} loading={isProjectsLoading} selectedId={selectedProjectId} onSelect={setSelectedProjectId} onNew={() => setView('Client Studio')} onMessages={() => setView('Messages')} onReply={handleSendMessage} onDecide={handleApprovalDecision} onToast={setToast} />}
            {view === 'Overview' && session.user.role === 'freelancer' && <Overview firstName={session.user.name.trim().split(/\s+/)[0] || session.user.email.split('@')[0]} projects={projects} onOpen={openProject} onCreate={() => setView(session.user.role === 'client' ? 'Client Studio' : 'New brief')} onStudio={() => setView('Client Studio')} role={session.user.role} />}
            {view === 'Projects' && session.user.role === 'freelancer' && (isProjectsLoading ? <div className="content-column projects-loading"><UiverseLoader compact /><span>Loading your projects…</span></div> : selectedProject ? <ProjectDetail project={selectedProject} actor={session.user} messages={messages.filter((message) => message.projectId === selectedProject.id)} onSendMessage={handleSendMessage} onEmailClient={async (project, body) => { await handleSendMessage(project, body); try { await emailClientReply(session.token, project, body); setToast('Sent by email and in BriefReady') } catch (error) { setToast(`Sent in BriefReady. The email was not sent: ${error instanceof Error ? error.message : 'unknown error'}`) } }} onAnalyze={handleAnalyzeSharedProject} onRequestApproval={handleRequestApproval} onSendDraft={handleSendDraft} onToggleDeliverable={toggleDeliverable} onBack={() => setSelectedProjectId(null)} onUpdate={updateProject} onDuplicate={() => duplicateProject(selectedProject)} onToast={setToast} /> : <ProjectsBoard projects={projects} onOpen={openProject} onUpdate={updateProject} onBlocked={() => setToast('Use “Request client approval”. Briefs under review or approved are locked.')}><ProjectsView projects={projects} onOpen={openProject} onCreate={() => setView('New brief')} role={session.user.role} /></ProjectsBoard>)}
            {view === 'Messages' && <MessagesView role={session.user.role} messages={messages} projects={projects} actor={session.user} onSend={handleSendMessage} onDecideApproval={handleApprovalDecision} onToast={setToast} />}
            {view === 'Clarifications' && session.user.role === 'freelancer' && <QueueView kind="clarification" projects={projects} onOpen={openProject} />}
            {view === 'Approvals' && session.user.role === 'freelancer' && <QueueView kind="approval" projects={projects} onOpen={openProject} />}
            {view === 'New brief' && session.user.role === 'freelancer' && <NewBrief isDemo={!session.token} onCancel={() => setView('Overview')} onAnalyze={createBrief} />}
            {view === 'Client Studio' && session.user.role === 'client' && <ClientStudio clientName={session.user.name} value={studio} clientEmail={session.user.email} onChange={setStudio} onDone={finishStudio} />}
            {view === 'Settings' && <SettingsPage user={session.user} isDemo={!session.token} onToast={setToast} onSaved={(name) => setSession((current) => current && { ...current, user: { ...current.user, name } })} />}
          </motion.div>
      </main>
      <AnimatePresence>{toast && <motion.div className="toast" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 18 }}><CheckCircle2 size={17} /> {toast}</motion.div>}</AnimatePresence>
      <AnimatePresence>{sentConfirmation && <motion.div className="send-success-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}><motion.section className="send-success-modal" role="dialog" aria-modal="true" aria-labelledby="send-success-title" initial={{ opacity: 0, y: 18, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12 }}><span className="send-success-icon"><CheckCircle2 size={28} /></span><p className="section-kicker">Request delivered</p><h2 id="send-success-title">Sent to the freelancer successfully</h2><p>Your request is now in <strong>{sentConfirmation.freelancerEmail}</strong>’s BriefReady account.{sentConfirmation.emailSent ? ' We also sent an email notification.' : ' The account handoff succeeded; the email notification could not be sent.'}</p><div className="send-success-actions"><button className="quiet-button" onClick={() => setSentConfirmation(null)}>Done</button><button className="primary-button" onClick={() => { setSentConfirmation(null); setStudio(emptyStudioDraft); setView('Client Studio') }}><Plus size={16} /> Send another request</button></div></motion.section></motion.div>}</AnimatePresence>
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

function Sidebar({ profile, view, setView, open, onLogout, openCount }: { openCount: number; profile: ApiUser; view: View; setView: (view: View) => void; open: boolean; onLogout: () => void }) {
  const viewNames = profile.role === 'client' ? ['My requests', 'Messages', 'Client Studio', 'Settings'] : ['Overview', 'Projects', 'Messages', 'Clarifications', 'Approvals', 'New brief', 'Settings']
  const groups: GlassNavGroup[] = [
    {
      label: 'Workspace',
      items: (profile.role === 'client' ? [{ label: 'My requests', icon: 'FolderKanban' }, { label: 'Messages', icon: 'Send' }] : navItems).map((item) => {
        const Icon = iconMap[item.icon]
        return { id: item.label, label: item.label, href: '#', icon: <Icon />, badge: item.label === 'Clarifications' && openCount ? `${openCount} open` : undefined }
      }),
    },
    {
      label: 'Create',
      items: profile.role === 'client'
        ? [{ id: 'Client Studio', label: 'Client Studio', href: '#', icon: <WandSparkles /> }]
        : [{ id: 'New brief', label: 'Analyze a brief', href: '#', icon: <FilePlus2 /> }],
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

function Topbar({ workspaceTitle, onMenu, onCreate, search, createLabel }: { createLabel: string; workspaceTitle: string; onMenu: () => void; onCreate: () => void; search: React.ReactNode }) {
  return <header className="topbar"><button className="mobile-menu" onClick={onMenu}><Menu size={20} /></button><div className="crumb"><span>Workspace</span><ChevronRight size={14} /><strong>{workspaceTitle}</strong></div><div className="topbar-actions">{search}<button className="primary-button top-create" onClick={onCreate}><Plus size={17} /> {createLabel}</button></div></header>
}

function Overview({ firstName, projects, onOpen, onCreate, onStudio, role }: { firstName: string; projects: Project[]; onOpen: (project: Project) => void; onCreate: () => void; onStudio: () => void; role: ApiUser['role'] }) {
  return (
    <div className="content-column bento-column">
      <BriefBento
        firstName={firstName}
        projects={projects}
        onOpen={onOpen}
        onCreate={onCreate}
        onStudio={onStudio}
        role={role}
      />
    </div>
  )
}

function Metric({ label, value, delta, icon: Icon, tone }: { label: string; value: number; delta: string; icon: LucideIcon; tone: string }) { return <motion.div className="metric-card" whileHover={{ y: -3 }}><div className={`metric-icon metric-${tone}`}><Icon size={18} /></div><div className="metric-value">{value}</div><div className="metric-label">{label}</div><div className="metric-delta">{delta}</div></motion.div> }

function ProjectRow({ project, onClick }: { project: Project; onClick: () => void }) { return <button className="project-row" onClick={onClick}><span className="project-swatch" style={{ background: project.color }}><FileCheck2 size={18} /></span><span className="project-main"><strong>{project.title}</strong><small>{project.client} <i /> {project.type}</small></span><StatusBadge status={project.status} /><span className="row-date">{formatWhen(project.updatedAt)}</span><ArrowUpRight className="row-arrow" size={17} /></button> }

function StatusBadge({ status }: { status: Project['status'] }) { const cls = status.toLowerCase().replace(/ /g, '-'); return <span className={`status-badge status-${cls}`}><span />{status}</span> }

function ProjectsView({ projects, onOpen, onCreate, role }: { projects: Project[]; onOpen: (project: Project) => void; onCreate: () => void; role: ApiUser['role'] }) {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('All statuses')
  const [order, setOrder] = useState('Recently updated')
  const filtered = projects
    .filter((project) => `${project.title} ${project.client} ${project.type}`.toLowerCase().includes(search.toLowerCase()))
    .filter((project) => status === 'All statuses' || project.status === status)
    .sort((a, b) => order === 'Title A–Z' ? a.title.localeCompare(b.title) : (order === 'Oldest first' ? 1 : -1) * (timeOf(a.updatedAt) - timeOf(b.updatedAt)))
  return <div className="content-column"><section className="page-heading"><div><div className="section-kicker">Workspace / Projects</div><h1>All projects</h1><p className="lede">A living record of the work, from first thought to final approval.</p></div><button className="primary-button" onClick={onCreate}><Plus size={17} /> New brief</button></section><div className="toolbar"><div className="search-field"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search projects" /></div><select className="filter-button" aria-label="Filter by status" value={status} onChange={(event) => setStatus(event.target.value)}>{['All statuses', 'Draft', 'Awaiting clarification', 'Ready for review', 'Approved'].map((item) => <option key={item}>{item}</option>)}</select><select className="filter-button" aria-label="Sort projects" value={order} onChange={(event) => setOrder(event.target.value)}>{['Recently updated', 'Oldest first', 'Title A–Z'].map((item) => <option key={item}>{item}</option>)}</select></div><section className="panel projects-table"><div className="table-header"><span>Project</span><span>Status</span><span>Last updated</span><span /></div>{filtered.map((project) => <ProjectRow key={project.id} project={project} onClick={() => onOpen(project)} />)}{filtered.length === 0 && <EmptyState text="No projects match that search." />}</section></div>
}

function QueueView({ kind, projects, onOpen }: { kind: 'clarification' | 'approval'; projects: Project[]; onOpen: (project: Project) => void }) {
  const filtered = projects.filter((project) => kind === 'clarification' ? project.status === 'Awaiting clarification' : project.status === 'Ready for review')
  const isClarification = kind === 'clarification'
  return <div className="content-column"><section className="page-heading"><div><div className="section-kicker">Workspace / {isClarification ? 'Clarifications' : 'Approvals'}</div><h1>{isClarification ? 'Questions to resolve' : 'Ready for approval'}</h1><p className="lede">{isClarification ? 'Keep decisions moving with the questions that matter most.' : 'Review the briefs that are ready for a client decision.'}</p></div></section><div className="queue-list">{filtered.map((project) => <motion.button whileHover={{ y: -3 }} className="queue-card" key={project.id} onClick={() => onOpen(project)}><span className="queue-number">{String(project.questions.length).padStart(2, '0')}</span><span className="queue-copy"><StatusBadge status={project.status} /><h3>{project.title}</h3><p>{isClarification ? `${project.questions.length} questions are waiting for an answer from ${project.client}.` : `${project.title} has been shaped into a review-ready specification.`}</p><small>Updated {formatWhen(project.updatedAt)}</small></span><ArrowUpRight size={20} /></motion.button>)}{filtered.length === 0 && <EmptyState text={isClarification ? 'You are all caught up.' : 'No briefs are waiting for approval.'} />}</div></div>
}

function NewBrief({ onCancel, onAnalyze, isDemo }: { isDemo: boolean; onCancel: () => void; onAnalyze: (request: string, title: string, client: string, context: string) => void | Promise<void> }) {
  const [title, setTitle] = useState('')
  const [client, setClient] = useState('')
  const [request, setRequest] = useState('')
  const [context, setContext] = useState('')
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  return <div className="content-column narrow-column"><button className="back-link" onClick={onCancel}><ArrowLeft size={16} /> Back to overview</button><section className="page-heading compact-heading"><div><div className="section-kicker"><span className="sparkle-label"><Sparkles size={12} /> Assisted brief</span></div><h1>Start with the messy part.</h1><p className="lede">Paste the request as it arrived. BriefReady will show what is clear, what is fuzzy, and what still needs a decision.</p></div></section><div className="analysis-layout"><section className="panel form-panel"><div className="form-intro"><div className="number-badge">01</div><div><h3>Original request</h3><p>Keep the client's words intact. We'll use them as the source of truth.</p></div></div><div className="form-grid"><Field label="Project title" placeholder="e.g. Northline Studio website" value={title} onChange={setTitle} /><Field label="Client name" placeholder="e.g. Maya Chen" value={client} onChange={setClient} /></div><label className="field-label">Client request <span>Required</span></label><textarea className="large-textarea" value={request} onChange={(event) => setRequest(event.target.value)} placeholder="Paste the request exactly as you received it..." /><div className="example-row"><button onClick={() => setRequest(starterRequest)}><Sparkles size={14} /> Try an example</button><span>{request.length} characters</span></div><label className="field-label field-label-optional">Context <span>Optional</span></label><textarea className="small-textarea" value={context} onChange={(event) => setContext(event.target.value)} placeholder="Anything else that may help: where it came from, what you already know, or constraints..." /><div className="form-footer"><span><CircleHelp size={15} /> Your original request is always preserved.</span><button className="primary-button analyze-button" disabled={!request.trim() || isAnalyzing} onClick={async () => { setIsAnalyzing(true); try { await onAnalyze(request, title, client, context) } finally { setIsAnalyzing(false) } }}>{isAnalyzing ? <><UiverseLoader compact /> Analyzing…</> : <><Sparkles size={17} /> Analyze request <ArrowUpRight size={16} /></>}</button></div></section><aside className="analysis-aside"><div className="aside-orb"><div className="orb-inner"><Sparkles size={23} /></div></div><h3>What you'll get</h3><ul><li><span><Check size={13} /></span> Confirmed requirements</li><li><span><Check size={13} /></span> Ambiguities to clarify</li><li><span><Check size={13} /></span> Missing decisions</li><li><span><Check size={13} /></span> A first deliverables list</li></ul>{isDemo && <div className="demo-note"><WandSparkles size={15} /><span>Demo mode is active. No API key needed.</span></div>}</aside></div></div>
}

function Field({ label, placeholder, value, onChange }: { label: string; placeholder: string; value: string; onChange: (value: string) => void }) { return <label className="field-label">{label}<input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} /></label> }

function ProjectDetail({ project, actor, messages, onSendMessage, onEmailClient, onAnalyze, onRequestApproval, onSendDraft, onToggleDeliverable, onBack, onUpdate, onDuplicate, onToast }: { onSendDraft: (project: Project) => Promise<void>; onToggleDeliverable: (project: Project, item: string) => void; project: Project; actor: ApiUser; messages: ProjectMessage[]; onSendMessage: (project: Project, body: string) => Promise<void>; onEmailClient: (project: Project, body: string) => Promise<void>; onAnalyze: (project: Project) => Promise<void>; onRequestApproval: (project: Project) => Promise<void>; onBack: () => void; onUpdate: (project: Project) => void; onDuplicate: () => void; onToast: (message: string) => void }) {
  const actorName = actor.name
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [isRequestingApproval, setIsRequestingApproval] = useState(false)
  const [tab, setTab] = useState<'Brief' | 'Original request'>('Brief')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [addingRequirement, setAddingRequirement] = useState(false)
  const [newRequirementText, setNewRequirementText] = useState('')
  const [isSendingDraft, setIsSendingDraft] = useState(false)
  const locked = isLocked(project)
  const done = project.deliverablesDone ?? []
  const confirmed = project.requirements.filter((requirement) => requirement.classification === 'Confirmed').length
  const updateRequirement = (id: string, changes: Partial<Requirement>) => onUpdate({ ...project, updatedAt: 'Just now', requirements: project.requirements.map((requirement) => requirement.id === id ? { ...requirement, ...changes } : requirement) })
  const copyBrief = async () => { const text = `${project.title}\n\nOriginal request\n${project.originalRequest}\n\nRequirements\n${project.requirements.map((item) => `- [${item.classification}] ${item.text}`).join('\n')}`; await navigator.clipboard?.writeText(text); onToast('Brief copied to clipboard') }
  return <div className="content-column"><button className="back-link" onClick={onBack}><ArrowLeft size={16} /> All projects</button><section className="detail-heading"><div className="detail-title"><span className="detail-swatch" style={{ background: project.color }}><FileCheck2 size={24} /></span><div><div className="section-kicker">{project.type} <span className="slash">/</span> {project.client}</div><h1>{project.title}</h1><div className="detail-meta"><StatusBadge status={project.status} /><span>Last edited {formatWhen(project.updatedAt)}</span><span className="save-state"><Check size={13} /> Saved to your workspace</span></div></div></div><div className="detail-actions">{(() => { const approval = [...messages].reverse().find((message) => message.messageType === 'approval_response'); return project.shared && project.status === 'Approved' && approval && <PdfButton title={project.title} draft={[...messages].reverse().find((message) => message.draft)?.draft ?? project} approvedAt={approval.createdAt} onError={onToast} /> })()}<button className="icon-button bordered" onClick={onDuplicate} title="Duplicate"><Copy size={17} /></button><button className="outline-button" onClick={copyBrief}><Copy size={15} /> Copy brief</button><button className="outline-button" disabled={isAnalyzing || locked} onClick={async () => { setIsAnalyzing(true); try { await onAnalyze(project) } finally { setIsAnalyzing(false) } }}>{isAnalyzing ? <><UiverseLoader compact /> Analyzing…</> : <><Sparkles size={15} /> Analyze client request</>}</button>{project.shared && !locked && <button className="outline-button" disabled={isSendingDraft} onClick={async () => { setIsSendingDraft(true); try { await onSendDraft(project) } finally { setIsSendingDraft(false) } }}><Send size={15} /> {isSendingDraft ? 'Sending…' : 'Send draft to client'}</button>}{!project.shared && <span className="pill pill-muted">No client linked</span>}{project.shared && project.status !== 'Approved' && (project.status === 'Ready for review' ? <span className="pill pill-muted">Awaiting client approval</span> : <button className="primary-button" disabled={isRequestingApproval} onClick={async () => { setIsRequestingApproval(true); try { await onRequestApproval(project) } finally { setIsRequestingApproval(false) } }}>{isRequestingApproval ? <><UiverseLoader compact /> Sending…</> : <><Send size={16} /> Request client approval</>}</button>)}</div></section><div className="detail-tabs">{(['Brief', 'Original request'] as const).map((item) => <button className={tab === item ? 'active' : ''} key={item} onClick={() => setTab(item)}>{item}</button>)}</div>{locked && <p className="lock-note">{project.status === 'Approved' ? 'The client approved this brief, so it is locked. Duplicate it to start a new version.' : 'The client is reviewing this brief, so it is locked until they reply.'}</p>}{tab === 'Original request' && <section className="panel original-panel"><div className="panel-heading"><div><div className="section-kicker">Source of truth</div><h3>Original client request</h3></div><span className="pill pill-muted">Preserved verbatim</span></div><blockquote>“{project.originalRequest}”</blockquote><p className="original-note"><CircleHelp size={15} /> This stays separate from any generated or edited content.</p></section>}{tab === 'Brief' && <div className="detail-grid"><main><fieldset className="lock-area" disabled={locked}><section className="panel requirements-panel"><div className="panel-heading"><div><div className="section-kicker">Analysis / {confirmed} confirmed</div><h3>Requirements</h3></div><button className="outline-button small-button" onClick={() => setAddingRequirement(true)}><Plus size={15} /> Add</button></div>{addingRequirement && <form className="add-requirement-form" onSubmit={(event) => { event.preventDefault(); const text = newRequirementText.trim(); if (!text) return; const requirement: Requirement = { id: makeId('req'), text, classification: 'Suggested', detail: `Added by ${actorName}; confirm this suggestion with the client.`, approved: false }; onUpdate({ ...project, updatedAt: 'Just now', requirements: [...project.requirements, requirement] }); setNewRequirementText(''); setAddingRequirement(false) }}><input autoFocus value={newRequirementText} onChange={(event) => setNewRequirementText(event.target.value)} placeholder="Add a requirement or recommendation…" maxLength={1000} /><button className="primary-button small-button" disabled={!newRequirementText.trim()}><Plus size={14} /> Add requirement</button><button type="button" className="quiet-button" onClick={() => { setNewRequirementText(''); setAddingRequirement(false) }}>Cancel</button></form>}<div className="classification-legend"><span><i className="legend-confirmed" /> Confirmed</span><span><i className="legend-ambiguous" /> Needs clarity</span><span><i className="legend-missing" /> Missing</span><span><i className="legend-suggested" /> Suggested</span></div><div className="requirement-list">{project.requirements.map((requirement) => <RequirementRow key={requirement.id} item={requirement} editing={editingId === requirement.id} onEdit={() => setEditingId(requirement.id)} onSave={(text) => { updateRequirement(requirement.id, { text }); setEditingId(null) }} onDelete={() => onUpdate({ ...project, requirements: project.requirements.filter((item) => item.id !== requirement.id) })} onClassify={(classification) => updateRequirement(requirement.id, { classification })} />)}</div></section></fieldset><section className="panel original-mini"><div className="section-kicker">Original request</div><p>“{project.originalRequest}”</p><button className="text-button" onClick={() => setTab('Original request')}>View full request <ArrowUpRight size={14} /></button></section></main><aside><section className="panel clarity-panel"><div className="panel-heading"><div><div className="section-kicker">Needs your attention</div><h3>Clarification questions</h3></div><span className="question-count">{project.questions.length}</span></div><div className="question-list">{project.questions.map((question, index) => <div className="question-item" key={question}><span>{String(index + 1).padStart(2, '0')}</span><p>{question}</p><button disabled={!project.shared} title="Send this question to the client" onClick={() => void onSendMessage(project, question).then(() => onToast('Question sent to the client')).catch((error) => onToast(error instanceof Error ? error.message : 'Unable to send clarification'))}><Send size={14} /></button></div>)}</div><ClientMessageBuilder project={project} senderName={actorName} onToast={onToast} onEmail={onEmailClient} onSendInApp={onSendMessage} /></section><section className="panel checklist-panel"><div className="panel-heading"><div><div className="section-kicker">Next up</div><h3>Deliverables</h3></div><ClipboardCheck size={19} /></div><div className="checklist">{project.deliverables.map((item, index) => <button key={`${item}-${index}`} className={done.includes(item) ? 'checked' : ''} onClick={() => onToggleDeliverable(project, item)}><span>{done.includes(item) && <Check size={12} />}</span><em>{item}</em></button>)}</div></section></aside></div>}</div>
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

function ClientMessageBuilder({ project, senderName, onToast, onEmail, onSendInApp }: { project: Project; senderName: string; onToast: (message: string) => void; onEmail: (project: Project, body: string) => Promise<void>; onSendInApp: (project: Project, body: string) => Promise<void> }) {
  const [channel, setChannel] = useState<MessageChannel>('email')
  const generatedMessage = buildClientMessage(project, senderName, channel)
  const [message, setMessage] = useState(generatedMessage)
  const [sending, setSending] = useState(false)

  useEffect(() => setMessage(generatedMessage), [generatedMessage])

  const copyMessage = async () => {
    try {
      await navigator.clipboard.writeText(message)
      onToast('Client message copied')
    } catch {
      onToast('Select the message and copy it from the text box')
    }
  }

  const send = async (sendAction: (project: Project, body: string) => Promise<void>) => {
    setSending(true)
    try { await sendAction(project, message) } catch (error) { onToast(error instanceof Error ? error.message : 'Unable to send this message') }
    finally { setSending(false) }
  }
  const phoneDigits = project.clientPhone?.replace(/\D/g, '') || ''

  return <div className="client-message-builder">
    <div className="client-contact-details"><strong>Client contact</strong>{project.clientEmail && <a href={`mailto:${project.clientEmail}`}>{project.clientEmail}</a>}{project.clientPhone && <a href={`tel:${project.clientPhone}`}>{project.clientPhone}</a>}</div>
    <div className="message-builder-heading"><div><strong>Draft a message for the client</strong><span>Review or edit it before sending.</span></div><div className="message-channel-switch" aria-label="Message format"><button type="button" className={channel === 'email' ? 'active' : ''} aria-pressed={channel === 'email'} onClick={() => setChannel('email')}>Email</button><button type="button" className={channel === 'whatsapp' ? 'active' : ''} aria-pressed={channel === 'whatsapp'} onClick={() => setChannel('whatsapp')}>WhatsApp</button></div></div>
    <textarea className="client-message-textarea" aria-label={`${channel} message to client`} value={message} onChange={(event) => setMessage(event.target.value)} rows={channel === 'email' ? 14 : 12} />
    <div className="message-builder-footer"><span>Drafted from missing, unclear, and unconfirmed items</span><button type="button" className="outline-button small-button" onClick={copyMessage}><Copy size={14} /> Copy message</button></div>
    <div className="client-contact-actions"><button type="button" className="primary-button small-button" disabled={sending || !project.clientEmail} onClick={() => void send(onEmail)}><Send size={14} /> {sending ? 'Sending…' : 'Email client'}</button><button type="button" className="outline-button small-button" disabled={sending || !project.shared} onClick={() => void send(onSendInApp)}><MessageCircleQuestion size={14} /> Send in BriefReady</button>{project.clientPhone && <><a className="outline-button small-button" href={`tel:${project.clientPhone}`}><Smartphone size={14} /> Call</a><a className="outline-button small-button" href={`sms:${project.clientPhone}?body=${encodeURIComponent(message)}`}><Send size={14} /> Text</a>{channel === 'whatsapp' && <a className="outline-button small-button" target="_blank" rel="noreferrer" href={`https://wa.me/${phoneDigits}?text=${encodeURIComponent(message)}`}>WhatsApp</a>}</>}</div>
  </div>
}

function MessagesView({ role, messages, projects, actor, onSend, onDecideApproval, onToast }: { role: ApiUser['role']; messages: ProjectMessage[]; projects: Project[]; actor: ApiUser; onSend: (project: Project, body: string) => Promise<void>; onDecideApproval: (projectId: string, decision: 'approved' | 'changes_requested', note: string) => Promise<void>; onToast: (message: string) => void }) {
  const threads = Array.from(messages.reduce((grouped, message) => {
    const thread = grouped.get(message.projectId) || []
    thread.push(message)
    grouped.set(message.projectId, thread)
    return grouped
  }, new Map<string, ProjectMessage[]>(projects.filter((project) => project.shared).map((project) => [project.id, []]))).entries())
    .map(([id, items]) => ({ id, items, latest: items[items.length - 1], title: items[items.length - 1]?.projectTitle ?? projects.find((project) => project.id === id)?.title ?? 'Project' }))
    .sort((a, b) => (b.latest?.createdAt ?? '').localeCompare(a.latest?.createdAt ?? ''))
  const [activeId, setActiveId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [decisionNote, setDecisionNote] = useState('')
  const [isDeciding, setIsDeciding] = useState(false)
  useEffect(() => { if (!activeId && threads.length) setActiveId(threads[0].id) }, [activeId, threads.length])
  useEffect(() => { setDraft(''); setDecisionNote('') }, [activeId])
  const active = threads.find((thread) => thread.id === activeId)
  const linkedProject = projects.find((project) => project.id === activeId)
  const activeProject: Project | null = active ? linkedProject || {
    id: active.id, title: active.title, client: '', type: 'Client request', status: 'Awaiting clarification',
    updatedAt: active.latest?.createdAt ?? '', completion: 0, color: '#cbd9e8', originalRequest: '', requirements: [], questions: [], deliverables: [],
  } : null
  const lastApprovalEvent = active?.items.slice().reverse().find((message) => message.messageType === 'approval_request' || message.messageType === 'approval_response')
  const approvalPending = role === 'client' && lastApprovalEvent?.messageType === 'approval_request' && linkedProject?.status === 'Ready for review'
  const decide = async (decision: 'approved' | 'changes_requested') => {
    if (!active) return
    setIsDeciding(true)
    try { await onDecideApproval(active.id, decision, decisionNote); setDecisionNote('') }
    catch (error) { onToast(error instanceof Error ? error.message : 'Unable to record your decision') }
    finally { setIsDeciding(false) }
  }
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!activeProject || !draft.trim()) return
    try { await onSend(activeProject, draft.trim()); setDraft('') }
    catch (error) { onToast(error instanceof Error ? error.message : 'Unable to send this message') }
  }
  return <div className="content-column"><section className="page-heading"><div><div className="section-kicker">Workspace / Messages</div><h1>{role === 'client' ? 'Messages' : 'Project conversations'}</h1><p className="lede">Keep project questions and decisions together in BriefReady.</p></div></section><div className="messages-layout"><section className="panel message-thread-list">{threads.map((thread) => <button key={thread.id} className={`message-thread-item ${thread.id === activeId ? 'active' : ''}`} onClick={() => setActiveId(thread.id)}><strong>{thread.title}</strong><span>{thread.latest?.senderName ?? 'No messages yet'}</span><p>{thread.latest?.body ?? 'Start the conversation.'}</p></button>)}{threads.length === 0 && <EmptyState text="No conversations yet. They appear once a project is shared." />}</section><section className="panel message-conversation">{active && activeProject ? <><header><div><div className="section-kicker">Project conversation</div><h2>{active.title}</h2></div></header><div className="conversation-history">{active.items.map((message) => <article key={message.id} className={`conversation-bubble ${message.senderId === actor.id ? 'mine' : ''}`}><div><strong>{message.senderName}</strong><span>{new Date(message.createdAt).toLocaleString()}</span></div><p>{message.body}</p></article>)}</div>{approvalPending && <section className="approval-decision"><strong>Review this brief</strong><p>The freelancer is waiting for your approval. Approve it or request changes.</p><textarea value={decisionNote} onChange={(event) => setDecisionNote(event.target.value)} placeholder="Optional note for the freelancer" rows={2} /><div><button type="button" className="outline-button small-button" disabled={isDeciding} onClick={() => void decide('changes_requested')}>Request changes</button><button type="button" className="primary-button small-button" disabled={isDeciding} onClick={() => void decide('approved')}><Check size={14} /> Approve brief</button></div></section>}<form className="conversation-compose" onSubmit={submit}><textarea value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Write a message…" rows={3} /><button className="primary-button" disabled={!draft.trim()}><Send size={15} /> Send</button></form></> : <EmptyState text="Choose a conversation to read and reply." />}</section></div></div>
}

function RequirementRow({ item, editing, onEdit, onSave, onDelete, onClassify }: { item: Requirement; editing: boolean; onEdit: () => void; onSave: (text: string) => void; onDelete: () => void; onClassify: (classification: RequirementClass) => void }) {
  const [draft, setDraft] = useState(item.text)
  const className = item.classification.toLowerCase()
  // No framer-motion "layout" here: it stopped the page from changing after switching tabs.
  return <motion.div className={`requirement-row requirement-${className}`}><div className="requirement-bar" /><div className="requirement-content">{editing ? <div className="edit-requirement"><input value={draft} onChange={(event) => setDraft(event.target.value)} autoFocus /><button className="mini-save" onClick={() => onSave(draft)}><Check size={14} /></button></div> : <div className="requirement-title"><strong>{item.text}</strong><button className="edit-button" onClick={onEdit}><Pencil size={13} /></button></div>}{item.sourceQuote && <div className="source-quote"><Tag size={12} /> “{item.sourceQuote}”</div>}<p>{item.detail}</p></div><div className="requirement-actions"><span className={`requirement-tag tag-${className}`}>{item.classification}</span><button className="dots-button"><ChevronDown size={14} /></button><div className="requirement-menu"><button onClick={() => onClassify('Confirmed')}>Confirmed</button><button onClick={() => onClassify('Ambiguous')}>Ambiguous</button><button onClick={() => onClassify('Missing')}>Missing</button><button onClick={() => onClassify('Suggested')}>Suggested</button></div><button className="delete-button" onClick={onDelete}><Trash2 size={14} /></button></div></motion.div>
}


function ClientStudio({ value, clientEmail, clientName, onChange, onDone }: { clientName: string; value: StudioDraft; clientEmail: string; onChange: (value: StudioDraft) => void; onDone: (project: Project, freelancerEmail: string) => void | Promise<void> }) {
  const [step, setStep] = useState(0)
  const [isSending, setIsSending] = useState(false)
  const steps = ['Project type', 'Overview', 'Structure', 'Direction', 'Features', 'Technology', 'Details', 'Review']
  const set = <K extends keyof StudioDraft>(key: K, next: StudioDraft[K]) => onChange({ ...value, [key]: next })
  const canNext = step === 0 ? Boolean(value.projectType) : step === 1 ? Boolean(value.projectName && value.purpose) : step === 6 ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.freelancerEmail.trim()) : true
  const sendRequest = async () => {
    const addRequirement = (text: string, classification: RequirementClass, detail: string): Requirement => ({ id: makeId('req'), text, classification, detail, approved: classification === 'Confirmed' })
    const requirements: Requirement[] = [
      addRequirement(value.purpose, 'Confirmed', 'Main purpose provided in Client Studio.'),
      ...(value.audience ? [addRequirement(`Intended audience: ${value.audience}`, 'Confirmed', 'Audience selected by the client.')] : []),
      ...value.pages.map((page) => addRequirement(`${page} page or view`, 'Confirmed', 'Selected by the client in Client Studio.')),
      ...value.features.map((feature) => addRequirement(`${feature} functionality`, 'Suggested', 'Selected as a capability preference; the freelancer should confirm its scope.')),
      ...(value.theme ? [addRequirement(`Visual direction: ${value.theme}`, 'Confirmed', 'Selected by the client.')] : []),
      addRequirement(`Visual mode: ${value.mode}; primary color: ${value.primaryColor}`, 'Confirmed', 'Visual preferences selected by the client.'),
      ...(value.frontend !== 'No preference' ? [addRequirement(`Frontend preference: ${value.frontend}`, 'Confirmed', 'Technical preference provided by the client for freelancer review.')] : []),
      ...(value.backend !== 'No preference' ? [addRequirement(`Backend preference: ${value.backend}`, 'Confirmed', 'Technical preference provided by the client for freelancer review.')] : []),
      addRequirement(`Content provided by ${value.contentOwner || 'an undecided owner'}`, value.contentOwner ? 'Confirmed' : 'Missing', value.contentOwner ? 'Content responsibility selected by the client.' : 'Content responsibility still needs a decision.'),
      addRequirement(`Expected deadline: ${value.deadline || 'Not decided'}`, value.deadline ? 'Confirmed' : 'Missing', value.deadline ? 'Timeline preference provided by the client.' : 'No target deadline was provided.'),
      addRequirement(`Budget range: ${value.budget || 'Not decided'}`, value.budget ? 'Confirmed' : 'Missing', value.budget ? 'Budget preference provided by the client.' : 'No budget range was provided.'),
      ...(value.notes ? [addRequirement(`Additional requirement: ${value.notes}`, 'Confirmed', 'Additional details provided by the client.')] : []),
    ]
    const project: Project = {
      id: makeId('studio'), title: value.projectName || 'Studio project', client: value.organization || clientName,
      type: value.projectType || 'Custom project', status: 'Draft', updatedAt: 'Just now', completion: 18,
      color: '#cbd9e8',
      originalRequest: [
        `Project type: ${value.projectType}`,
        `Project name: ${value.projectName}`,
        `Purpose: ${value.purpose}`,
        value.audience && `Audience: ${value.audience}`,
        value.description,
        value.pages.length ? `Pages or views: ${value.pages.join(', ')}` : '',
        value.theme && `Visual direction: ${value.theme}`,
        `Visual mode: ${value.mode}; primary color: ${value.primaryColor}`,
        value.features.length ? `Requested capabilities: ${value.features.join(', ')}` : '',
        value.frontend !== 'No preference' && `Frontend preference: ${value.frontend}`,
        value.backend !== 'No preference' && `Backend preference: ${value.backend}`,
        `Content owner: ${value.contentOwner || 'Not decided'}`,
        `Expected deadline: ${value.deadline || 'Not decided'}`,
        `Budget range: ${value.budget || 'Not decided'}`,
        value.notes && `Additional requirements: ${value.notes}`,
      ].filter(Boolean).join('\n\n'),
      requirements, questions: [], deliverables: ['Client requirements from Client Studio'], clientPhone: value.clientPhone,
    }
    setIsSending(true)
    try { await onDone(project, value.freelancerEmail) } finally { setIsSending(false) }
  }
  return <div className="content-column studio-column"><section className="page-heading"><div><div className="section-kicker"><span className="sparkle-label"><WandSparkles size={12} /> Client Studio</span></div><h1>Shape the work, your way.</h1><p className="lede">A guided space for getting your ideas out of your head and into a brief.</p></div><span className="autosave"><Check size={14} /> Autosaved</span></section><div className="studio-progress"><div className="progress-line"><span style={{ width: `${(step / (steps.length - 1)) * 100}%` }} /></div>{steps.map((item, index) => <button className={index <= step ? 'active' : ''} key={item} onClick={() => index < step && setStep(index)}><span>{index < step ? <Check size={13} /> : index + 1}</span><small>{item}</small></button>)}</div><AnimatePresence mode="wait"><motion.section key={step} className="panel studio-panel" initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -14 }} transition={{ duration: .25 }}>{step === 0 && <StudioType value={value.projectType} onChange={(next) => set('projectType', next)} />}{step === 1 && <StudioOverview value={value} set={set} />}{step === 2 && <StudioOptions title="What should be part of the experience?" description="Select the pages or views that feel important. You can add detail later." options={studioPages} selected={value.pages} onChange={(next) => set('pages', next)} />}{step === 3 && <StudioDirection value={value} set={set} />}{step === 4 && <StudioOptions title="What should it help people do?" description="Select capabilities, not technical solutions. We’ll keep implementation open for review." options={studioFeatures} selected={value.features} onChange={(next) => set('features', next)} />}{step === 5 && <StudioTech value={value} set={set} />}{step === 6 && <StudioDetails value={value} clientEmail={clientEmail} set={set} />}{step === 7 && <StudioReview value={value} clientEmail={clientEmail} steps={steps} onEdit={setStep} />}</motion.section></AnimatePresence><div className="studio-footer"><button className="quiet-button" onClick={() => step === 0 ? undefined : setStep(step - 1)} disabled={step === 0}><ChevronLeft size={16} /> Previous</button><span>Step {step + 1} of {steps.length}</span>{step < steps.length - 1 ? <button className="primary-button" disabled={!canNext} onClick={() => setStep(step + 1)}>Continue <ChevronRight size={16} /></button> : <button className="primary-button" disabled={isSending} onClick={sendRequest}>{isSending ? <><UiverseLoader compact /> Sending…</> : <><Send size={16} /> Send to freelancer</>}</button>}</div></div>
}

function StudioType({ value, onChange }: { value: string; onChange: (value: string) => void }) { return <div className="studio-step"><div className="studio-step-heading"><div className="step-number">01</div><div><h2>What are you making?</h2><p>Choose a starting point. Your answers will shape the questions that follow.</p></div></div><div className="type-grid">{studioTypes.map((type) => { const Icon = studioTypeIcons[type] ?? Puzzle; return <button className={value === type ? 'selected' : ''} key={type} onClick={() => onChange(type)}>{studioTypeImages[type] ? <img className="type-image" src={`/images/${studioTypeImages[type]}.png`} alt="" /> : <span className="type-icon" aria-hidden="true"><Icon size={26} /></span>} <strong>{type}</strong>{value === type && <CheckCircle2 size={17} />}</button> })}</div></div> }
function StudioOverview({ value, set }: { value: StudioDraft; set: <K extends keyof StudioDraft>(key: K, value: StudioDraft[K]) => void }) { return <div className="studio-step"><div className="studio-step-heading"><div className="step-number">02</div><div><h2>Start with the why.</h2><p>A little context gives every later choice more meaning.</p></div></div><div className="studio-fields"><Field label="Project name" placeholder="e.g. Northline Studio" value={value.projectName} onChange={(next) => set('projectName', next)} /><Field label="Business or organization" placeholder="e.g. Northline Goods" value={value.organization} onChange={(next) => set('organization', next)} /><Field label="Main purpose" placeholder="What should this help people do?" value={value.purpose} onChange={(next) => set('purpose', next)} /><Field label="Target audience" placeholder="Who is this for?" value={value.audience} onChange={(next) => set('audience', next)} /><label className="field-label full-span">Project description<textarea className="small-textarea" value={value.description} onChange={(event) => set('description', event.target.value)} placeholder="Describe the idea in your own words..." /></label></div></div> }
function StudioOptions({ title, description, options, selected, onChange }: { title: string; description: string; options: string[]; selected: string[]; onChange: (next: string[]) => void }) { const toggle = (option: string) => onChange(selected.includes(option) ? selected.filter((item) => item !== option) : [...selected, option]); return <div className="studio-step"><div className="studio-step-heading"><div className="step-number">03</div><div><h2>{title}</h2><p>{description}</p></div></div><div className="option-grid">{options.map((option) => <button key={option} className={selected.includes(option) ? 'selected' : ''} onClick={() => toggle(option)}><span className="option-check">{selected.includes(option) && <Check size={13} />}</span><strong>{option}</strong></button>)}</div><button className="undecided-button" onClick={() => onChange([])}><CircleHelp size={15} /> I’m not sure yet</button></div> }
function StudioDirection({ value, set }: { value: StudioDraft; set: <K extends keyof StudioDraft>(key: K, value: StudioDraft[K]) => void }) { const themes = ['Minimal', 'Modern', 'Editorial', 'Playful', 'Elegant', 'Futuristic']; return <div className="studio-step"><div className="studio-step-heading"><div className="step-number">04</div><div><h2>How should it feel?</h2><p>Choose a direction. This is a preference, not a locked design decision.</p></div></div><div className="theme-grid">{themes.map((theme) => <button className={value.theme === theme ? 'selected' : ''} key={theme} onClick={() => set('theme', theme)}><span className={`theme-preview theme-${theme.toLowerCase()}`} aria-hidden="true"><i /><b>Aa</b><s /><em>Button</em><u /></span><strong>{theme}</strong></button>)}</div><div className="mode-row"><div><label className="field-label">Color mode</label><div className="segmented">{['Light', 'Dark', 'System'].map((mode) => <button className={value.mode === mode ? 'selected' : ''} key={mode} onClick={() => set('mode', mode)}>{mode}</button>)}</div></div><div><label className="field-label">Primary color</label><div className="color-row"><button className="color-choice coral" onClick={() => set('primaryColor', '#d85d38')} /><button className="color-choice navy" onClick={() => set('primaryColor', '#24425b')} /><button className="color-choice green" onClick={() => set('primaryColor', '#718b69')} /><span>{value.primaryColor}</span></div></div></div></div> }
function StudioTech({ value, set }: { value: StudioDraft; set: <K extends keyof StudioDraft>(key: K, value: StudioDraft[K]) => void }) { return <div className="studio-step"><div className="studio-step-heading"><div className="step-number">06</div><div><h2>Any technology preferences?</h2><p>These are preferences for your freelancer to review, never guarantees.</p></div></div><div className="tech-fields"><SelectField label="Frontend" value={value.frontend} options={['No preference', 'React', 'Vue', 'HTML, CSS & JavaScript']} onChange={(next) => set('frontend', next)} /><SelectField label="Backend" value={value.backend} options={['No preference', 'Node.js', 'Python', 'PHP']} onChange={(next) => set('backend', next)} /></div></div> }
function StudioDetails({ value, clientEmail, set }: { value: StudioDraft; clientEmail: string; set: <K extends keyof StudioDraft>(key: K, value: StudioDraft[K]) => void }) { return <div className="studio-step"><div className="studio-step-heading"><div className="step-number">07</div><div><h2>What else should we know?</h2><p>These details help shape scope, handoff, and expectations without locking technical decisions too early.</p></div></div><div className="studio-fields"><SelectField label="Who provides the content?" value={value.contentOwner || 'Not decided'} options={['Not decided', 'Client', 'Freelancer', 'Shared responsibility']} onChange={(next) => set('contentOwner', next === 'Not decided' ? '' : next)} /><Field label="Expected deadline" placeholder="e.g. March 15, 2027 or Not decided" value={value.deadline} onChange={(next) => set('deadline', next)} /><label className="field-label">Your reply email<input value={clientEmail} readOnly /></label><Field label="Freelancer email" placeholder="freelancer@example.com" value={value.freelancerEmail} onChange={(next) => set('freelancerEmail', next)} /><Field label="Your phone number" placeholder="e.g. +1 555 012 3456" value={value.clientPhone} onChange={(next) => set('clientPhone', next)} /><Field label="Budget range" placeholder="e.g. ₹50,000–₹80,000 or Not decided" value={value.budget} onChange={(next) => set('budget', next)} /><label className="field-label full-span">Additional requirements<textarea className="small-textarea" value={value.notes} onChange={(event) => set('notes', event.target.value)} placeholder="Anything specific you want the freelancer to know..." /></label></div></div> }
function SelectField({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (value: string) => void }) { return <label className="field-label">{label}<div className="select-wrap"><select value={value} onChange={(event) => onChange(event.target.value)}>{options.map((option) => <option key={option}>{option}</option>)}</select><ChevronDown size={15} /></div></label> }
function StudioReview({ value, clientEmail, steps, onEdit }: { value: StudioDraft; clientEmail: string; steps: string[]; onEdit: (index: number) => void }) { const rows = [['Project', value.projectName || 'Not decided'], ['Type', value.projectType || 'Not decided'], ['Purpose', value.purpose || 'Not decided'], ['Pages', value.pages.length ? value.pages.join(', ') : 'Not decided'], ['Direction', value.theme || 'Not decided'], ['Features', value.features.length ? value.features.join(', ') : 'Not decided'], ['Technology', `${value.frontend} / ${value.backend}`], ['Content', value.contentOwner || 'Not decided'], ['Deadline', value.deadline || 'Not decided'], ['Budget', value.budget || 'Not decided'], ['Freelancer email', value.freelancerEmail || 'Not provided'], ['Reply email', clientEmail], ['Your phone', value.clientPhone || 'Not provided'], ['Additional requirements', value.notes || 'None']]; return <div className="studio-step"><div className="studio-step-heading"><div className="step-number">08</div><div><h2>Review your direction.</h2><p>Here’s the shape of the project before we turn it into a brief.</p></div></div><div className="review-list">{rows.map(([label, text], index) => <div key={label}><span>{label}</span><strong>{text}</strong><button onClick={() => onEdit(Math.min(index, steps.length - 2))}><Pencil size={14} /></button></div>)}</div><div className="review-note"><Sparkles size={17} /><p><strong>Your brief will keep the distinction clear.</strong><br />Client selections, open decisions, and freelancer recommendations will live in separate lanes.</p></div></div> }
function EmptyState({ text }: { text: string }) { return <div className="empty-state"><CircleHelp size={22} /><p>{text}</p></div> }

export default App
