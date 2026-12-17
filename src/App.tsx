import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import {
  getSummaryStats,
  getGoalProgress,
  shiftDateKey,
  getCurrentWeekMinutes,
  getCurrentWeekActiveDays,
  getDateRangePreset,
  isDateRangePresetActive,
  getSessionListSummary,
  isDurationRangeValid,
  formatFocusDuration,
  getBackupImportMessage,
  getBackupImportPlan,
  mergeConcurrentSessions,
  getWeeklyActivityLabel,
  getYearActivityCalendar,
  getGithubRepositoryUrl,
  copySessionAsDraft,
  getSessionSaveMessage,
  localDateKey,
  parseStoredSessions,
  parseSessionDraft,
  parseCurrentJournal,
  serializeStoredJournal,
  parseSessionBackup,
  isSessionBackupSizeAllowed,
  filterSessions,
  quickDurations,
  restoreSession,
  serializeSessionBackup,
  serializeSessionsCsv,
  serializeSessionsMarkdown,
  topics,
  upsertSession,
  type CodingSession,
  type DateRangePreset,
  type Topic,
  validateSession,
} from './domain'
import './App.css'

const STORAGE_KEY = 'devlog.sessions.v2'
const LEGACY_STORAGE_KEY = 'devlog.sessions.v1'
const DRAFT_STORAGE_KEY = 'devlog.draft.v1'
const WEEKLY_GOAL_STORAGE_KEY = 'devlog.weeklyGoal.v1'
const WEEKLY_ACTIVE_DAYS_STORAGE_KEY = 'devlog.weeklyActiveDays.v1'

type DeletedSession = { session: CodingSession; index: number }
type ImportPreview = { additions: CodingSession[]; skippedDuplicates: number }

const emptyDraft = (): Omit<CodingSession, 'id'> => ({
  title: '',
  topic: 'Frontend',
  minutes: 30,
  date: localDateKey(),
  notes: '',
  repository: '',
})

function readDraft(): Omit<CodingSession, 'id'> {
  try {
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY)
    if (!raw) return emptyDraft()
    const stored: unknown = JSON.parse(raw)
    if (
      typeof stored !== 'object' ||
      stored === null ||
      Array.isArray(stored) ||
      !('version' in stored) ||
      stored.version !== 1 ||
      !('draft' in stored)
    ) return emptyDraft()
    return parseSessionDraft(stored.draft) ?? emptyDraft()
  } catch {
    return emptyDraft()
  }
}

function readWeeklyActiveDayGoal(): number {
  try {
    const value = Number(window.localStorage.getItem(WEEKLY_ACTIVE_DAYS_STORAGE_KEY))
    return Number.isInteger(value) && value >= 1 && value <= 7 ? value : 5
  } catch {
    return 5
  }
}

function readWeeklyGoal(): number {
  try {
    const value = Number(window.localStorage.getItem(WEEKLY_GOAL_STORAGE_KEY))
    return Number.isInteger(value) && value >= 1 && value <= 10080 ? value : 300
  } catch {
    return 300
  }
}

function readSessions(): CodingSession[] {
  try {
    const current = window.localStorage.getItem(STORAGE_KEY)
    const currentSessions = parseCurrentJournal(current)
    if (currentSessions !== null) return currentSessions
    const legacy = window.localStorage.getItem(LEGACY_STORAGE_KEY)
    if (!legacy) return []
    const migrated = parseStoredSessions(JSON.parse(legacy))
    try {
      window.localStorage.setItem(STORAGE_KEY, serializeStoredJournal(migrated))
    } catch {
      // Keep the legacy entries usable if storage is temporarily full or unavailable.
    }
    return migrated
  } catch {
    return []
  }
}

