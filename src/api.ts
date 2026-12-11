import type { AuthUser } from '@supabase/supabase-js'
import type { Project, Requirement } from './types'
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
    .select('*, requirements(*)')
    .order('updated_at', { ascending: false })
  throwIfError(error)
  return { projects: (data || []).map(projectFromRow) }
}

function projectFromRow(row: Record<string, unknown>): Project {
  const rows = (row.requirements || []) as Array<Record<string, unknown>>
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

export async function updateProject(project: Project): Promise<{ project: Project }> {
  const client = getSupabase()
  const { data, error } = await client.from('projects').update(projectRow(project)).eq('id', project.id).select('id').maybeSingle()
  throwIfError(error)
  if (!data) throw new Error('Project not found or you do not have access to it.')

  const { error: deleteError } = await client.from('requirements').delete().eq('project_id', project.id)
  throwIfError(deleteError)
  const requirements = requirementRows(project)
  if (requirements.length) {
    const { error: insertError } = await client.from('requirements').insert(requirements)
    throwIfError(insertError)
  }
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
