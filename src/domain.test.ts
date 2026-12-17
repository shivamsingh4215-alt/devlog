import { describe, expect, it } from 'vitest'
import {
  filterSessions,
  isDurationRangeValid,
  getGoalProgress,
  getCurrentWeekMinutes,
  getCurrentWeekActiveDays,
  shiftDateKey,
  getDateRangePreset,
  getGithubRepositoryUrl,
  isDateRangePresetActive,
  getSessionListSummary,
  formatFocusDuration,
  getBackupImportMessage,
  getBackupImportPlan,
  mergeConcurrentSessions,
  copySessionAsDraft,
  getSessionSaveMessage,
  getCurrentStreak,
  getLongestStreak,
  getSummaryStats,
  getWeeklyActivityLabel,
  getYearActivityCalendar,
  localDateKey,
  quickDurations,
  parseStoredSessions,
  parseSessionDraft,
  parseStoredJournal,
  parseCurrentJournal,
  serializeStoredJournal,
  parseSessionBackup,
  isSessionBackupSizeAllowed,
  maxSessionBackupBytes,
  restoreSession,
  serializeSessionBackup,
  serializeSessionsCsv,
  serializeSessionsMarkdown,
  upsertSession,
  validateSession,
  type CodingSession,
} from './domain'

const today = '2026-12-01'
const session = (overrides: Partial<CodingSession> = {}): CodingSession => ({
  id: 'session-1',
  title: 'Build a responsive header',
  topic: 'Frontend',
  minutes: 45,
  date: today,
  notes: 'Practised flexbox and spacing.',
  repository: 'shivam/site',
  ...overrides,
})

describe('repository links', () => {
  it('links valid owner/repository names only to GitHub', () => {
    expect(getGithubRepositoryUrl('shivam/devlog')).toBe('https://github.com/shivam/devlog')
    expect(getGithubRepositoryUrl('owner/repo name')).toBeNull()
    expect(getGithubRepositoryUrl('https://example.com/repo')).toBeNull()
    expect(getGithubRepositoryUrl('owner/..')).toBeNull()
  })
})

describe('session validation', () => {
  it('keeps every quick duration within the accepted session range', () => {
    expect(quickDurations).toEqual([15, 30, 45, 60])
    for (const minutes of quickDurations) {
      expect(validateSession({ ...session(), minutes }, today)).toBe('')
    }
  })
  it('accepts a complete session with optional notes omitted', () => {
    expect(validateSession({ ...session(), notes: '', repository: '' }, today)).toBe('')
  })

  it('rejects impossible dates, future dates, and invalid durations', () => {
    expect(validateSession({ ...session(), date: '2025-02-29' }, today)).toMatch(/valid session date/)
    expect(validateSession({ ...session(), date: '2026-12-02' }, today)).toMatch(/future/)
    expect(validateSession({ ...session(), minutes: 1.5 }, today)).toMatch(/whole number/)
  })
})

describe('session draft recovery', () => {
  it('restores an incomplete but structurally valid draft', () => {
    const draft = { ...session(), title: '' }
    delete (draft as Partial<CodingSession>).id
    expect(parseSessionDraft(draft, today)).toEqual(draft)
  })

  it('rejects malformed, oversized, and future-dated drafts', () => {
    const draft = { title: '', topic: 'Frontend', minutes: 30, date: today, notes: '', repository: '' }
    expect(parseSessionDraft({ ...draft, topic: 'Unknown' }, today)).toBeNull()
    expect(parseSessionDraft({ ...draft, minutes: 0 }, today)).toBeNull()
    expect(parseSessionDraft({ ...draft, date: '2026-12-02' }, today)).toBeNull()
    expect(parseSessionDraft({ ...draft, title: 'x'.repeat(101) }, today)).toBeNull()
  })
})

