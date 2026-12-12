import type { AuthUser } from '@supabase/supabase-js'
import type { Project, ProjectMessage, Requirement } from './types'
import { getSupabase } from './supabase'

export interface ApiUser {
  id: string
  name: string
  email: string
  role: 'freelancer' | 'client'
}

export interface AuthSession {
  token: string
  user: ApiUser
}

export class EmailVerificationPending extends Error {
  constructor() {
    super('Account created. Check your email and click the verification link before signing in.')
    this.name = 'EmailVerificationPending'
  }
}

export interface AnalysisData {
  confirmedRequirements: Array<{ text: string; sourceQuote?: string | null; detail: string }>
  ambiguousRequirements: Array<{ text: string; sourceQuote?: string | null; detail: string }>
  missingInformation: Array<{ text: string; detail: string }>
  suggestions: Array<{ text: string; detail: string }>
  clarificationQuestions: string[]
  deliverables: string[]
}

export interface AnalysisResponse {
  mode: 'gemini' | 'openai' | 'demo'
  data: AnalysisData
}

export function asApiUser(user: AuthUser): ApiUser {
  return {
    id: user.id,
    name: user.user_metadata?.name || user.email?.split('@')[0] || 'BriefReady user',
    email: user.email || '',
    role: user.user_metadata?.role === 'client' ? 'client' : 'freelancer',
  }
}

function throwIfError(error: { message: string } | null) {
  if (error) throw new Error(error.message)
}

export async function login(email: string, password: string): Promise<AuthSession> {
  const { data, error } = await getSupabase().auth.signInWithPassword({ email: email.trim(), password })
  throwIfError(error)
  if (!data.session || !data.user) throw new Error('Sign in requires a verified email. Check your inbox for the confirmation link.')
  return { token: data.session.access_token, user: asApiUser(data.user) }
}

export async function register(name: string, email: string, password: string, role: ApiUser['role']): Promise<AuthSession> {
  const { data, error } = await getSupabase().auth.signUp({
    email: email.trim(),
    password,
    options: {
      data: { name: name.trim(), role },
      emailRedirectTo: `${window.location.origin}/`,
    },
  })
  throwIfError(error)
  if (!data.user) throw new Error('Unable to create the account.')
  if (!data.session) throw new EmailVerificationPending()
  return { token: data.session.access_token, user: asApiUser(data.user) }
}

export async function requestPasswordReset(email: string) {
  const { error } = await getSupabase().auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${window.location.origin}/?reset-password`,
  })
  throwIfError(error)
}

export async function updatePassword(password: string) {
  const { error } = await getSupabase().auth.updateUser({ password })
  throwIfError(error)
}

export async function listProjects(): Promise<{ projects: Project[] }> {
  const { data, error } = await getSupabase()
    .from('projects')
    .select('*, requirements(*), project_shares(client_email, client_phone)')
    .order('updated_at', { ascending: false })
  throwIfError(error)
  return { projects: (data || []).map(projectFromRow) }
}

export async function shareProjectWithFreelancer(projectId: string, freelancerEmail: string, clientEmail: string, clientPhone: string) {
  const { error } = await getSupabase().from('project_shares').insert({
    project_id: projectId,
    freelancer_email: freelancerEmail.trim().toLowerCase(),
    client_email: clientEmail.trim().toLowerCase(),
    client_phone: clientPhone.trim() || null,
  })
  throwIfError(error)
}

export async function emailProjectInvitation(token: string, freelancerEmail: string, project: Project, clientEmail: string, clientPhone: string) {
  const response = await fetch(`${apiBase}/project-invitations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      freelancerEmail,
      clientEmail,
      clientPhone,
      projectTitle: project.title,
      originalRequest: project.originalRequest,
      requirements: project.requirements.map(({ classification, text }) => ({ classification, text })),
    }),
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(payload.error || 'Brief shared, but the email notification could not be sent.')
}

export async function listProjectMessages(): Promise<ProjectMessage[]> {
  const { data, error } = await getSupabase()
    .from('project_messages')
    .select('id, project_id, project_title, sender_id, sender_name, sender_email, sender_role, message_type, body, created_at, draft')
    .order('created_at', { ascending: true })
  throwIfError(error)
  return (data || []).map((row) => ({
    id: String(row.id),
    projectId: String(row.project_id),
    projectTitle: String(row.project_title),
    senderId: String(row.sender_id),
    senderName: String(row.sender_name),
    senderEmail: String(row.sender_email),
    senderRole: row.sender_role as ProjectMessage['senderRole'],
    messageType: row.message_type as ProjectMessage['messageType'],
    body: String(row.body),
    createdAt: String(row.created_at),
    draft: (row.draft as ProjectMessage['draft']) || undefined,
  }))
}

