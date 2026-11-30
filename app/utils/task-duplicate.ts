import type { Task } from '#shared/workspace'

function titleParts(title: string) {
  const text = title.normalize('NFKC').toLowerCase().trim()
  const compact = (s: string) => s.replace(/[\s\p{P}]+/gu, '')
  // Product codes, dates and version numbers may distinguish work, but their
  // length must never dominate the similarity score for the actual task.
  const codes: string[] = []
  const action = text.replace(/[a-z\d]+(?:[-_.][a-z\d]+)*/g, token => {
    if (!/\d/.test(token)) return token
    codes.push(compact(token))
    return ''
  })
  return { full: compact(text), action: compact(action), codes: codes.join('|') }
}

function similarity(left: ReturnType<typeof titleParts>, right: ReturnType<typeof titleParts>) {
  if (!left.full || !right.full) return 0
  if (left.full === right.full) return 1
  if (left.codes !== right.codes) return 0
  const a = Array.from(left.action), b = Array.from(right.action)
  if (Math.min(a.length, b.length) < 4) return 0
  // Multiset bigram overlap: a small wording change can match, while repeated
  // characters and a long common model prefix cannot inflate the score.
  const counts = new Map<string, number>()
  for (let i = 1; i < a.length; i++) {
    const pair = a[i - 1]! + a[i]!
    counts.set(pair, (counts.get(pair) ?? 0) + 1)
  }
  let shared = 0
  for (let i = 1; i < b.length; i++) {
    const pair = b[i - 1]! + b[i]!, remaining = counts.get(pair) ?? 0
    if (remaining) { shared++; counts.set(pair, remaining - 1) }
  }
  return 2 * shared / (a.length + b.length - 2)
}

export function findTaskDuplicate(tasks: readonly Task[], title: string, projectId: string | null): Task | null {
  const draft = titleParts(title)
  let best: Task | null = null, bestScore = 0
  for (const task of tasks) {
    if (task.deletedAt || task.projectId !== projectId) continue
    const score = similarity(draft, titleParts(task.title))
    if (score === 1) return task
    if (score >= 0.8 && score > bestScore) { best = task; bestScore = score }
  }
  return best
}
