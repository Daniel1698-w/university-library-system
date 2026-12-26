# How we work

## Branches
| Branch | Purpose |
|---|---|
| `main` | Stable version for demonstration |
| `develop` | Reviewed work, ready to be combined |
| `feature/<name>` | One feature, for example `feature/reservations` |
| `fix/<name>` | One bug fix, for example `fix/cancel-reservation` |

## Steps for every task
1. Update your copy: `git switch develop`, then `git pull`.
2. Create a branch: `git switch -c feature/<name>`.
3. Commit small changes with clear messages, such as `Add member edit form`.
4. Run `npm test`.
5. Push: `git push -u origin feature/<name>`.
6. Open a pull request into `develop` and ask another member to review it.
7. Merge only after a review and passing tests.

Merge `develop` into `main` only when the combined version is stable.

Commit from your own GitHub account, using the email linked to it, so your work is credited to you.

## What reviewers check
- It meets the requirement it names.
- Invalid input is handled on the server.
- Only the right role can do it.
- New rules have tests.
