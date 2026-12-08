import type { Project, StudioDraft } from './types'

const projectKey = 'briefready.projects.v1'
const studioKey = 'briefready.studio.v1'

export function loadProjects(fallback: Project[]): Project[] {
  try {
    const saved = localStorage.getItem(projectKey)
    return saved ? JSON.parse(saved) as Project[] : fallback
  } catch {
    return fallback
  }
}

export function saveProjects(projects: Project[]) {
  localStorage.setItem(projectKey, JSON.stringify(projects))
}

export function loadStudio(fallback: StudioDraft): StudioDraft {
  try {
    const saved = localStorage.getItem(studioKey)
    return saved ? { ...fallback, ...JSON.parse(saved) } : fallback
  } catch {
    return fallback
  }
}

export function saveStudio(studio: StudioDraft) {
  localStorage.setItem(studioKey, JSON.stringify(studio))
}
