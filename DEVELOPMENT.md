# Daily development routine

The goal is to build a dependable habit and a portfolio-quality app. A green contribution square is a side effect of real work, never the task itself.

## A focused session

1. Pick one small item from the roadmap or open an issue for a real bug or idea.
2. Read the relevant code and write down the expected behavior before editing.
3. Implement one vertical slice: interface, domain behavior, and a test where it applies.
4. Run `npm run check` and look at the change in the browser.
5. Save a short session note in Devlog with what changed and what you learned.
6. Commit when the change is coherent and explainable. One useful commit is enough; there is no daily commit quota.

If there is no time to code, leave the graph alone. Do not backdate work, generate placeholder commits, or log a session that did not happen.

## Practice roadmap

Each item is a separate practice session, not a deadline. Skip or split any item that grows too large.

### Week 1 — reliable entries

- [x] Add an edit flow for an existing session, with the same validation as new entries.
- [x] Add a clear success message after saving or updating a session.
- [x] Add a confirmation-free undo action for accidental deletion, with keyboard support.
- [x] Export the journal as a versioned JSON backup and test empty and populated exports.
- [x] Add a safe import flow that validates every record before saving anything.

### Week 2 — useful reflection

- [x] Add topic totals for the current week.
- [x] Let the activity chart switch between minutes and sessions.
- [x] Add an inclusive date-range filter for the session list.
- [x] Add a storage version and a migration test before changing the saved format.
- [x] Review narrow mobile layouts and wrap long notes and repository names to prevent horizontal overflow.

### Week 3 — smoother logging

- [x] Add quick duration buttons to speed up session logging.

## Weekly review

At the end of a week, review the actual entries: what was practised, what got easier, and what should be the next small challenge. A streak is only a display of logged dates; it is not a measure of skill.
