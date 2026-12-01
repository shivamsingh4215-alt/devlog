# Contributing

Thanks for helping improve Devlog. Keep changes focused on making the journal more useful, accessible, or reliable.

## Before changing code

- Search existing issues and source files so fixes do not duplicate existing work.
- For a larger feature, describe the user problem and the smallest useful solution in an issue first.
- Do not add analytics, a remote service, or account system without discussing the privacy trade-off in the issue.

## Local checks

```sh
npm ci
npm run check
```

For UI changes, also open the app at desktop and mobile widths and check keyboard focus, labels, empty states, and error messages.

## Pull request checklist

- [ ] The change solves a clear user problem.
- [ ] Tests cover new or changed domain behavior.
- [ ] `npm run check` passes.
- [ ] README or development notes are updated when behavior or setup changes.
- [ ] No personal session data, secrets, generated build files, or unrelated changes are included.

Use a short commit message that says what changed. There is no required number of commits or contribution activity target.