export async function sendProjectMessage(project: Project, sender: ApiUser, body: string, messageType: ProjectMessage['messageType'] = 'message') {
  const { error } = await getSupabase().from('project_messages').insert({
    project_id: project.id,
    project_title: project.title,
    sender_id: sender.id,
    sender_name: sender.name,
    sender_email: sender.email,
    sender_role: sender.role,
    message_type: messageType,
    body: body.trim(),
  })
  throwIfError(error)
}

export async function shareProjectDraft(projectId: string) {
  const { error } = await getSupabase().rpc('share_project_draft', { target_project_id: projectId })
  throwIfError(error)
}

export async function saveDeliverables(projectId: string, done: string[]) {
  const { data, error } = await getSupabase().from('projects').update({ deliverables_done: done, updated_at: new Date().toISOString() }).eq('id', projectId).select('id').maybeSingle()
  throwIfError(error)
  if (!data) throw new Error('Unable to save the checklist.')
}

export async function requestProjectApproval(projectId: string, note = '') {
  const { error } = await getSupabase().rpc('request_project_approval', { target_project_id: projectId, note })
  throwIfError(error)
}

export async function respondToProjectApproval(projectId: string, decision: 'approved' | 'changes_requested', note = '') {
  const { error } = await getSupabase().rpc('respond_to_project_approval', { target_project_id: projectId, decision, note })
  throwIfError(error)
}

export async function emailClientReply(token: string, project: Project, body: string) {
  const response = await fetch(`${apiBase}/project-replies`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ clientEmail: project.clientEmail, projectTitle: project.title, message: body.trim() }),
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(payload.error || 'Unable to email the client')
}

function projectFromRow(row: Record<string, unknown>): Project {
  const rows = (row.requirements || []) as Array<Record<string, unknown>>
  const shares = row.project_shares as Record<string, unknown> | Array<Record<string, unknown>> | null | undefined
  const share = Array.isArray(shares) ? shares[0] : shares
  return {
    id: String(row.id),
    title: String(row.title),
    client: String(row.client),
    type: String(row.type),
    status: row.status as Project['status'],
    updatedAt: String(row.updated_at),
    completion: Number(row.completion),
    color: String(row.color),
    originalRequest: String(row.original_request),
    questions: Array.isArray(row.questions) ? row.questions as string[] : [],
    deliverables: Array.isArray(row.deliverables) ? row.deliverables as string[] : [],
    clientEmail: share?.client_email ? String(share.client_email) : undefined,
    clientPhone: share?.client_phone ? String(share.client_phone) : undefined,
    shared: Boolean(share),
    deliverablesDone: Array.isArray(row.deliverables_done) ? row.deliverables_done as string[] : [],
    requirements: rows.map((item) => ({
      id: String(item.id),
      text: String(item.text),
      classification: item.classification as Requirement['classification'],
      sourceQuote: item.source_quote ? String(item.source_quote) : undefined,
      detail: String(item.detail),
      approved: Boolean(item.approved),
    })),
  }
}

function projectRow(project: Project) {
  return {
    id: project.id,
    title: project.title,
    client: project.client,
    type: project.type,
    status: project.status,
    updated_at: new Date().toISOString(),
    completion: project.completion,
    color: project.color,
    original_request: project.originalRequest,
    questions: project.questions,
    deliverables: project.deliverables,
  }
}

function requirementRows(project: Project) {
  return project.requirements.map((item) => ({
    id: item.id,
    project_id: project.id,
    text: item.text,
    classification: item.classification,
    source_quote: item.sourceQuote || null,
    detail: item.detail,
    approved: item.approved,
  }))
}

export async function createProject(project: Project, ownerId: string): Promise<{ project: Project }> {
  const client = getSupabase()
  const { error: projectError } = await client.from('projects').insert({ ...projectRow(project), owner_id: ownerId })
  throwIfError(projectError)

  const requirements = requirementRows(project)
  if (requirements.length) {
    const { error } = await client.from('requirements').insert(requirements)
    if (error) {
      await client.from('projects').delete().eq('id', project.id)
      throw new Error(error.message)
    }
  }
  return { project }
}

// One database call, so the project and its requirements are saved together or not at all.
export async function updateProject(project: Project): Promise<{ project: Project }> {
  const { error } = await getSupabase().rpc('save_project', { project: projectRow(project), items: requirementRows(project) })
  throwIfError(error)
  return { project }
}

const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:4000/api'

export async function analyzeProject(token: string, originalRequest: string): Promise<AnalysisResponse> {
  const response = await fetch(`${apiBase}/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ request: originalRequest }),
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(payload.error || 'Analysis request failed')
  return payload as AnalysisResponse
}
