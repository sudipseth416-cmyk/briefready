import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { KanbanBoard } from './ui/kanban-board'
import type { Accent, KanbanColumn } from './ui/kanban-board'
import type { Project, ProjectStatus } from '../types'

const statuses: Array<{ name: ProjectStatus; accent: Accent }> = [
  { name: 'Draft', accent: 'slate' },
  { name: 'Awaiting clarification', accent: 'amber' },
  { name: 'Ready for review', accent: 'blue' },
  { name: 'Approved', accent: 'emerald' },
]

export default function ProjectsBoard({ projects, onUpdate, onBlocked, onOpen, children }: {
  onBlocked: () => void
  onOpen: (project: Project) => void
  projects: Project[]
  onUpdate: (project: Project) => void
  children: ReactNode // the existing list view
}) {
  // List rows open the actual project. Start here so a click on Projects does
  // not land users on draggable cards that look like navigation targets.
  const [layout, setLayout] = useState<'Board' | 'List'>('List')
  const [resetKey, setResetKey] = useState(0) // puts a refused card back

  // Memoised so the board is only reset when the projects really change
  const columns: KanbanColumn[] = useMemo(() => statuses.map(({ name, accent }) => ({
    id: name,
    name,
    accent,
    tasks: projects.filter((project) => project.status === name).map((project) => ({
      id: project.id,
      title: project.title,
      note: project.client,
      category: project.type,
      icon: 'web' as const,
      progress: project.completion,
    })),
  })), [projects])

  const handleChange = (next: KanbanColumn[]) => {
    for (const column of next) {
      for (const task of column.tasks) {
        const project = projects.find((item) => item.id === task.id)
        if (project && project.status !== column.id) {
          const status = column.id as ProjectStatus
          const restricted = (value: ProjectStatus) => value === 'Ready for review' || value === 'Approved'
          if (project.shared && (restricted(project.status) || restricted(status))) {
            setTimeout(() => { setResetKey((key) => key + 1); onBlocked() }, 0)
            continue
          }
          // Deferred because the board calls onChange in the middle of its own update
          setTimeout(() => onUpdate({
            ...project,
            status,
            completion: status === 'Approved' ? 100 : project.completion,
            updatedAt: 'Just now',
          }), 0)
        }
      }
    }
  }

  // A click (press and release without moving) opens the project; a drag moves the card.
  const openOnClick = (event: React.PointerEvent) => {
    const id = (event.target as HTMLElement).closest('[data-kanban-card]')?.getAttribute('data-kanban-card')
    const project = projects.find((item) => item.id === id)
    if (!project || event.button !== 0) return
    const { clientX, clientY } = event
    window.addEventListener('pointerup', (up) => {
      if (Math.hypot(up.clientX - clientX, up.clientY - clientY) < 5) onOpen(project)
    }, { once: true })
  }

  return (
    <>
      <div className="content-column" style={{ paddingBottom: 0, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        {(['Board', 'List'] as const).map((item) => (
          <button key={item} className={layout === item ? 'primary-button' : 'outline-button'} onClick={() => setLayout(item)}>{item}</button>
        ))}
      </div>
      {layout === 'List' ? children : (
        <div className="content-column kanban-wrap" onPointerDownCapture={openOnClick}>
          <h1>Project board</h1>
          <p className="lede" style={{ marginBottom: 24 }}>Click a card to open it, or drag it to change its status.</p>
          <KanbanBoard key={resetKey} columns={columns} onChange={handleChange} />
        </div>
      )}
    </>
  )
}
