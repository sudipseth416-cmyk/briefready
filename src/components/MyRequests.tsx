import { useState } from 'react'
import { ArrowLeft, Check, Plus, Send } from 'lucide-react'
import type { Project, ProjectMessage } from '../types'
import { formatWhen } from '../lib/format'
import { PdfButton, WhatChanged } from './BriefExtras'

const groups = ['Confirmed', 'Ambiguous', 'Missing', 'Suggested'] as const

function statusText(project: Project, hasDraft: boolean) {
  if (!project.shared) return 'Not sent to a freelancer'
  if (project.status === 'Approved') return 'Approved'
  if (project.status === 'Ready for review') return 'Waiting for your approval'
  return hasDraft ? 'Draft received' : 'Waiting for the freelancer'
}

// The client's home page: everything they sent, and the drafts sent back.
export default function MyRequests({ projects, messages, loading, selectedId, onSelect, onNew, onMessages, onReply, onDecide, onToast }: {
  projects: Project[]
  messages: ProjectMessage[]
  loading: boolean
  selectedId: string | null
  onSelect: (id: string | null) => void
  onNew: () => void
  onMessages: () => void
  onReply: (project: Project, body: string) => Promise<void>
  onDecide: (projectId: string, decision: 'approved' | 'changes_requested', note: string) => Promise<void>
  onToast: (message: string) => void
}) {
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const latestDraft = (id: string) => [...messages].reverse().find((message) => message.projectId === id && message.draft)
  const project = projects.find((item) => item.id === selectedId)

  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    try { await action(); setNote('') }
    catch (error) { onToast(error instanceof Error ? error.message : 'Something went wrong') }
    finally { setBusy(false) }
  }

  if (!project) {
    return (
      <div className="content-column">
        <section className="page-heading">
          <div>
            <div className="section-kicker">Workspace / My requests</div>
            <h1>My requests</h1>
            <p className="lede">Follow what you sent and review the drafts from your freelancer.</p>
          </div>
          <button className="primary-button" onClick={onNew}><Plus size={17} /> New request</button>
        </section>
        <section className="panel projects-table">
          {projects.map((item) => (
            <button key={item.id} className="request-row" onClick={() => onSelect(item.id)}>
              <span><strong>{item.title}</strong><small>{item.type} · {formatWhen(item.updatedAt)}</small></span>
              <span className="pill pill-muted">{statusText(item, Boolean(latestDraft(item.id)))}</span>
            </button>
          ))}
          {!projects.length && <p className="request-empty">{loading ? 'Loading your requests…' : 'No requests yet. Create one in Client Studio.'}</p>}
        </section>
      </div>
    )
  }

  const message = latestDraft(project.id)
  const draft = message?.draft
  const previous = messages.filter((item) => item.projectId === project.id && item.draft).slice(-2, -1)[0]?.draft
  const approval = [...messages].reverse().find((item) => item.projectId === project.id && item.messageType === 'approval_response')
  const awaiting = project.status === 'Ready for review'

  return (
    <div className="content-column narrow-column">
      <button className="back-link" onClick={() => onSelect(null)}><ArrowLeft size={16} /> All requests</button>
      <section className="page-heading">
        <div>
          <div className="section-kicker">{statusText(project, Boolean(draft))}</div>
          <h1>{project.title}</h1>
        </div>
        <button className="outline-button" onClick={onMessages}><Send size={15} /> Messages</button>
      </section>

      {project.status === 'Approved' && draft && approval && (
        <div className="request-actions"><PdfButton title={project.title} draft={draft} approvedAt={approval.createdAt} onError={onToast} /></div>
      )}
      {draft && previous && <WhatChanged before={previous} after={draft} />}

      {draft && message ? (
        <section className="panel request-panel">
          <h3>{project.status === 'Approved' ? 'Approved brief' : 'Draft from your freelancer'}</h3>
          <p className="request-meta">Sent by {message.senderName}, {formatWhen(message.createdAt)}</p>
          {groups.map((group) => {
            const items = draft.requirements.filter((item) => item.classification === group)
            return items.length > 0 && (
              <div key={group}>
                <h4>{group === 'Ambiguous' ? 'Needs clarity' : group}</h4>
                <ul>{items.map((item, index) => <li key={index}><strong>{item.text}</strong><p>{item.detail}</p></li>)}</ul>
              </div>
            )
          })}
          {draft.questions.length > 0 && <div><h4>Questions for you</h4><ul>{draft.questions.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}
          {draft.deliverables.length > 0 && <div><h4>Deliverables</h4><ul>{draft.deliverables.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}
        </section>
      ) : (
        <section className="panel request-panel"><p>Your freelancer has not sent a draft yet.</p></section>
      )}

      {project.status !== 'Approved' && (draft || awaiting) && (
        <section className="panel request-panel">
          <h3>{awaiting ? 'Approve this brief?' : 'What do you think?'}</h3>
          <textarea className="small-textarea" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Note for your freelancer (needed when asking for changes)" />
          <div className="request-actions">
            <button className="outline-button" disabled={busy || !note.trim()} onClick={() => void run(() => awaiting ? onDecide(project.id, 'changes_requested', note) : onReply(project, `Please change this:\n${note.trim()}`))}>Ask for changes</button>
            <button className="primary-button" disabled={busy} onClick={() => void run(() => awaiting ? onDecide(project.id, 'approved', note) : onReply(project, `I like this draft. Please request my approval.${note.trim() ? `\n${note.trim()}` : ''}`))}><Check size={15} /> {awaiting ? 'Approve brief' : 'I like this draft'}</button>
          </div>
        </section>
      )}

      <section className="panel request-panel">
        <h3>Your original request</h3>
        <p style={{ whiteSpace: 'pre-line' }}>{project.originalRequest}</p>
      </section>
    </div>
  )
}