function App() {
  const [sessions, setSessions] = useState<CodingSession[]>(readSessions)
  const [draft, setDraft] = useState(readDraft)
  const [weeklyGoalMinutes, setWeeklyGoalMinutes] = useState(readWeeklyGoal)
  const [weeklyActiveDayGoal, setWeeklyActiveDayGoal] = useState(readWeeklyActiveDayGoal)
  const draftBeforeEdit = useRef<Omit<CodingSession, 'id'> | null>(null)
  const [query, setQuery] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [throughDate, setThroughDate] = useState('')
  const [minMinutes, setMinMinutes] = useState('')
  const [maxMinutes, setMaxMinutes] = useState('')
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest' | 'longest' | 'shortest' | 'titleAsc' | 'titleDesc' | 'topicAsc'>('newest')
  const [chartMode, setChartMode] = useState<'minutes' | 'sessions'>('minutes')
  const [chartPeriodOffset, setChartPeriodOffset] = useState(0)
  const [activityYear, setActivityYear] = useState(() => Number(localDateKey().slice(0, 4)))
  const [activityMeasure, setActivityMeasure] = useState<'sessions' | 'minutes'>('sessions')
  const [topicFilter, setTopicFilter] = useState<Topic | 'All'>('All')
  const [formError, setFormError] = useState('')
  const [formSuccess, setFormSuccess] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [deletedSession, setDeletedSession] = useState<DeletedSession | null>(null)
  const [deleteMessage, setDeleteMessage] = useState('')
  const [backupMessage, setBackupMessage] = useState('')
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null)
  const importInput = useRef<HTMLInputElement>(null)
  const searchInput = useRef<HTMLInputElement>(null)
  const today = localDateKey()

  const saveSessions = useCallback((next: CodingSession[]): boolean => {
    try {
      const latest = parseCurrentJournal(window.localStorage.getItem(STORAGE_KEY)) ?? sessions
      const merged = mergeConcurrentSessions(sessions, next, latest)
      window.localStorage.setItem(STORAGE_KEY, serializeStoredJournal(merged))
      setSessions(merged)
      setFormError('')
      return true
    } catch {
      setFormError('Your browser could not save this entry. Check available storage and try again.')
      return false
    }
  }, [sessions])

  useEffect(() => {
    function handleStorageChange(event: StorageEvent) {
      if (event.key !== STORAGE_KEY && event.key !== null) return
      if (event.key === null) {
        setSessions([])
        setDeletedSession(null)
        setDeleteMessage('')
        return
      }

      const latestSessions = parseCurrentJournal(event.newValue)
      if (latestSessions !== null) {
        setSessions(latestSessions)
        setDeletedSession(null)
        setDeleteMessage('')
      }
    }

    window.addEventListener('storage', handleStorageChange)
    return () => window.removeEventListener('storage', handleStorageChange)
  }, [])

  useEffect(() => {
    if (editingId) return
    const blank = emptyDraft()
    try {
      if (JSON.stringify(draft) === JSON.stringify(blank)) {
        window.localStorage.removeItem(DRAFT_STORAGE_KEY)
      } else {
        window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify({ version: 1, draft }))
      }
    } catch {
      // Draft recovery is best-effort; session saving reports storage failures.
    }
  }, [draft, editingId])

  useEffect(() => {
    if (!Number.isInteger(weeklyGoalMinutes) || weeklyGoalMinutes < 1 || weeklyGoalMinutes > 10080) return
    try {
      window.localStorage.setItem(WEEKLY_GOAL_STORAGE_KEY, String(weeklyGoalMinutes))
    } catch {
      // The goal remains available until this page is closed.
    }
  }, [weeklyGoalMinutes])

  useEffect(() => {
    if (!Number.isInteger(weeklyActiveDayGoal) || weeklyActiveDayGoal < 1 || weeklyActiveDayGoal > 7) return
    try {
      window.localStorage.setItem(WEEKLY_ACTIVE_DAYS_STORAGE_KEY, String(weeklyActiveDayGoal))
    } catch {
      // The goal remains available until this page is closed.
    }
  }, [weeklyActiveDayGoal])

  const stats = useMemo(() => getSummaryStats(sessions, today), [sessions, today])
  const activityCalendar = useMemo(() => getYearActivityCalendar(sessions, activityYear, today, activityMeasure), [sessions, activityYear, today, activityMeasure])
  const activityDays = activityCalendar.filter((day): day is NonNullable<typeof day> => day !== null)
  const activityMonthLabels = activityCalendar.flatMap((day, index) =>
    day?.date.endsWith('-01')
      ? [{
        key: day.date,
        label: new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' }).format(new Date(`${day.date}T12:00:00Z`)),
        column: Math.floor(index / 7) + 1,
      }]
      : [],
  )
  const activitySessionCount = activityDays.reduce((total, day) => total + day.sessions, 0)
  const activityMinuteCount = activityDays.reduce((total, day) => total + day.minutes, 0)
  const currentYear = Number(today.slice(0, 4))
  const earliestActivityYear = sessions.length
    ? Math.min(...sessions.map((session) => Number(session.date.slice(0, 4))))
    : currentYear
  const chartEndDate = shiftDateKey(today, chartPeriodOffset * 7)
  const chartStats = useMemo(() => getSummaryStats(sessions, chartEndDate), [sessions, chartEndDate])
  const chartStartDate = chartStats.week[0].date
  const chartFinalDate = chartStats.week[chartStats.week.length - 1].date
  const chartTopicTotals = useMemo(() => topics
    .map((topic) => {
      const matchingSessions = sessions.filter((session) =>
        session.topic === topic && session.date >= chartStartDate && session.date <= chartFinalDate,
      )
      return {
        topic,
        minutes: matchingSessions.reduce((total, session) => total + session.minutes, 0),
        sessions: matchingSessions.length,
      }
    })
    .filter((total) => total.sessions > 0),
  [sessions, chartStartDate, chartFinalDate])
  const canShowEarlierWeek = sessions.some((session) => session.date < chartStartDate)
  const durationRangeValid = isDurationRangeValid(
    minMinutes ? Number(minMinutes) : undefined,
    maxMinutes ? Number(maxMinutes) : undefined,
  )
  const visibleSessions = useMemo(
    () => filterSessions(sessions, query, topicFilter, fromDate, throughDate, sortOrder, minMinutes ? Number(minMinutes) : undefined, maxMinutes ? Number(maxMinutes) : undefined),
    [sessions, query, topicFilter, fromDate, throughDate, sortOrder, minMinutes, maxMinutes],
  )
  const visibleSummary = useMemo(() => getSessionListSummary(visibleSessions), [visibleSessions])
  const chartMaximum = Math.max(1, ...chartStats.week.map((day) => day[chartMode]))
  const weeklyGoal = getGoalProgress(getCurrentWeekMinutes(sessions, today), weeklyGoalMinutes)
  const weeklyActiveDayProgress = getGoalProgress(getCurrentWeekActiveDays(sessions, today), weeklyActiveDayGoal)
  const hasActiveFilters = Boolean(query.trim() || topicFilter !== 'All' || fromDate || throughDate || minMinutes || maxMinutes)

  function updateDraft(next: Omit<CodingSession, 'id'>) {
    setDraft(next)
    setFormError('')
    setFormSuccess('')
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const error = validateSession(draft)
    if (error) {
      setFormSuccess('')
      setFormError(error)
      return
    }

    const mode = editingId ? 'edit' : 'create'
    const session: CodingSession = {
      ...draft,
      id: editingId ?? crypto.randomUUID(),
      title: draft.title.trim(),
      notes: draft.notes.trim(),
      repository: draft.repository.trim(),
    }
    const saved = saveSessions(upsertSession(sessions, session))
    if (saved) {
      setEditingId(null)
      setDraft(mode === 'edit' ? draftBeforeEdit.current ?? emptyDraft() : emptyDraft())
      draftBeforeEdit.current = null
      setFormSuccess(getSessionSaveMessage(mode))
    }
  }

  function editSession(session: CodingSession) {
    draftBeforeEdit.current = draft
    setEditingId(session.id)
    setDraft({
      title: session.title,
      topic: session.topic,
      minutes: session.minutes,
      date: session.date,
      notes: session.notes,
      repository: session.repository,
    })
    setFormError('')
    setFormSuccess('')
    document.getElementById('entry-title')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  function duplicateSession(session: CodingSession) {
    setEditingId(null)
    setDraft(copySessionAsDraft(session, today))
    setFormError('')
    setFormSuccess('')
    document.getElementById('entry-title')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  function cancelEdit() {
    setEditingId(null)
    setDraft(draftBeforeEdit.current ?? emptyDraft())
    draftBeforeEdit.current = null
    setFormError('')
    setFormSuccess('')
  }

  function removeSession(id: string) {
    const index = sessions.findIndex((session) => session.id === id)
    if (index < 0) return
    if (editingId === id) cancelEdit()
    const removed = sessions[index]
    if (saveSessions(sessions.filter((session) => session.id !== id))) {
      setDeletedSession({ session: removed, index })
      setDeleteMessage(`${removed.title} deleted.`)
    }
    setFormSuccess('')
  }

  const undoDelete = useCallback(() => {
    if (!deletedSession) return
    const { session, index } = deletedSession
    const restored = restoreSession(sessions, session, index)
    if (saveSessions(restored)) {
      setDeletedSession(null)
      setDeleteMessage(`${session.title} restored.`)
    }
  }, [deletedSession, saveSessions, sessions])

  useEffect(() => {
    if (!deletedSession) return

    function handleUndoShortcut(event: KeyboardEvent) {
      const target = event.target instanceof HTMLElement ? event.target : null
      const isEditingText = target && (
        target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
      )
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && !event.shiftKey && !isEditingText) {
        event.preventDefault()
        undoDelete()
      }
    }

    window.addEventListener('keydown', handleUndoShortcut)
    return () => window.removeEventListener('keydown', handleUndoShortcut)
  }, [deletedSession, undoDelete])

  useEffect(() => {
    function handleSearchShortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        searchInput.current?.focus()
        searchInput.current?.select()
        return
      }
      if (event.key === 'Escape' && document.activeElement === searchInput.current) {
        setQuery('')
        searchInput.current?.blur()
      }
    }

    window.addEventListener('keydown', handleSearchShortcut)
    return () => window.removeEventListener('keydown', handleSearchShortcut)
  }, [])

  async function importBackup(file: File | undefined) {
    if (!file) return
    setBackupMessage('')
    setImportPreview(null)
    if (!isSessionBackupSizeAllowed(file.size)) {
      setBackupMessage('Backup files must be 5 MB or smaller.')
      if (importInput.current) importInput.current.value = ''
      return
    }
    try {
      const parsed = parseSessionBackup(JSON.parse(await file.text()), today)
      if (!parsed.ok) {
        setBackupMessage(parsed.error)
        return
      }
      const plan = getBackupImportPlan(sessions, parsed.sessions)
      if (plan.additions.length === 0) {
        setBackupMessage(getBackupImportMessage(0, plan.skippedDuplicates))
        return
      }
      setImportPreview(plan)
    } catch {
      setBackupMessage('Could not read this JSON file. Choose a valid Devlog backup and try again.')
    } finally {
      if (importInput.current) importInput.current.value = ''
    }
  }

  function confirmImport() {
    if (!importPreview) return
    const latestPlan = getBackupImportPlan(sessions, importPreview.additions)
    const skippedDuplicates = importPreview.skippedDuplicates + latestPlan.skippedDuplicates
    if (latestPlan.additions.length === 0) {
      setBackupMessage(getBackupImportMessage(0, skippedDuplicates))
      setImportPreview(null)
      return
    }
    if (!saveSessions([...latestPlan.additions, ...sessions])) {
      setBackupMessage('Your browser could not save the imported sessions. Check available storage and try again.')
      return
    }
    setBackupMessage(getBackupImportMessage(latestPlan.additions.length, skippedDuplicates))
    setImportPreview(null)
  }

  function cancelImport() {
    setImportPreview(null)
    setBackupMessage('Import cancelled.')
  }

  function applyDatePreset(preset: DateRangePreset) {
    const range = getDateRangePreset(preset, today)
    setFromDate(range.from)
    setThroughDate(range.through)
  }

  function exportCsv() {
    const blob = new Blob([serializeSessionsCsv(sessions)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `devlog-sessions-${today}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
  }

  function exportVisibleCsv() {
    const blob = new Blob([serializeSessionsCsv(visibleSessions)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `devlog-visible-sessions-${today}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
  }

  function exportVisibleMarkdown() {
    const blob = new Blob([serializeSessionsMarkdown(visibleSessions, today)], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `devlog-session-report-${today}.md`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
  }

  function downloadBackup(entries: CodingSession[], filename: string) {
    const blob = new Blob([serializeSessionBackup(entries)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
  }

  function exportBackup() {
    downloadBackup(sessions, `devlog-backup-${today}.json`)
  }

  function exportVisibleBackup() {
    downloadBackup(visibleSessions, `devlog-visible-backup-${today}.json`)
  }

  return (
    <main className="shell">
      <header className="topbar">
        <a className="brand" href="#home" aria-label="Devlog home">
          <span className="brand-mark">&lt;/&gt;</span>
          <span>devlog<span className="brand-dot">.</span></span>
        </a>
        <div className="topbar-note"><span className="status-dot" /> Your work, one day at a time</div>
        <span className="date-pill">{new Intl.DateTimeFormat('en', { dateStyle: 'full' }).format(new Date(`${today}T12:00:00`))}</span>
      </header>

      <section className="intro" id="home">
        <div className="intro-copy">
          <p className="eyebrow">A better kind of streak</p>
          <h1>Small steps.<br /><span>Real progress.</span></h1>
          <p className="intro-text">Keep a clear record of what you build and learn. Every entry is yours, saved privately in this browser.</p>
        </div>
        <div className="intro-aside" aria-label="Today's coding summary">
          <span className="aside-label">TODAY</span>
          <strong>{stats.todayMinutes}<span> min</span></strong>
          <span className="aside-foot">{stats.todaySessions === 1 ? '1 session logged' : `${stats.todaySessions} sessions logged`}</span>
          <span className="aside-orbit orbit-one" /><span className="aside-orbit orbit-two" />
        </div>
      </section>

      <section className="stats-grid" aria-label="Coding statistics">
        <article className="stat-card stat-featured">
          <span className="stat-icon icon-lime">↗</span>
          <span className="stat-label">CURRENT STREAK</span>
          <strong>{stats.streak}<small> days</small></strong>
          <span className="stat-hint">{stats.streak ? 'Keep showing up.' : 'Your next session starts it.'}</span>
        </article>
        <article className="stat-card">
          <span className="stat-icon icon-purple">↗</span>
          <span className="stat-label">LONGEST STREAK</span>
          <strong>{stats.longestStreak}<small> days</small></strong>
          <span className="stat-hint">{stats.longestStreak ? 'Your best run so far.' : 'A first session starts it.'}</span>
        </article>
        <article className="stat-card">
          <span className="stat-icon icon-purple">◷</span>
          <span className="stat-label">TOTAL FOCUS TIME</span>
          <strong>{stats.totalHours}<small>h</small> {stats.remainingMinutes}<small>m</small></strong>
          <span className="stat-hint">{stats.totalSessions ? `Across ${stats.totalSessions} ${stats.totalSessions === 1 ? 'session' : 'sessions'} · ${stats.averageSessionMinutes} min average` : 'No sessions logged yet.'}</span>
        </article>
        <article className="stat-card">
          <span className="stat-icon icon-coral">✳</span>
          <span className="stat-label">ACTIVE DAYS</span>
          <strong>{stats.activeDays}<small> days</small></strong>
          <span className="stat-hint">{stats.totalSessions ? 'Your practice is adding up.' : 'Log a session to get started.'}</span>
        </article>
      </section>

      <section className="workspace-grid">
        <div className="activity-panel panel">
          <div className="panel-heading">
            <div><p className="eyebrow">{chartStartDate} – {chartFinalDate}</p><h2>Your activity</h2></div>
            <div className="chart-heading-controls">
              <div className="chart-period-controls" role="group" aria-label="Activity date range">
                <button type="button" aria-label="Show previous seven days" onClick={() => setChartPeriodOffset((offset) => offset - 1)} disabled={!canShowEarlierWeek}>←</button>
                <button type="button" aria-label="Show next seven days" onClick={() => setChartPeriodOffset((offset) => offset + 1)} disabled={chartPeriodOffset === 0}>→</button>
                {chartPeriodOffset < 0 && <button type="button" className="chart-current-period" onClick={() => setChartPeriodOffset(0)}>Current</button>}
              </div>
              <div className="chart-controls" role="group" aria-label="Activity chart measure">
            <button type="button" className={chartMode === 'minutes' ? 'chart-mode active' : 'chart-mode'} aria-pressed={chartMode === 'minutes'} onClick={() => setChartMode('minutes')}>Minutes</button>
            <button type="button" className={chartMode === 'sessions' ? 'chart-mode active' : 'chart-mode'} aria-pressed={chartMode === 'sessions'} onClick={() => setChartMode('sessions')}>Sessions</button>
              </div>
            </div>
          </div>
          <div className="chart" role="img" aria-label={getWeeklyActivityLabel(chartStats.week, chartMode)}>
            {chartStats.week.map((day) => {
              const value = day[chartMode]
              const height = value ? Math.max(12, Math.round((value / chartMaximum) * 100)) : 4
              return (
                <div className="chart-column" key={day.date}>
                  <div className="bar-track" title={`${value} ${chartMode}`}>
                    <div className={`bar ${day.date === today ? 'bar-today' : ''}`} style={{ height: `${height}%` }} />
                  </div>
                  <span className={day.date === today ? 'day-label day-today' : 'day-label'}>{day.label}</span>
                </div>
              )
            })}
          </div>
          <div className="chart-footer"><span>Consistency beats intensity.</span><span>{chartMode === 'minutes' ? `${chartStats.weekMinutes} min` : `${chartStats.weekSessions} ${chartStats.weekSessions === 1 ? 'session' : 'sessions'}`} in this period</span></div>
          <section className="topic-totals" aria-labelledby="topic-totals-title">
            <h3 id="topic-totals-title">TOPICS IN THIS PERIOD</h3>
            {chartTopicTotals.length ? (
              <ul>
                {chartTopicTotals.map((total) => (
                  <li key={total.topic}>
                    <span>{total.topic}</span>
                    <span>{total.minutes} min · {total.sessions} {total.sessions === 1 ? 'session' : 'sessions'}</span>
                  </li>
                ))}
              </ul>
            ) : <p>No sessions logged in this date range.</p>}
          </section>
          <section className="weekly-goal" aria-labelledby="weekly-goal-title">
            <div className="weekly-goal-heading">
              <h3 id="weekly-goal-title">WEEKLY FOCUS GOAL</h3>
              <label htmlFor="weekly-goal-minutes">Goal <span className="visually-hidden">in minutes</span></label>
              <input
                id="weekly-goal-minutes"
                type="number"
                min={1}
                max={10080}
                step={15}
                value={weeklyGoalMinutes || ''}
                aria-label="Weekly focus goal in minutes"
                onChange={(event) => setWeeklyGoalMinutes(Number(event.target.value))}
              />
              <span>min</span>
            </div>
            {weeklyGoal && (
              <>
                <div
                  className="goal-progress-track"
                  role="progressbar"
                  aria-label="Weekly focus goal progress"
                  aria-valuemin={0}
                  aria-valuemax={weeklyGoal.target}
                  aria-valuenow={Math.min(weeklyGoal.value, weeklyGoal.target)}
                ><div className="goal-progress-fill" style={{ width: `${weeklyGoal.percent}%` }} /></div>
                <p aria-live="polite">{weeklyGoal.reached
                  ? `Goal reached: ${weeklyGoal.value} of ${weeklyGoal.target} minutes.`
                  : `${weeklyGoal.remaining} minutes left · ${weeklyGoal.value} of ${weeklyGoal.target} completed.`}</p>
              </>
            )}
          </section>
          <section className="weekly-goal weekly-day-goal" aria-labelledby="weekly-day-goal-title">
            <div className="weekly-goal-heading">
              <h3 id="weekly-day-goal-title">WEEKLY ACTIVE DAYS</h3>
              <label htmlFor="weekly-day-goal">Goal <span className="visually-hidden">in days</span></label>
              <input
                id="weekly-day-goal"
                type="number"
                min={1}
                max={7}
                step={1}
                value={weeklyActiveDayGoal || ''}
                aria-label="Weekly active day goal"
                onChange={(event) => setWeeklyActiveDayGoal(Number(event.target.value))}
              />
              <span>days</span>
            </div>
            {weeklyActiveDayProgress && (
              <>
                <div
                  className="goal-progress-track"
                  role="progressbar"
                  aria-label="Weekly active day progress"
                  aria-valuemin={0}
                  aria-valuemax={weeklyActiveDayProgress.target}
                  aria-valuenow={Math.min(weeklyActiveDayProgress.value, weeklyActiveDayProgress.target)}
                ><div className="goal-progress-fill" style={{ width: `${weeklyActiveDayProgress.percent}%` }} /></div>
                <p aria-live="polite">{weeklyActiveDayProgress.reached
                  ? `Goal reached: ${weeklyActiveDayProgress.value} of ${weeklyActiveDayProgress.target} days.`
                  : `${weeklyActiveDayProgress.remaining} days left · ${weeklyActiveDayProgress.value} of ${weeklyActiveDayProgress.target} completed.`}</p>
              </>
            )}
          </section>
        </div>

        <section className="entry-panel panel" aria-labelledby="entry-title">
          <div className="panel-heading compact-heading">
            <div><p className="eyebrow">MAKE IT COUNT</p><h2 id="entry-title">{editingId ? 'Edit session' : 'Log a session'}</h2></div>
            <span className="plus-mark">+</span>
          </div>
          <form onSubmit={handleSubmit} noValidate>
            <div className="field-heading"><label className="field-label" htmlFor="session-title">What did you work on?</label><span className="character-count">{draft.title.length}/100</span></div>
            <input id="session-title" className="input" value={draft.title} maxLength={100} onChange={(event) => updateDraft({ ...draft, title: event.target.value })} placeholder="e.g. Built a responsive nav" />
            <div className="form-row">
              <div>
                <label className="field-label" htmlFor="session-topic">Topic</label>
                <select id="session-topic" className="input" value={draft.topic} onChange={(event) => updateDraft({ ...draft, topic: event.target.value as Topic })}>
                  {topics.map((topic) => <option key={topic}>{topic}</option>)}
                </select>
              </div>
              <div>
                <label className="field-label" htmlFor="session-minutes">Minutes</label>
                <input id="session-minutes" className="input" type="number" min={1} max={1440} value={draft.minutes} onChange={(event) => updateDraft({ ...draft, minutes: Number(event.target.value) })} />
                <div className="duration-presets" role="group" aria-label="Quick session duration">
                  {quickDurations.map((minutes) => (
                    <button key={minutes} type="button" className={draft.minutes === minutes ? 'duration-preset active' : 'duration-preset'} aria-label={`${minutes} minutes`} aria-pressed={draft.minutes === minutes} onClick={() => updateDraft({ ...draft, minutes })}>{minutes}m</button>
                  ))}
                </div>
              </div>
            </div>
            <div className="form-row">
              <div>
                <label className="field-label" htmlFor="session-date">Date</label>
                <input id="session-date" className="input" type="date" value={draft.date} max={today} onChange={(event) => updateDraft({ ...draft, date: event.target.value })} />
              </div>
              <div>
                <label className="field-label" htmlFor="session-repo">Repository <span>(optional)</span></label>
                <input id="session-repo" className="input" value={draft.repository} maxLength={80} onChange={(event) => updateDraft({ ...draft, repository: event.target.value })} placeholder="owner/project" />
              </div>
            </div>
            <div className="field-heading"><label className="field-label" htmlFor="session-notes">One thing you learned <span>(optional)</span></label><span className="character-count">{draft.notes.length}/500</span></div>
            <textarea id="session-notes" className="input notes-input" value={draft.notes} maxLength={500} onChange={(event) => updateDraft({ ...draft, notes: event.target.value })} placeholder="A small note helps future you." rows={2} />
            {formError && <p className="form-error" role="alert">{formError}</p>}
            {formSuccess && <p className="form-success" role="status" aria-live="polite">{formSuccess}</p>}
            <div className="form-actions">
              <button className="submit-button" type="submit">{editingId ? 'Save changes' : 'Save session'} <span>↗</span></button>
              {editingId && <button className="cancel-button" type="button" onClick={cancelEdit}>Cancel</button>}
            </div>
          </form>
        </section>
      </section>

      <section className="year-calendar-panel panel" aria-labelledby="year-calendar-title">
        <div className="panel-heading">
          <div><p className="eyebrow">ONE YEAR AT A GLANCE</p><h2 id="year-calendar-title">Practice calendar</h2></div>
          <div className="calendar-header-controls">
            <div className="chart-controls" role="group" aria-label="Calendar intensity measure">
              <button type="button" className={activityMeasure === 'sessions' ? 'chart-mode active' : 'chart-mode'} aria-pressed={activityMeasure === 'sessions'} onClick={() => setActivityMeasure('sessions')}>Sessions</button>
              <button type="button" className={activityMeasure === 'minutes' ? 'chart-mode active' : 'chart-mode'} aria-pressed={activityMeasure === 'minutes'} onClick={() => setActivityMeasure('minutes')}>Minutes</button>
            </div>
            <div className="chart-period-controls" role="group" aria-label="Calendar year">
            <button type="button" aria-label="Show previous year" onClick={() => setActivityYear((year) => year - 1)} disabled={activityYear <= earliestActivityYear}>←</button>
            <strong className="calendar-year">{activityYear}</strong>
            <button type="button" aria-label="Show next year" onClick={() => setActivityYear((year) => year + 1)} disabled={activityYear >= currentYear}>→</button>
            </div>
          </div>
        </div>
        <div className="year-calendar-scroll">
          <div className="year-calendar-layout">
            <div className="year-weekday-labels" aria-hidden="true">
              <span>Mon</span><span /><span>Wed</span><span /><span>Fri</span><span /><span>Sun</span>
            </div>
            <div>
              <div className="year-calendar-months" style={{ gridTemplateColumns: `repeat(${Math.ceil(activityCalendar.length / 7)}, 11px)` }}>
                {activityMonthLabels.map((month) => <span key={month.key} style={{ gridColumn: month.column }}>{month.label}</span>)}
              </div>
              <div className="year-calendar">
            {activityCalendar.map((day, index) => day ? day.sessions > 0 ? (
              <button
                key={day.date}
                type="button"
                className={`year-activity-day level-${day.level}`}
                aria-label={`Show sessions for ${day.date}: ${day.sessions} ${day.sessions === 1 ? 'session' : 'sessions'}, ${day.minutes} minutes`}
                aria-pressed={fromDate === day.date && throughDate === day.date}
                title={`Show ${day.sessions} ${day.sessions === 1 ? 'session' : 'sessions'} from ${day.date}`}
                onClick={() => { setFromDate(day.date); setThroughDate(day.date) }}
              />
            ) : (
              <span
                key={day.date}
                className={`year-activity-day level-${day.level}`}
                role="img"
                aria-label={`${day.date}: no sessions`}
                title={`${day.date}: no sessions`}
              />
            ) : <span key={`empty-${index}`} className="year-activity-day calendar-empty" aria-hidden="true" />)}
              </div>
            </div>
          </div>
        </div>
        <div className="year-calendar-footer">
          <span>{activityDays.filter((day) => day.sessions > 0).length} active days · {activitySessionCount} sessions · {formatFocusDuration(activityMinuteCount)}</span>
          <div className="calendar-legend" aria-label="Activity intensity">
            <span>Less</span><i className="level-0" /><i className="level-1" /><i className="level-2" /><i className="level-3" /><i className="level-4" /><span>More</span>
          </div>
        </div>
      </section>

      <section className="sessions-section" aria-labelledby="sessions-title">
        <div className="sessions-heading">
          <div><p className="eyebrow">YOUR DEVELOPMENT LOG</p><h2 id="sessions-title">Recent sessions <span className="count-badge">{visibleSessions.length}</span></h2><p className="session-summary" role="status" aria-live="polite">Showing {visibleSummary.sessionCount} of {sessions.length} sessions · {formatFocusDuration(visibleSummary.totalMinutes)} total focus time</p></div>
          <div className="filters">
            <button className="export-button" type="button" onClick={exportBackup}>Export JSON</button>
            <button className="export-button" type="button" onClick={exportVisibleBackup}>Export visible JSON</button>
            <button className="export-button" type="button" onClick={exportCsv}>Export CSV</button>
            <button className="export-button" type="button" onClick={exportVisibleCsv}>Export visible CSV</button>
            <button className="export-button" type="button" onClick={exportVisibleMarkdown}>Export report</button>
            <label className="export-button import-button">Import JSON
              <input ref={importInput} type="file" accept="application/json,.json" aria-label="Import Devlog backup" onChange={(event) => void importBackup(event.target.files?.[0])} />
            </label>
            <div className="search-control">
              <label className="search-wrap"><span aria-hidden="true">⌕</span><input ref={searchInput} aria-label="Search sessions" aria-keyshortcuts="Control+K Meta+K" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search sessions" />{!query && <kbd className="search-shortcut">Ctrl/⌘ K</kbd>}</label>
              {query && <button className="clear-search" type="button" aria-label="Clear search" onClick={() => setQuery('')}>×</button>}
            </div>
            <select aria-label="Filter by topic" className="filter-select" value={topicFilter} onChange={(event) => setTopicFilter(event.target.value as Topic | 'All')}>
              <option>All</option>{topics.map((topic) => <option key={topic}>{topic}</option>)}
            </select>
            <select aria-label="Sort sessions" className="filter-select" value={sortOrder} onChange={(event) => setSortOrder(event.target.value as 'newest' | 'oldest' | 'longest' | 'shortest' | 'titleAsc' | 'titleDesc' | 'topicAsc')}>
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="longest">Longest first</option>
              <option value="shortest">Shortest first</option>
              <option value="titleAsc">Title A–Z</option>
              <option value="titleDesc">Title Z–A</option><option value="topicAsc">Topic A–Z</option>
            </select>
            <div className="date-presets" role="group" aria-label="Date range shortcuts">
              {([
                ['today', 'Today'],
                ['last7Days', '7 days'],
                ['last30Days', '30 days'],
                ['last90Days', '90 days'],
                ['thisMonth', 'This month'],
                ['thisYear', 'This year'],
                ['thisWeek', 'This week'],
              ] as const).map(([preset, label]) => {
                const active = isDateRangePresetActive(preset, fromDate, throughDate, today)
                return (
                  <button
                    key={preset}
                    type="button"
                    className={active ? 'active' : ''}
                    aria-pressed={active}
                    onClick={() => applyDatePreset(preset)}
                  >{label}</button>
                )
              })}
            </div>
            <label className="date-filter"><span>From</span><input aria-label="Filter sessions from date" type="date" value={fromDate} max={throughDate || undefined} onChange={(event) => setFromDate(event.target.value)} /></label>
            <label className="date-filter"><span>Through</span><input aria-label="Filter sessions through date" type="date" value={throughDate} min={fromDate || undefined} onChange={(event) => setThroughDate(event.target.value)} /></label>
            <label className="date-filter"><span>At least</span><input aria-label="Minimum session duration in minutes" type="number" min={1} max={maxMinutes || 1440} placeholder="min" value={minMinutes} onChange={(event) => setMinMinutes(event.target.value)} /><span>min</span></label>
            <label className="date-filter"><span>At most</span><input aria-label="Maximum session duration in minutes" type="number" min={minMinutes || 1} max={1440} placeholder="max" value={maxMinutes} aria-invalid={!durationRangeValid} onChange={(event) => setMaxMinutes(event.target.value)} /><span>min</span></label>
            {!durationRangeValid && <p className="filter-error" role="status" aria-live="polite">Minimum duration must be less than or equal to maximum.</p>}
            {hasActiveFilters && <button className="clear-filter" type="button" onClick={() => { setQuery(''); setTopicFilter('All'); setFromDate(''); setThroughDate(''); setMinMinutes(''); setMaxMinutes('') }}>Clear filters</button>}
          </div>
        </div>
        {backupMessage && <p className="backup-message" role="status" aria-live="polite">{backupMessage}</p>}
        {importPreview && (
          <div className="import-preview" role="group" aria-label="Review backup import">
            <p>Ready to import {importPreview.additions.length} new {importPreview.additions.length === 1 ? 'session' : 'sessions'}{importPreview.skippedDuplicates > 0 ? `; ${importPreview.skippedDuplicates} duplicate ${importPreview.skippedDuplicates === 1 ? 'ID will' : 'IDs will'} be skipped` : ''}.</p>
            <button type="button" className="export-button" onClick={confirmImport}>Import sessions</button>
            <button type="button" className="cancel-button" onClick={cancelImport}>Cancel</button>
          </div>
        )}
        {visibleSessions.length ? (
          <ul className="session-list">
            {visibleSessions.map((session) => (
              <li className="session-item" key={session.id}>
                <span className={`topic-mark topic-${session.topic.toLowerCase().replaceAll(' ', '-')}`} aria-hidden="true" />
                <div className="session-main"><div className="session-title-row"><h3>{session.title}</h3><span className="session-topic">{session.topic}</span></div>
                  {session.notes && <p className="session-notes">{session.notes}</p>}
                  <div className="session-meta">{session.repository && <span>⌘ {getGithubRepositoryUrl(session.repository)
                    ? <a className="repository-link" href={getGithubRepositoryUrl(session.repository)!} target="_blank" rel="noopener noreferrer">{session.repository}</a>
                    : session.repository}</span>}<time dateTime={session.date}>{new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(`${session.date}T12:00:00`))}</time></div>
                </div>
                <strong className="session-minutes">{session.minutes}<span> min</span></strong>
                <div className="session-actions">
                  <button className="duplicate-button" type="button" aria-label={`Duplicate ${session.title}`} onClick={() => duplicateSession(session)}>Copy</button>
                  <button className="edit-button" type="button" aria-label={`Edit ${session.title}`} onClick={() => editSession(session)}>Edit</button>
                  <button className="delete-button" type="button" aria-label={`Delete ${session.title}`} onClick={() => removeSession(session.id)}>×</button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="empty-state"><span className="empty-icon">✳</span><h3>{sessions.length ? 'No sessions match those filters.' : 'Your log starts with one small step.'}</h3><p>{sessions.length ? 'Change or clear your search and filters to see more sessions.' : 'Add what you worked on today. There is no perfect streak to maintain.'}</p></div>
        )}
        {deleteMessage && (
          <div className="undo-notice" role="status" aria-live="polite">
            <span>{deleteMessage}</span>
            {deletedSession && (
              <button className="undo-button" type="button" onClick={undoDelete} aria-keyshortcuts="Control+Z Meta+Z">
                Undo <kbd>Ctrl/⌘ Z</kbd>
              </button>
            )}
          </div>
        )}
      </section>

      <footer className="footer"><span>devlog<span className="brand-dot">.</span></span><span>Built for steady, honest progress.</span><span>Your data stays in this browser.</span></footer>
    </main>
  )
}

export default App