describe('date shifting', () => {
  it('moves date keys across month, leap-day, and year boundaries', () => {
    expect(shiftDateKey('2026-12-14', -7)).toBe('2026-12-07')
    expect(shiftDateKey('2024-03-01', -1)).toBe('2024-02-29')
    expect(shiftDateKey('2026-12-31', 1)).toBe('2027-01-01')
  })
})

describe('weekly activity labels', () => {
  it('includes the selected measure and each day value', () => {
    const week = [
      { label: 'Mon', date: '2026-11-30', minutes: 30, sessions: 2 },
      { label: 'Tue', date: '2026-12-01', minutes: 0, sessions: 0 },
    ]
    expect(getWeeklyActivityLabel(week, 'minutes')).toBe('Coding minutes for the last seven days: Mon 2026-11-30: 30, Tue 2026-12-01: 0')
    expect(getWeeklyActivityLabel(week, 'sessions')).toBe('Coding sessions for the last seven days: Mon 2026-11-30: 2, Tue 2026-12-01: 0')
  })
})

describe('current week focus minutes', () => {
  it('counts from Monday through today and excludes other dates', () => {
    expect(getCurrentWeekMinutes([
      session({ id: 'monday', minutes: 30, date: '2026-11-30' }),
      session({ id: 'sunday', minutes: 60, date: '2026-11-29' }),
      session({ id: 'future', minutes: 90, date: '2026-12-02' }),
    ], today)).toBe(30)
  })
})

describe('current week active days', () => {
  it('counts distinct dates from Monday through today only', () => {
    expect(getCurrentWeekActiveDays([
      session({ id: 'monday-1', date: '2026-11-30' }),
      session({ id: 'monday-2', date: '2026-11-30' }),
      session({ id: 'sunday', date: '2026-11-29' }),
      session({ id: 'future', date: '2026-12-02' }),
    ], today)).toBe(1)
  })
})

describe('goal progress', () => {
  it('reports remaining values and caps visual progress at the target', () => {
    expect(getGoalProgress(240, 300)).toEqual({
      value: 240, target: 300, percent: 80, remaining: 60, reached: false,
    })
    expect(getGoalProgress(360, 300)).toEqual({
      value: 360, target: 300, percent: 100, remaining: 0, reached: true,
    })
  })

  it('rejects invalid targets and normalizes negative or non-finite values', () => {
    expect(getGoalProgress(0, 0)).toBeNull()
    expect(getGoalProgress(-5, 60)?.value).toBe(0)
    expect(getGoalProgress(Number.NaN, 60)?.value).toBe(0)
  })
})

describe('duration filter validation', () => {
  it('accepts empty, equal, and ordered bounds while rejecting conflicts', () => {
    expect(isDurationRangeValid()).toBe(true)
    expect(isDurationRangeValid(30)).toBe(true)
    expect(isDurationRangeValid(30, 30)).toBe(true)
    expect(isDurationRangeValid(15, 60)).toBe(true)
    expect(isDurationRangeValid(60, 15)).toBe(false)
    expect(isDurationRangeValid(Number.NaN, 60)).toBe(false)
    expect(isDurationRangeValid(15, Number.POSITIVE_INFINITY)).toBe(false)
  })
})

