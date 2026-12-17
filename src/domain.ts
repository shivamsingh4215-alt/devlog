export const topics = ['Frontend', 'Backend', 'Algorithms', 'DevOps', 'Learning'] as const
export const quickDurations = [15, 30, 45, 60] as const
export type Topic = (typeof topics)[number]

export type CodingSession = {
  id: string
  title: string
  topic: Topic
  minutes: number
  date: string
  notes: string
  repository: string
}

export type SessionDraft = Omit<CodingSession, 'id'>

const topicSet = new Set<string>(topics)

export function localDateKey(date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export type DateRangePreset = 'today' | 'last7Days' | 'last30Days' | 'last90Days' | 'thisMonth' | 'thisWeek' | 'thisYear'
export type DateRange = { from: string; through: string }

export function getDateRangePreset(preset: DateRangePreset, today = localDateKey()): DateRange {
  const todayNumber = utcDayNumber(today)
  if (preset === 'today') return { from: today, through: today }
  if (preset === 'last7Days') {
    return { from: new Date((todayNumber - 6) * 86_400_000).toISOString().slice(0, 10), through: today }
  }
  if (preset === 'last30Days') {
    return { from: new Date((todayNumber - 29) * 86_400_000).toISOString().slice(0, 10), through: today }
  }
  if (preset === 'last90Days') {
    return { from: new Date((todayNumber - 89) * 86_400_000).toISOString().slice(0, 10), through: today }
  }
  if (preset === 'thisYear') return { from: `${today.slice(0, 4)}-01-01`, through: today }
  if (preset === 'thisMonth') return { from: `${today.slice(0, 7)}-01`, through: today }
  const mondayOffset = (new Date(todayNumber * 86_400_000).getUTCDay() + 6) % 7
  return { from: new Date((todayNumber - mondayOffset) * 86_400_000).toISOString().slice(0, 10), through: today }
}

export function isDateRangePresetActive(
  preset: DateRangePreset,
  from: string,
  through: string,
  today = localDateKey(),
): boolean {
  if (!from || !through) return false
  const range = getDateRangePreset(preset, today)
  return from === range.from && through === range.through
}

function isValidDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

export function validateSession(draft: SessionDraft, today = localDateKey()): string {
  const title = draft.title.trim()
  if (title.length < 2) return 'Add a short description of what you worked on.'
  if (title.length > 100) return 'Keep the session title under 100 characters.'
  if (!topicSet.has(draft.topic)) return 'Choose a valid topic.'
  if (!Number.isInteger(draft.minutes) || draft.minutes < 1 || draft.minutes > 1440) {
    return 'Minutes must be a whole number between 1 and 1,440.'
  }
  if (!isValidDateKey(draft.date)) return 'Choose a valid session date.'
  if (draft.date > today) return 'A session date cannot be in the future.'
  if (draft.notes.length > 500) return 'Keep your note under 500 characters.'
  if (draft.repository.length > 80) return 'Keep the repository name under 80 characters.'
  return ''
}

export function parseSessionDraft(value: unknown, today = localDateKey()): SessionDraft | null {
  if (!isRecord(value)) return null
  if (
    typeof value.title !== 'string' ||
    !topicSet.has(String(value.topic)) ||
    typeof value.minutes !== 'number' ||
    !Number.isInteger(value.minutes) ||
    value.minutes < 1 ||
    value.minutes > 1440 ||
    typeof value.date !== 'string' ||
    !isValidDateKey(value.date) ||
    value.date > today ||
    typeof value.notes !== 'string' ||
    value.notes.length > 500 ||
    typeof value.repository !== 'string' ||
    value.repository.length > 80 ||
    value.title.length > 100
  ) return null

  return {
    title: value.title,
    topic: value.topic as Topic,
    minutes: value.minutes,
    date: value.date,
    notes: value.notes,
    repository: value.repository,
  }
}

export function getGithubRepositoryUrl(repository: string): string | null {
  const trimmed = repository.trim()
  const match = /^([A-Za-z0-9](?:[A-Za-z0-9-]{0,37})\/[A-Za-z0-9._-]+)$/.exec(trimmed)
  if (!match || match[1].split('/')[1] === '.' || match[1].split('/')[1] === '..') return null
  const [owner, name] = match[1].split('/')
  return `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function parseStoredSessions(value: unknown): CodingSession[] {
  if (!Array.isArray(value)) return []
  const ids = new Set<string>()
  return value.filter((item): item is CodingSession => {
    if (!isRecord(item)) return false
    const candidate: SessionDraft = {
      title: typeof item.title === 'string' ? item.title : '',
      topic: item.topic as Topic,
      minutes: typeof item.minutes === 'number' ? item.minutes : 0,
      date: typeof item.date === 'string' ? item.date : '',
      notes: typeof item.notes === 'string' ? item.notes : '',
      repository: typeof item.repository === 'string' ? item.repository : '',
    }
    if (typeof item.id !== 'string' || item.id.length === 0 || validateSession(candidate) !== '') return false
    if (ids.has(item.id)) return false
    ids.add(item.id)
    return true
  }) as CodingSession[]
}

export type StoredJournalResult = { sessions: CodingSession[]; needsMigration: boolean }

export function parseStoredJournal(value: unknown): StoredJournalResult {
  if (Array.isArray(value)) return { sessions: parseStoredSessions(value), needsMigration: true }
  if (!isRecord(value) || value.version !== 2 || !Array.isArray(value.sessions)) {
    return { sessions: [], needsMigration: false }
  }
  return { sessions: parseStoredSessions(value.sessions), needsMigration: false }
}

export function parseCurrentJournal(raw: string | null): CodingSession[] | null {
  if (!raw) return null
  try {
    const value: unknown = JSON.parse(raw)
    const isCurrentFormat = Array.isArray(value) || (
      isRecord(value) && value.version === 2 && Array.isArray(value.sessions)
    )
    return isCurrentFormat ? parseStoredJournal(value).sessions : null
  } catch {
    return null
  }
}

export function serializeStoredJournal(sessions: CodingSession[]): string {
  return `${JSON.stringify({ version: 2, sessions }, null, 2)}\n`
}
export function filterSessions(
  sessions: CodingSession[],
  query: string,
  topic: Topic | 'All',
  fromDate = '',
  throughDate = '',
  sortOrder: 'newest' | 'oldest' | 'longest' | 'shortest' | 'titleAsc' | 'titleDesc' | 'topicAsc' = 'newest',
  minMinutes?: number,
  maxMinutes?: number,
): CodingSession[] {
  const normalizedQuery = query.trim().toLocaleLowerCase()
  const searchTerms = normalizedQuery.split(/\s+/).filter(Boolean)
  return sessions
    .filter((session) => topic === 'All' || session.topic === topic)
    .filter((session) => (!fromDate || session.date >= fromDate) && (!throughDate || session.date <= throughDate))
    .filter((session) =>
      (minMinutes === undefined || session.minutes >= minMinutes) &&
      (maxMinutes === undefined || session.minutes <= maxMinutes),
    )
    .filter((session) => {
      if (!normalizedQuery) return true
      const readableDate = new Intl.DateTimeFormat('en', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }).format(new Date(`${session.date}T12:00:00`))
      const searchable = [session.title, session.topic, session.notes, session.repository, session.date, readableDate, String(session.minutes)]
        .join(' ')
        .toLocaleLowerCase()
      return searchTerms.every((term) => searchable.includes(term))
    })
    .slice()
    .sort((first, second) => {
      const titleOrder = first.title.localeCompare(second.title, undefined, { sensitivity: 'base' })
      const topicOrder = first.topic.localeCompare(second.topic, undefined, { sensitivity: 'base' })
      const idOrder = first.id.localeCompare(second.id)
      if (sortOrder === 'newest') return second.date.localeCompare(first.date) || titleOrder || idOrder
      if (sortOrder === 'oldest') return first.date.localeCompare(second.date) || titleOrder || idOrder
      if (sortOrder === 'titleAsc') return titleOrder || second.date.localeCompare(first.date) || idOrder
      if (sortOrder === 'titleDesc') return -titleOrder || second.date.localeCompare(first.date) || idOrder
      if (sortOrder === 'topicAsc') return topicOrder || second.date.localeCompare(first.date) || titleOrder || idOrder
      const durationOrder = sortOrder === 'longest'
        ? second.minutes - first.minutes
        : first.minutes - second.minutes
      return durationOrder || second.date.localeCompare(first.date) || titleOrder || idOrder
    })
}

export function isDurationRangeValid(minMinutes?: number, maxMinutes?: number): boolean {
  if (minMinutes !== undefined && !Number.isFinite(minMinutes)) return false
  if (maxMinutes !== undefined && !Number.isFinite(maxMinutes)) return false
  return minMinutes === undefined || maxMinutes === undefined || minMinutes <= maxMinutes
}

export function formatFocusDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const remainingMinutes = minutes % 60
  if (hours === 0) return `${minutes} min`
  return remainingMinutes ? `${hours}h ${remainingMinutes}m` : `${hours}h`
}

export function getCurrentWeekMinutes(sessions: CodingSession[], today = localDateKey()): number {
  const range = getDateRangePreset('thisWeek', today)
  return sessions
    .filter((session) => session.date >= range.from && session.date <= range.through)
    .reduce((total, session) => total + session.minutes, 0)
}

export function getCurrentWeekActiveDays(sessions: CodingSession[], today = localDateKey()): number {
  const range = getDateRangePreset('thisWeek', today)
  return new Set(
    sessions
      .map((session) => session.date)
      .filter((date) => date >= range.from && date <= range.through),
  ).size
}

export type GoalProgress = {
  value: number
  target: number
  percent: number
  remaining: number
  reached: boolean
}

export function getGoalProgress(value: number, target: number): GoalProgress | null {
  if (!Number.isInteger(target) || target < 1) return null
  const completed = Math.max(0, Math.floor(Number.isFinite(value) ? value : 0))
  return {
    value: completed,
    target,
    percent: Math.min(100, Math.round((completed / target) * 100)),
    remaining: Math.max(0, target - completed),
    reached: completed >= target,
  }
}

export type SessionListSummary = { sessionCount: number; totalMinutes: number }

export function getSessionListSummary(sessions: CodingSession[]): SessionListSummary {
  return {
    sessionCount: sessions.length,
    totalMinutes: sessions.reduce((total, session) => total + session.minutes, 0),
  }
}
function sameSession(first: CodingSession, second: CodingSession): boolean {
  return first.id === second.id &&
    first.title === second.title &&
    first.topic === second.topic &&
    first.minutes === second.minutes &&
    first.date === second.date &&
    first.notes === second.notes &&
    first.repository === second.repository
}

function sameSessionList(first: CodingSession[], second: CodingSession[]): boolean {
  return first.length === second.length && first.every((session, index) => sameSession(session, second[index]))
}

export function mergeConcurrentSessions(
  base: CodingSession[],
  next: CodingSession[],
  latest: CodingSession[],
): CodingSession[] {
  if (sameSessionList(base, latest)) return next

  const baseById = new Map(base.map((session) => [session.id, session]))
  const nextById = new Map(next.map((session) => [session.id, session]))
  const deletedIds = new Set(base.filter((session) => !nextById.has(session.id)).map((session) => session.id))
  const localChanges = next.filter((session) => {
    const previous = baseById.get(session.id)
    return !previous || !sameSession(previous, session)
  })

  const merged = latest.filter((session) => !deletedIds.has(session.id))
  const additions: CodingSession[] = []
  for (const session of localChanges) {
    const existingIndex = merged.findIndex((item) => item.id === session.id)
    if (existingIndex < 0) additions.push(session)
    else merged[existingIndex] = session
  }

  return [...additions, ...merged]
}

export function upsertSession(sessions: CodingSession[], next: CodingSession): CodingSession[] {
  if (!sessions.some((session) => session.id === next.id)) return [next, ...sessions]
  return sessions.map((session) => session.id === next.id ? next : session)
}

export function restoreSession(
  sessions: CodingSession[],
  restored: CodingSession,
  index: number,
): CodingSession[] {
  if (sessions.some((session) => session.id === restored.id)) return sessions
  const next = sessions.slice()
  next.splice(Math.min(Math.max(index, 0), next.length), 0, restored)
  return next
}

export function copySessionAsDraft(session: CodingSession, today = localDateKey()): SessionDraft {
  const { id: _id, ...draft } = session
  return { ...draft, date: today }
}
export function getSessionSaveMessage(mode: 'create' | 'edit'): string {
  return mode === 'edit' ? 'Session updated.' : 'Session saved.'
}

export function shiftDateKey(dateKey: string, offsetDays: number): string {
  return new Date((utcDayNumber(dateKey) + offsetDays) * 86_400_000).toISOString().slice(0, 10)
}

function utcDayNumber(dateKey: string): number {
  const [year, month, day] = dateKey.split('-').map(Number)
  return Date.UTC(year, month - 1, day) / 86_400_000
}

export function getCurrentStreak(sessions: CodingSession[], today = localDateKey()): number {
  const activeDays = new Set(sessions.map((session) => session.date).filter(isValidDateKey))
  let cursor = utcDayNumber(today)
  if (!activeDays.has(today)) {
    const yesterday = new Date((cursor - 1) * 86_400_000).toISOString().slice(0, 10)
    if (!activeDays.has(yesterday)) return 0
    cursor -= 1
  }

  let streak = 0
  while (activeDays.has(new Date(cursor * 86_400_000).toISOString().slice(0, 10))) {
    streak += 1
    cursor -= 1
  }
  return streak
}

export function getLongestStreak(sessions: CodingSession[]): number {
  const activeDays = [...new Set(sessions.map((session) => session.date).filter(isValidDateKey))].sort()
  let longest = 0
  let current = 0
  let previousDay: number | null = null

  for (const day of activeDays) {
    const dayNumber = utcDayNumber(day)
    current = previousDay !== null && dayNumber === previousDay + 1 ? current + 1 : 1
    longest = Math.max(longest, current)
    previousDay = dayNumber
  }

  return longest
}

export type YearActivityDay = {
  date: string
  minutes: number
  sessions: number
  level: 0 | 1 | 2 | 3 | 4
}

export function getYearActivityCalendar(
  sessions: CodingSession[],
  year: number,
  today = localDateKey(),
  measure: 'sessions' | 'minutes' = 'sessions',
): Array<YearActivityDay | null> {
  if (!Number.isInteger(year) || year < 1 || !isValidDateKey(today)) return []
  const currentYear = Number(today.slice(0, 4))
  if (year > currentYear) return []

  const firstDate = `${year}-01-01`
  const lastDate = year === currentYear ? today : `${year}-12-31`
  const firstDayNumber = utcDayNumber(firstDate)
  const dayCount = utcDayNumber(lastDate) - firstDayNumber + 1
  const totalsByDate = new Map<string, { minutes: number; sessions: number }>()

  for (const session of sessions) {
    if (!isValidDateKey(session.date) || session.date < firstDate || session.date > lastDate) continue
    const totals = totalsByDate.get(session.date) ?? { minutes: 0, sessions: 0 }
    totals.minutes += session.minutes
    totals.sessions += 1
    totalsByDate.set(session.date, totals)
  }

  const maxActivity = Math.max(1, ...[...totalsByDate.values()].map((totals) => totals[measure]))
  const days: YearActivityDay[] = Array.from({ length: dayCount }, (_, index) => {
    const date = new Date((firstDayNumber + index) * 86_400_000).toISOString().slice(0, 10)
    const totals = totalsByDate.get(date) ?? { minutes: 0, sessions: 0 }
    const activityValue = totals[measure]
    const level = totals.sessions === 0 ? 0 : Math.ceil((activityValue / maxActivity) * 4) as 1 | 2 | 3 | 4
    return { date, ...totals, level }
  })
  const firstWeekdayOffset = (new Date(firstDayNumber * 86_400_000).getUTCDay() + 6) % 7
  return [...Array.from({ length: firstWeekdayOffset }, () => null), ...days]
}

export type SummaryStats = {
  totalSessions: number
  totalMinutes: number
  averageSessionMinutes: number
  totalHours: number
  remainingMinutes: number
  todaySessions: number
  todayMinutes: number
  activeDays: number
  streak: number
  longestStreak: number
  weekMinutes: number
  weekSessions: number
  topicTotalsThisWeek: Array<{ topic: Topic; minutes: number; sessions: number }>
  week: Array<{ date: string; label: string; minutes: number; sessions: number; height: number }>
}

export function getWeeklyActivityLabel(
  week: Array<Pick<SummaryStats['week'][number], 'date' | 'label' | 'minutes' | 'sessions'>> ,
  mode: 'minutes' | 'sessions',
): string {
  const unit = mode === 'minutes' ? 'minutes' : 'sessions'
  const days = week.map((day) => `${day.label} ${day.date}: ${day[mode]}`).join(', ')
  return `Coding ${unit} for the last seven days: ${days}`
}
export function getSummaryStats(sessions: CodingSession[], today = localDateKey()): SummaryStats {
  const totalsByDay = new Map<string, number>()
  const sessionsByDay = new Map<string, number>()
  for (const session of sessions) {
    totalsByDay.set(session.date, (totalsByDay.get(session.date) ?? 0) + session.minutes)
    sessionsByDay.set(session.date, (sessionsByDay.get(session.date) ?? 0) + 1)
  }

  const week = Array.from({ length: 7 }, (_, index) => {
    const dayNumber = utcDayNumber(today) - (6 - index)
    const date = new Date(dayNumber * 86_400_000)
    const key = date.toISOString().slice(0, 10)
    return {
      date: key,
      label: new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'UTC' }).format(date),
      minutes: totalsByDay.get(key) ?? 0,
      sessions: sessionsByDay.get(key) ?? 0,
      height: 0,
    }
  })
  const maxMinutes = Math.max(1, ...week.map((day) => day.minutes))
  for (const day of week) day.height = day.minutes ? Math.max(12, Math.round((day.minutes / maxMinutes) * 100)) : 4

  const weekStartOffset = (new Date(utcDayNumber(today) * 86_400_000).getUTCDay() + 6) % 7
  const weekStart = new Date((utcDayNumber(today) - weekStartOffset) * 86_400_000).toISOString().slice(0, 10)
  const topicTotalsThisWeek = topics
    .map((topic) => {
      const matchingSessions = sessions.filter((session) =>
        session.topic === topic && session.date >= weekStart && session.date <= today,
      )
      return {
        topic,
        minutes: matchingSessions.reduce((total, session) => total + session.minutes, 0),
        sessions: matchingSessions.length,
      }
    })
    .filter((total) => total.sessions > 0)

  const totalMinutes = sessions.reduce((total, session) => total + session.minutes, 0)
  const todaySessions = sessions.filter((session) => session.date === today)
  return {
    totalSessions: sessions.length,
    totalMinutes,
    averageSessionMinutes: sessions.length ? Math.round(totalMinutes / sessions.length) : 0,
    totalHours: Math.floor(totalMinutes / 60),
    remainingMinutes: totalMinutes % 60,
    todaySessions: todaySessions.length,
    todayMinutes: todaySessions.reduce((total, session) => total + session.minutes, 0),
    activeDays: new Set(sessions.map((session) => session.date).filter(isValidDateKey)).size,
    streak: getCurrentStreak(sessions, today),
    longestStreak: getLongestStreak(sessions),
    weekMinutes: week.reduce((total, day) => total + day.minutes, 0),
    weekSessions: week.reduce((total, day) => total + day.sessions, 0),
    topicTotalsThisWeek,
    week,
  }
}

function csvCell(value: string): string {
  const safe = /^[\u0000-\u0020]*[=+@-]/.test(value) ? "'" + value : value
  return "\"" + safe.replaceAll("\"", "\"\"") + "\""
}

export function serializeSessionsMarkdown(sessions: CodingSession[], exportedOn = localDateKey()): string {
  const totalMinutes = sessions.reduce((total, session) => total + session.minutes, 0)
  const escapeCell = (value: string) => value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('|', '\\|')
    .replaceAll('\r', '')
    .replaceAll('\n', '<br>')
  const rows = [
    '| Date | Session | Topic | Minutes | Notes | Repository |',
    '| --- | --- | --- | ---: | --- | --- |',
    ...sessions.map((session) =>
      `| ${session.date} | ${escapeCell(session.title)} | ${session.topic} | ${session.minutes} | ${escapeCell(session.notes)} | ${escapeCell(session.repository)} |`,
    ),
  ]
  return [
    '# Devlog session report',
    '',
    `Exported: ${exportedOn}`,
    `Sessions: ${sessions.length}`,
    `Focus time: ${formatFocusDuration(totalMinutes)}`,
    '',
    ...rows,
    '',
  ].join('\n')
}

export function serializeSessionsCsv(sessions: CodingSession[]): string {
  const rows = [
    ['Title', 'Topic', 'Minutes', 'Date', 'Notes', 'Repository'],
    ...sessions.map((session) => [session.title, session.topic, String(session.minutes), session.date, session.notes, session.repository]),
  ]
  return '\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n'
}
export type BackupImportPlan = { additions: CodingSession[]; skippedDuplicates: number }

export function getBackupImportPlan(
  existing: CodingSession[],
  incoming: CodingSession[],
): BackupImportPlan {
  const knownIds = new Set(existing.map((session) => session.id))
  const additions: CodingSession[] = []
  for (const session of incoming) {
    if (knownIds.has(session.id)) continue
    knownIds.add(session.id)
    additions.push(session)
  }
  return { additions, skippedDuplicates: incoming.length - additions.length }
}

export function getBackupImportMessage(imported: number, skippedDuplicates: number): string {
  const importedLabel = imported > 0
    ? `Imported ${imported} ${imported === 1 ? 'session' : 'sessions'}`
    : 'No new sessions imported'
  const skippedLabel = skippedDuplicates > 0
    ? `; skipped ${skippedDuplicates} duplicate ${skippedDuplicates === 1 ? 'session' : 'sessions'}`
    : ''
  return `${importedLabel}${skippedLabel}; existing sessions were kept.`
}

export const maxSessionBackupBytes = 5 * 1024 * 1024

export function isSessionBackupSizeAllowed(size: number): boolean {
  return Number.isFinite(size) && size >= 0 && size <= maxSessionBackupBytes
}

export type SessionBackup = {
  format: 'devlog-backup'
  version: 1
  exportedAt: string
  sessions: CodingSession[]
}

export function serializeSessionBackup(
  sessions: CodingSession[],
  exportedAt = new Date(),
): string {
  return `${JSON.stringify({
    format: 'devlog-backup',
    version: 1,
    exportedAt: exportedAt.toISOString(),
    sessions,
  }, null, 2)}\n`
}

export type SessionBackupResult =
  | { ok: true; sessions: CodingSession[] }
  | { ok: false; error: string }

export function parseSessionBackup(value: unknown, today = localDateKey()): SessionBackupResult {
  if (!isRecord(value) || value.format !== 'devlog-backup' || value.version !== 1) {
    return { ok: false, error: 'This is not a supported Devlog backup.' }
  }
  if (typeof value.exportedAt !== 'string' || !Number.isFinite(Date.parse(value.exportedAt))) {
    return { ok: false, error: 'The backup timestamp is invalid.' }
  }
  if (!Array.isArray(value.sessions)) {
    return { ok: false, error: 'The backup does not contain a session list.' }
  }

  const parsed: CodingSession[] = []
  const ids = new Set<string>()
  for (const [index, item] of value.sessions.entries()) {
    if (!isRecord(item)) {
      return { ok: false, error: `Session ${index + 1} is not a valid record.` }
    }
    const candidate: SessionDraft = {
      title: typeof item.title === 'string' ? item.title : '',
      topic: item.topic as Topic,
      minutes: typeof item.minutes === 'number' ? item.minutes : 0,
      date: typeof item.date === 'string' ? item.date : '',
      notes: typeof item.notes === 'string' ? item.notes : '',
      repository: typeof item.repository === 'string' ? item.repository : '',
    }
    if (typeof item.id !== 'string' || item.id.trim().length === 0 || validateSession(candidate, today)) {
      return { ok: false, error: `Session ${index + 1} has invalid or unsupported data.` }
    }
    if (ids.has(item.id)) {
      return { ok: false, error: 'The backup contains duplicate session IDs.' }
    }
    ids.add(item.id)
    parsed.push({ ...candidate, id: item.id })
  }
  return { ok: true, sessions: parsed }
}
