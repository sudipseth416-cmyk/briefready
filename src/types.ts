export type ProjectStatus = 'Draft' | 'Awaiting clarification' | 'Ready for review' | 'Approved'
export type RequirementClass = 'Confirmed' | 'Ambiguous' | 'Missing' | 'Suggested'

export interface Requirement {
  id: string
  text: string
  classification: RequirementClass
  sourceQuote?: string
  detail: string
  approved: boolean
}

export interface Project {
  id: string
  title: string
  client: string
  type: string
  status: ProjectStatus
  updatedAt: string
  completion: number
  color: string
  originalRequest: string
  requirements: Requirement[]
  questions: string[]
  deliverables: string[]
  clientEmail?: string
  clientPhone?: string
  shared?: boolean
  deliverablesDone?: string[]
}

export interface ProjectDraft {
  title: string
  requirements: Array<{ text: string; classification: RequirementClass; detail: string }>
  questions: string[]
  deliverables: string[]
}

export interface StudioDraft {
  projectType: string
  projectName: string
  organization: string
  purpose: string
  audience: string
  description: string
  pages: string[]
  theme: string
  mode: string
  primaryColor: string
  features: string[]
  frontend: string
  backend: string
  contentOwner: string
  deadline: string
  budget: string
  notes: string
  freelancerEmail: string
  clientPhone: string
}

export interface ProjectMessage {
  id: string
  projectId: string
  projectTitle: string
  senderId: string
  senderName: string
  senderEmail: string
  senderRole: 'freelancer' | 'client'
  messageType: 'message' | 'draft' | 'approval_request' | 'approval_response'
  body: string
  draft?: ProjectDraft
  createdAt: string
}