describe('session summaries', () => {
  it('counts consecutive active days across a month boundary', () => {
    const sessions = [
      session({ date: '2026-11-30' }),
      session({ id: 'two', date: '2026-11-29' }),
      session({ id: 'three', date: '2026-11-28' }),
    ]
    expect(getCurrentStreak(sessions, today)).toBe(3)
  })

  it('allows a streak to continue until the end of the current day', () => {
    expect(getCurrentStreak([session({ date: '2026-11-30' })], today)).toBe(1)
    expect(getCurrentStreak([session({ date: '2026-11-29' })], today)).toBe(0)
  })

  it('finds the longest historical streak across gaps and ignores duplicates or invalid dates', () => {
    const sessions = [
      session({ id: 'first', date: '2026-11-28' }),
      session({ id: 'second', date: '2026-11-29' }),
      session({ id: 'duplicate', date: '2026-11-29' }),
      session({ id: 'gap', date: '2026-12-01' }),
      session({ id: 'invalid', date: '2026-02-30' }),
      session({ id: 'later', date: '2026-12-02' }),
      session({ id: 'latest', date: '2026-12-03' }),
    ]

    expect(getLongestStreak(sessions)).toBe(3)
  })

  it('totals current week sessions by topic from Monday through today', () => {
    const stats = getSummaryStats([
      session({ id: 'monday', topic: 'Frontend', minutes: 30, date: '2026-11-30' }),
      session({ id: 'today-frontend', topic: 'Frontend', minutes: 15, date: today }),
      session({ id: 'today-algorithms', topic: 'Algorithms', minutes: 60, date: today }),
      session({ id: 'sunday', topic: 'Backend', minutes: 50, date: '2026-11-29' }),
      session({ id: 'future', topic: 'DevOps', minutes: 20, date: '2026-12-02' }),
    ], today)

    expect(stats.topicTotalsThisWeek).toEqual([
      { topic: 'Frontend', minutes: 45, sessions: 2 },
      { topic: 'Algorithms', minutes: 60, sessions: 1 },
    ])
  })

  it('builds a seven-day chart and separates today from weekly totals', () => {
    const stats = getSummaryStats([
      session({ minutes: 30, date: '2026-11-30' }),
      session({ id: 'today-2', minutes: 25, date: today }),
    ], today)
    expect(stats.week).toHaveLength(7)
    expect(stats.totalMinutes).toBe(55)
    expect(stats.averageSessionMinutes).toBe(28)
    expect(stats.todayMinutes).toBe(25)
    expect(stats.weekMinutes).toBe(55)
    expect(stats.weekSessions).toBe(2)
    expect(stats.week.find((day) => day.date === today)?.sessions).toBe(1)
    expect(stats.activeDays).toBe(2)
    expect(stats.longestStreak).toBe(2)
  })
})

describe('year activity calendar', () => {
  it('includes leap days, aggregates same-day sessions, and marks intensity', () => {
    const calendar = getYearActivityCalendar([
      session({ id: 'first', date: '2024-02-29', minutes: 30 }),
      session({ id: 'second', date: '2024-02-29', minutes: 45 }),
      session({ id: 'later', date: '2024-03-01', minutes: 10 }),
    ], 2024, '2024-03-01')
    const days = calendar.filter((day): day is NonNullable<typeof day> => day !== null)

    expect(days).toHaveLength(61)
    expect(calendar[0]?.date).toBe('2024-01-01')
    expect(days.find((day) => day.date === '2024-02-29')).toMatchObject({ sessions: 2, minutes: 75, level: 4 })
    expect(days.find((day) => day.date === '2024-03-01')?.level).toBe(2)
    const minuteCalendar = getYearActivityCalendar([
      session({ id: 'first', date: '2024-02-29', minutes: 30 }),
      session({ id: 'second', date: '2024-02-29', minutes: 45 }),
      session({ id: 'later', date: '2024-03-01', minutes: 10 }),
    ], 2024, '2024-03-01', 'minutes')
    expect(minuteCalendar.find((day) => day?.date === '2024-03-01')?.level).toBe(1)
  })

  it('pads the start of the calendar to Monday and includes the full past year', () => {
    const calendar = getYearActivityCalendar([], 2023, '2026-12-17')
    expect(calendar[0]).toBeNull()
    expect(calendar.filter((day) => day !== null)).toHaveLength(365)
  })

  it('stops the current year at today and rejects future years', () => {
    expect(getYearActivityCalendar([], 2026, '2026-12-01').filter((day) => day !== null)).toHaveLength(335)
    expect(getYearActivityCalendar([], 2027, '2026-12-01')).toEqual([])
  })
})

