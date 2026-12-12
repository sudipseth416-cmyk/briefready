// Saved projects store an ISO date; demo data uses text such as "Just now".
export function formatWhen(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T/.test(value)) return value
  return new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

export function timeOf(value: string) {
  const time = Date.parse(value)
  if (!Number.isNaN(time) && /^\d{4}-/.test(value)) return time
  return value === 'Just now' ? Date.now() : 0
}
