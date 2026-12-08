import type { Project } from './types'

const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:4000/api'

export interface ApiUser {
  id: string
  name: string
  email: string
  role: 'freelancer' | 'client'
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

async function request<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const response = await fetch(`${apiBase}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers },
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(payload.error || 'Request failed')
  return payload as T
}

export async function login(email: string, password: string) { return request<{ user: ApiUser; token: string }>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }) }
export async function register(name: string, email: string, password: string, role: ApiUser['role']) { return request<{ user: ApiUser; token: string }>('/auth/register', { method: 'POST', body: JSON.stringify({ name, email, password, role }) }) }
export async function listProjects(token: string) { return request<{ projects: Project[] }>('/projects', {}, token) }
export async function createProject(token: string, project: Project) { return request<{ project: Project }>('/projects', { method: 'POST', body: JSON.stringify(project) }, token) }
export async function updateProject(token: string, project: Project) { return request<{ project: Project }>(`/projects/${project.id}`, { method: 'PUT', body: JSON.stringify(project) }, token) }
export async function analyzeProject(token: string, originalRequest: string) { return request<AnalysisResponse>('/analyze', { method: 'POST', body: JSON.stringify({ request: originalRequest }) }, token) }