describe('duration filters', () => {
  it('includes both duration boundaries and combines them with other filters', () => {
    const sessions = [
      session({ id: 'short', minutes: 15 }),
      session({ id: 'middle', minutes: 30 }),
      session({ id: 'long', minutes: 60 }),
    ]
    expect(filterSessions(sessions, '', 'All', '', '', 'newest', 30, 60).map((item) => item.id))
      .toEqual(['long', 'middle'])
    expect(filterSessions(sessions, '', 'All', '', '', 'newest', 31).map((item) => item.id))
      .toEqual(['long'])
    expect(filterSessions(sessions, '', 'All', '', '', 'newest', undefined, 29).map((item) => item.id))
      .toEqual(['short'])
  })
})

describe('Markdown session export', () => {
  it('summarizes selected sessions and escapes Markdown table cells', () => {
    const report = serializeSessionsMarkdown([
      session({ title: 'Build | polish', notes: 'Line one\nLine two', minutes: 75 }),
    ], today)
    expect(report).toContain('Sessions: 1')
    expect(report).toContain('Focus time: 1h 15m')
    expect(report).toContain('| 2026-12-01 | Build \\| polish | Frontend | 75 | Line one<br>Line two | shivam/site |')
    const unsafe = serializeSessionsMarkdown([session({ notes: '<img src=x onerror=alert(1)> & A|B' })], today)
    expect(unsafe).toContain('&lt;img src=x onerror=alert(1)&gt; &amp; A\\|B')
  })

  it('exports an empty report with zero totals', () => {
    expect(serializeSessionsMarkdown([], today)).toContain('Focus time: 0 min')
  })
})

describe('CSV session export', () => {
  it('escapes quotes and line breaks and neutralizes formula cells', () => {
    const csv = serializeSessionsCsv([session({ title: '=SUM(A1:A2)', notes: 'Said "hello"\nnext' })])
    expect(csv).toContain("\"'=SUM(A1:A2)\"")
    expect(csv).toContain('"Said ""hello""\nnext"')
    expect(csv.startsWith('\uFEFF"Title","Topic","Minutes","Date","Notes","Repository"\r\n')).toBe(true)
  })
})

describe('backup import plans', () => {
  it('rechecks current IDs and skips duplicates while preserving new entries', () => {
    const incoming = [session({ id: 'already-added' }), session({ id: 'new', title: 'Review graph traversal' })]
    expect(getBackupImportPlan([session({ id: 'already-added' })], incoming)).toEqual({
      additions: [incoming[1]],
      skippedDuplicates: 1,
    })
  })

  it('skips duplicate IDs inside the incoming list', () => {
    const first = session({ id: 'new' })
    expect(getBackupImportPlan([], [first, first])).toEqual({
      additions: [first],
      skippedDuplicates: 1,
    })
  })
})

describe('backup import feedback', () => {
  it('reports imported and duplicate session counts clearly', () => {
    expect(getBackupImportMessage(2, 1)).toBe('Imported 2 sessions; skipped 1 duplicate session; existing sessions were kept.')
    expect(getBackupImportMessage(0, 2)).toBe('No new sessions imported; skipped 2 duplicate sessions; existing sessions were kept.')
    expect(getBackupImportMessage(1, 0)).toBe('Imported 1 session; existing sessions were kept.')
  })
})

