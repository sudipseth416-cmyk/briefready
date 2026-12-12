import { CircleCheck, FileCheck2, FilePlus2, FolderKanban, LayoutDashboard, MessageCircleQuestion, Send, Settings2, WandSparkles } from 'lucide-react'
import { CommandPalette } from './ui/command-palette'
import type { CommandItem } from './ui/command-palette'
import type { Project } from '../types'
import type { ApiUser } from '../api'
import { formatWhen } from '../lib/format'

type Page = 'My requests' | 'Messages' | 'Settings' | 'Overview' | 'Projects' | 'Clarifications' | 'Approvals' | 'New brief' | 'Client Studio'

const pages: Array<{ name: Page; icon: typeof FilePlus2; text: string }> = [
  { name: 'My requests', icon: FolderKanban, text: 'What you sent and the drafts you received' },
  { name: 'Messages', icon: Send, text: 'Project conversations' },
  { name: 'Settings', icon: Settings2, text: 'Name and password' },
  { name: 'Overview', icon: LayoutDashboard, text: 'Your workspace at a glance' },
  { name: 'Projects', icon: FolderKanban, text: 'Board and list of all work' },
  { name: 'Clarifications', icon: MessageCircleQuestion, text: 'Questions to resolve' },
  { name: 'Approvals', icon: CircleCheck, text: 'Briefs ready for a decision' },
  { name: 'New brief', icon: FilePlus2, text: 'Turn a request into a brief' },
  { name: 'Client Studio', icon: WandSparkles, text: 'Build a brief step by step' },
]

export default function AppSearch({ projects, onView, onOpen, role }: {
  projects: Project[]
  onView: (page: Page) => void
  onOpen: (project: Project) => void
  role: ApiUser['role']
}) {
  const visiblePages = pages.filter(({ name }) => role === 'client'
    ? ['My requests', 'Messages', 'Client Studio', 'Settings'].includes(name)
    : name !== 'Client Studio' && name !== 'My requests')
  const items: CommandItem[] = [
    ...visiblePages.map(({ name, icon: Icon, text }) => ({
      id: name, group: 'Go to', title: name, subtitle: text,
      icon: <Icon className="size-4" />, onSelect: () => onView(name),
    })),
    ...projects.map((project) => ({
      id: project.id, group: 'Projects', title: project.title,
      subtitle: `${project.client} · ${project.status}`,
      icon: <FileCheck2 className="size-4" />,
      preview: {
        description: project.originalRequest,
        details: [['Status', project.status], ['Updated', formatWhen(project.updatedAt)]] as [string, string][],
      },
      onSelect: () => onOpen(project),
    })),
  ]

  return <CommandPalette items={items} triggerLabel="Search anything" />
}
