# University Library Digital Lending & Automated Fine Management System

Group 05 project for Fundamentals of Software Engineering. The system manages books and copies, members, lending, reservations and overdue fines.

**Built with:** Node.js, Express, SQLite, and HTML, CSS and JavaScript without a build step.

## Run it
You need Node.js 20 or newer.

```bash
npm install
cp .env.example .env
npm start
```

In Windows PowerShell, use `Copy-Item .env.example .env` for the second step. Then open http://localhost:3000.

### Sample accounts
These exist only when `DEMO_DATA=true`. Never use sample data for a real library.

| Role | Username | Password |
|---|---|---|
| Student | `STU-001`, `STU-002`, `STU-003` | `Student123!` |
| Librarian | `librarian` | `Librarian123!` |
| Administrator | `admin` | `Admin123!` |

Copy barcodes look like `BK-0001-01`: book 1, copy 1.

## What each role can do
| Role | Features |
|---|---|
| Student | Search, reserve, renew, and see loans, fines and notices |
| Librarian | Manage books, copies and members; check out and return; manage reservations; record payments; waive fines; run reports |
| Administrator | Manage staff accounts and lending rules; waive fines; run reports; read the audit log |

## Default lending rules
An administrator can change these. They are **assumed values** until the library confirms them.

| Rule | Default |
|---|---|
| Loan limit and period | 5 books, 14 days |
| Renewal | Once, for 7 days, if nobody is waiting and it is not overdue |
| Fine | 5 ETB a day, up to the book's replacement value, or 500 ETB if none is recorded |
| Borrowing blocked | When unpaid fines are above 20 ETB |
| Hold for a reserved book | 48 hours |

## Tests
```bash
npm test
```

Tests use a temporary database, so they never touch your data.

## Deploy
**Docker**
```bash
SESSION_SECRET=your-long-random-value docker compose up --build
```

**Render:** create a new Blueprint from this repository. `render.yaml` holds the settings. Free hosting has no permanent disk, so it suits demonstrations only.

**A real library** needs `DEMO_DATA=false`, an `ADMIN_PASSWORD`, HTTPS and a permanent disk.

## Back up and restore
`npm run backup` saves a checked copy in `data/backups` and keeps the newest 14. Schedule it daily and copy the files to another machine. To restore, stop the system, delete `library.db-wal` and `library.db-shm`, replace `library.db` with the backup, and start again.

## Project structure
```text
public/          Screens (HTML, CSS, JavaScript)
src/routes/      URLs and role checks
src/services/    Library rules and database queries
src/middleware/  Sign-in, sessions and request checks
src/config/      Database schema and sample data
src/lib/         Dates, money and validation
tests/           Unit and integration tests
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for how the team works.