describe('JSON session backups', () => {
  it('allows files up to 5 MB and rejects oversized or invalid sizes', () => {
    expect(isSessionBackupSizeAllowed(0)).toBe(true)
    expect(isSessionBackupSizeAllowed(maxSessionBackupBytes)).toBe(true)
    expect(isSessionBackupSizeAllowed(maxSessionBackupBytes + 1)).toBe(false)
    expect(isSessionBackupSizeAllowed(-1)).toBe(false)
    expect(isSessionBackupSizeAllowed(Number.NaN)).toBe(false)
  })
  const exportedAt = new Date('2026-12-04T12:30:00.000Z')

  it('exports an empty journal with a version and timestamp', () => {
    expect(JSON.parse(serializeSessionBackup([], exportedAt))).toEqual({
      format: 'devlog-backup',
      version: 1,
      exportedAt: '2026-12-04T12:30:00.000Z',
      sessions: [],
    })
  })


  it('imports a valid backup only after validating all sessions', () => {
    const backup = {
      ...JSON.parse(serializeSessionBackup([session(), session({ id: 'second', title: 'Review tree traversal' })], exportedAt)),
    }

    expect(parseSessionBackup(backup, today)).toEqual({ ok: true, sessions: [session(), session({ id: 'second', title: 'Review tree traversal' })] })
  })

  it('rejects unsupported, malformed, invalid, and duplicate backup data as a whole', () => {
    const valid = JSON.parse(serializeSessionBackup([session()], exportedAt))
    expect(parseSessionBackup({ ...valid, version: 2 }, today).ok).toBe(false)
    expect(parseSessionBackup({ ...valid, sessions: [session(), { id: 'broken' }] }, today)).toEqual({
      ok: false,
      error: 'Session 2 has invalid or unsupported data.',
    })
    expect(parseSessionBackup({ ...valid, sessions: [session(), session()] }, today)).toEqual({
      ok: false,
      error: 'The backup contains duplicate session IDs.',
    })
  })

  it('accepts an empty backup and rejects a future dated session', () => {
    expect(parseSessionBackup(JSON.parse(serializeSessionBackup([], exportedAt)), today)).toEqual({ ok: true, sessions: [] })
    const future = JSON.parse(serializeSessionBackup([session({ date: '2026-12-02' })], exportedAt))
    expect(parseSessionBackup(future, today).ok).toBe(false)
  })

  it('exports every session with all saved fields', () => {
    const entries = [session(), session({ id: 'second', title: 'Review tree traversal' })]
    const backup = JSON.parse(serializeSessionBackup(entries, exportedAt))

    expect(backup.sessions).toEqual(entries)
    expect(backup.sessions).toHaveLength(2)
    expect(backup.format).toBe('devlog-backup')
    expect(backup.version).toBe(1)
  })
})

describe('date range shortcuts', () => {
  it('returns today, the trailing seven days, and a Monday-based week', () => {
    expect(getDateRangePreset('today', '2026-12-10')).toEqual({ from: '2026-12-10', through: '2026-12-10' })
    expect(getDateRangePreset('last7Days', '2026-12-10')).toEqual({ from: '2026-12-04', through: '2026-12-10' })
    expect(getDateRangePreset('last30Days', '2026-12-10')).toEqual({ from: '2026-11-11', through: '2026-12-10' })
    expect(getDateRangePreset('last90Days', '2026-12-16')).toEqual({ from: '2026-09-18', through: '2026-12-16' })
    expect(getDateRangePreset('thisYear', '2026-12-16')).toEqual({ from: '2026-01-01', through: '2026-12-16' })
    expect(getDateRangePreset('thisWeek', '2026-12-10')).toEqual({ from: '2026-12-07', through: '2026-12-10' })
    expect(getDateRangePreset('thisWeek', '2026-12-01')).toEqual({ from: '2026-11-30', through: '2026-12-01' })
    expect(getDateRangePreset('thisMonth', '2026-12-12')).toEqual({ from: '2026-12-01', through: '2026-12-12' })
    expect(getDateRangePreset('thisMonth', '2027-01-01')).toEqual({ from: '2027-01-01', through: '2027-01-01' })
  })

  it('marks only an exactly matching shortcut as active', () => {
    expect(isDateRangePresetActive('last7Days', '2026-12-04', '2026-12-10', '2026-12-10')).toBe(true)
    expect(isDateRangePresetActive('last7Days', '2026-12-03', '2026-12-10', '2026-12-10')).toBe(false)
    expect(isDateRangePresetActive('today', '', '', '2026-12-10')).toBe(false)
  })
})

describe('focus duration formatting', () => {
  it('shows short totals in minutes and longer totals in hours and minutes', () => {
    expect(formatFocusDuration(0)).toBe('0 min')
    expect(formatFocusDuration(45)).toBe('45 min')
    expect(formatFocusDuration(60)).toBe('1h')
    expect(formatFocusDuration(125)).toBe('2h 5m')
  })
})

