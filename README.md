# devlog

**Small steps. Real progress.** A private coding journal for recording practice sessions, noticing patterns, and keeping your next learning step visible.

Devlog runs entirely in your browser. Session data is stored in local storage on the device where you use it; there is no account, server, analytics, or automatic GitHub activity.

## Features

- Log a session with a short description, topic, minutes, date, repository, and learning note; repository names in owner/repo format link to GitHub. Choose a common duration with one click and see title/note character counts.
- Edit a saved session without creating a duplicate entry, or copy one into a new draft for today.
- Undo an accidental deletion with the Undo button or Ctrl/⌘+Z.
- See total focus time and average session length, active days, current and longest practice streaks, a seven-day activity chart, and a year-at-a-glance calendar with month and weekday labels, session-count or focus-minute intensity, and clickable active days that filter the journal.
- Review this week’s session and focus-minute totals by topic (Monday through today), and track progress against adjustable weekly focus-minute and active-day goals.
- Search one or more words across titles, notes, repositories, dates in ISO or readable form, and minutes with Ctrl/⌘+K; clear the search with Escape or its clear button; filter by topic, inclusive date range (with Today, 7 days, 30 days, 90 days, This month, This year, and This week shortcuts that mark the selected range), and duration range, clear filters together, sort by date, duration, title, or topic, and see matching session totals with focus time formatted in hours and minutes.
- Keep entries between visits with browser local storage; changes appear in other open tabs on the same browser, unfinished new-session drafts recover after a refresh, and older saved journals are migrated to the current version when opened.
- Download a versioned JSON backup or spreadsheet-friendly UTF-8 CSV of all saved sessions, even while the list is filtered; export versioned JSON and CSV files or a Markdown report containing only the currently visible sessions.
- Preview a Devlog JSON backup up to 5 MB after validating every session; confirm before importing new IDs, while existing entries are kept.
- Validate dates and durations, and ignore malformed saved records when loading.
- Use a responsive dashboard on desktop and mobile with accessible status updates for changing session filters.

## Coding practice

Solutions are kept as dated, reviewable practice work with an explanation and tests. Today's entry is [3500 — Minimum Cost to Divide Array Into Subarrays](practice/leetcode/3500/README.md), implemented in [Python](practice/leetcode/3500/solution.py).

## Run locally

Requirements: Node.js 24 or newer and npm.

```sh
npm install
npm run dev
```

Vite prints a local URL to open in your browser. To check the project before sharing a change:

```sh
npm run check
```

`check` runs linting, the domain test suite, and a production build. You can run each step separately with `npm run lint`, `npm test`, or `npm run build`. GitHub Actions also runs the LeetCode practice tests.

## How the streak works

A day counts when at least one valid session exists for that local calendar date. A streak may continue through today if the previous day was active, so the counter does not reset just because you have not coded yet today. Logging earlier dates is supported; future dates are rejected.

## Privacy and storage

Journal entries sync between open tabs on the same browser. Unfinished new-session drafts and weekly goals stay in local storage and are recovered on reload; none of this data syncs across devices. Clearing this site's browser data removes them. Importing a backup validates the complete file before saving and skips IDs already in your journal, so it never replaces existing entries. This app does not create Git commits or claim that a coding session happened; each entry is a note you add yourself.

## Next steps

See [DEVELOPMENT.md](DEVELOPMENT.md) for the daily practice routine and the first two-week roadmap. Contributions should make the app more useful or reliable; see [CONTRIBUTING.md](CONTRIBUTING.md) before opening a change.

## Tech

React, TypeScript, Vite, Vitest, and CSS. No backend or third-party UI framework is required.