describe('session list summary', () => {
  it('totals only the sessions in the supplied list', () => {
    expect(getSessionListSummary([session({ minutes: 20 }), session({ id: 'second', minutes: 35 })])).toEqual({
      sessionCount: 2,
      totalMinutes: 55,
    })
    expect(getSessionListSummary([])).toEqual({ sessionCount: 0, totalMinutes: 0 })
  })
})

describe('session storage and filtering', () => {
  it('returns a clear confirmation for new and edited sessions', () => {
    expect(getSessionSaveMessage('create')).toBe('Session saved.')
    expect(getSessionSaveMessage('edit')).toBe('Session updated.')
  })

  it('falls back when the current journal text is invalid but preserves valid empty journals', () => {
    expect(parseCurrentJournal('{broken json')).toBeNull()
    expect(parseCurrentJournal(JSON.stringify({ version: 2, sessions: [] }))).toEqual([])
  })

  it('migrates legacy session arrays and reads versioned journal data', () => {
    const entries = [session()]
    expect(parseStoredJournal(entries)).toEqual({ sessions: entries, needsMigration: true })
    expect(parseStoredJournal(JSON.parse(serializeStoredJournal(entries)))).toEqual({ sessions: entries, needsMigration: false })
  })

  it('ignores malformed, future, and duplicate-ID records when restoring saved sessions', () => {
    expect(parseStoredSessions([session(), { id: 'broken' }, session({ id: 'later', date: '2099-01-01' })])).toEqual([session()])
    expect(parseStoredSessions([session(), session({ title: 'Duplicate record' })])).toEqual([session()])
    expect(parseStoredSessions({ nope: true })).toEqual([])
  })

  it('searches notes and repository names, filters by topic, and sorts newest first', () => {
    const older = session({ id: 'old', title: 'Array practice', topic: 'Algorithms', date: '2026-11-20', notes: 'Two pointers' })
    const newer = session({ id: 'new', title: 'Polish the header', date: today })
    expect(filterSessions([older, newer], 'two pointers', 'All').map((item) => item.id)).toEqual(['old'])
    expect(filterSessions([older, newer], 'Algorithms Nov 20', 'All').map((item) => item.id)).toEqual(['old'])
    expect(filterSessions([older, newer], 'Algorithms missing', 'All')).toEqual([])
    expect(filterSessions([older, newer], '2026-11-20', 'All').map((item) => item.id)).toEqual(['old'])
    expect(filterSessions([older], 'Nov 20, 2026', 'All').map((item) => item.id)).toEqual(['old'])
    expect(filterSessions([older, newer], '45', 'All').map((item) => item.id)).toEqual(['new', 'old'])
    expect(filterSessions([older, newer], '', 'Frontend').map((item) => item.id)).toEqual(['new'])
    expect(filterSessions([older, newer], '', 'All').map((item) => item.id)).toEqual(['new', 'old'])
    expect(filterSessions([older, newer], '', 'All', '2026-11-25', today).map((item) => item.id)).toEqual(['new'])
    expect(filterSessions([older, newer], 'header', 'All', '2026-11-25', today).map((item) => item.id)).toEqual(['new'])
    expect(filterSessions([older, newer], '', 'All', '', '', 'oldest').map((item) => item.id)).toEqual(['old', 'new'])
    const brief = session({ id: 'brief', minutes: 15 })
    const extended = session({ id: 'extended', minutes: 90 })
    expect(filterSessions([brief, extended], '', 'All', '', '', 'longest').map((item) => item.id)).toEqual(['extended', 'brief'])
    expect(filterSessions([brief, extended], '', 'All', '', '', 'shortest').map((item) => item.id)).toEqual(['brief', 'extended'])
    const beta = session({ id: 'beta', title: 'beta task' })
    const alpha = session({ id: 'alpha', title: 'Alpha task' })
    expect(filterSessions([beta, alpha], '', 'All', '', '', 'titleAsc').map((item) => item.id)).toEqual(['alpha', 'beta'])
    expect(filterSessions([beta, alpha], '', 'All', '', '', 'titleDesc').map((item) => item.id)).toEqual(['beta', 'alpha'])
    const sameDateAlpha = session({ id: 'same-alpha', title: 'Alpha task', date: today })
    const sameDateBeta = session({ id: 'same-beta', title: 'Beta task', date: today })
    expect(filterSessions([sameDateBeta, sameDateAlpha], '', 'All').map((item) => item.id)).toEqual(['same-alpha', 'same-beta'])
    const algorithms = session({ id: 'algorithms', topic: 'Algorithms', date: today })
    const backend = session({ id: 'backend', topic: 'Backend', date: '2026-11-30' })
    const frontend = session({ id: 'frontend', topic: 'Frontend', date: today })
    expect(filterSessions([frontend, backend, algorithms], '', 'All', '', '', 'topicAsc').map((item) => item.id))
      .toEqual(['algorithms', 'backend', 'frontend'])
    const sameDuration = session({ id: 'same-duration', title: 'Another task', minutes: 45, date: '2026-11-30' })
    expect(filterSessions([sameDateBeta, sameDuration], '', 'All', '', '', 'longest').map((item) => item.id)).toEqual(['same-beta', 'same-duration'])
  })

  it('formats the local calendar day instead of shifting to UTC', () => {
    expect(localDateKey(new Date(2026, 11, 1, 0, 15))).toBe('2026-12-01')
  })

  it('copies a session into a new draft dated today without its ID', () => {
    expect(copySessionAsDraft(session(), '2026-12-10')).toEqual({
      title: 'Build a responsive header',
      topic: 'Frontend',
      minutes: 45,
      date: '2026-12-10',
      notes: 'Practised flexbox and spacing.',
      repository: 'shivam/site',
    })
  })

  it('updates an existing session in place without creating a duplicate', () => {
    const original = session({ id: 'original', title: 'Read about arrays' })
    const other = session({ id: 'other', title: 'Fix a CSS layout', date: '2026-11-30' })
    const updated = { ...original, title: 'Solve a sliding window problem', minutes: 60 }

    expect(upsertSession([original, other], updated)).toEqual([updated, other])
  })

  it('preserves independent session additions made in another tab', () => {
    const base = [session({ id: 'base' })]
    const local = session({ id: 'local' })
    const remote = session({ id: 'remote' })
    expect(mergeConcurrentSessions(base, [local, ...base], [remote, ...base])).toEqual([local, remote, ...base])
  })

  it('applies a local deletion while preserving unrelated remote additions', () => {
    const first = session({ id: 'first' })
    const removed = session({ id: 'removed' })
    const remote = session({ id: 'remote' })
    expect(mergeConcurrentSessions([first, removed], [first], [remote, first, removed])).toEqual([remote, first])
  })

  it('keeps a remote edit when the local tab did not change that session', () => {
    const original = session({ id: 'shared' })
    const edited = { ...original, title: 'Remote edit' }
    const remoteNew = session({ id: 'remote' })
    expect(mergeConcurrentSessions([original], [original], [remoteNew, edited])).toEqual([remoteNew, edited])
  })

  it('adds a new session at the beginning of the log', () => {
    const previous = session({ id: 'previous', title: 'Read about arrays' })
    const added = session({ id: 'added', title: 'Practise binary search' })

    expect(upsertSession([previous], added)).toEqual([added, previous])
  })

  it('restores a deleted session at its original position and avoids duplicates', () => {
    const first = session({ id: 'first' })
    const removed = session({ id: 'removed' })
    const last = session({ id: 'last' })

    expect(restoreSession([first, last], removed, 1)).toEqual([first, removed, last])
    expect(restoreSession([first, removed, last], removed, 1)).toEqual([first, removed, last])
  })
})
