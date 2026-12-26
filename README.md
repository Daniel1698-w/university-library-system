# University Library Digital Lending & Automated Fine Management System

Group 05 project for Fundamentals of Software Engineering (SEng 2206), Adama Science and Technology University.

**Live system: [group05-university-library.onrender.com](https://group05-university-library.onrender.com)**

Sign in with one of the [sample accounts](#sample-accounts). The free host sleeps when nobody uses it, so the first visit can take a minute.

## About the project
When a library records lending on paper or in separate files, nobody can quickly see which books are free, late books are noticed late, and fines are calculated by hand. Students who are waiting for a book have no fair queue.

This web system keeps books, members, loans, reservations and fines in one place. It manages the lending of physical books; it does not provide e-books.

## Main features
- **Live availability:** search by title, author, category or ISBN and see how many copies are free.
- **Fast lending desk:** check out and return books with a member ID and a barcode.
- **Automatic fines:** late returns are charged by the day, up to a limit. Staff can record part payments or waive a fine with a reason.
- **Fair reservations:** a returned book is held for the first person waiting.
- **Student account:** students see their own loans, due dates, fines and notices, and can renew books.
- **Reports:** overdue books, borrowing, fines, books and members.
- **Adjustable rules and audit log:** administrators can change the lending rules and see who changed what.

## Screenshots
| Catalogue | Lending desk |
|---|---|
| ![Catalogue showing which books are available](docs/images/catalogue.png) | ![Lending desk after a late return, showing the fine and the hold](docs/images/desk.png) |
| **Student account** | **Reports** |
| ![Student account with a book ready to collect](docs/images/student-account.png) | ![Report of overdue books](docs/images/reports.png) |

## How it is built
The system is one application split into layers. All library rules are in the service layer.

```mermaid
flowchart LR
  A["Browser screens<br/>HTML, CSS, JavaScript"] -->|JSON| B["Routes and role checks<br/>Express"]
  B --> C["Services<br/>library rules"]
  J["Hourly jobs"] --> C
  C --> D[("SQLite database")]
```

It uses Node.js, Express and SQLite. The screens need no build step.

## Run it
You need Node.js 20 or newer.

```bash
npm install
cp .env.example .env
npm start
```

In Windows PowerShell, use `Copy-Item .env.example .env` for the second step. Then open [localhost:3000](http://localhost:3000).

### Sample accounts
These exist only when `DEMO_DATA=true`. Never use sample data for a real library.

| Role | Username | Password |
|---|---|---|
| Student | `STU-001` to `STU-008` | `Student123!` |
| Librarian | `librarian` | `Librarian123!` |
| Administrator | `admin` | `Admin123!` |

Each student shows a different situation:

| Student | What to see |
|---|---|
| `STU-001` | A 20 ETB unpaid fine and a book due tomorrow |
| `STU-002` | An overdue book, 4 days late |
| `STU-003` | Waiting for the book that `STU-002` has |
| `STU-004` | A reserved book ready to collect |
| `STU-005` | Cannot borrow: 35 ETB still unpaid after a part payment |
| `STU-006` | Cannot borrow: already has 5 books |
| `STU-007` | Cannot borrow: membership suspended |
| `STU-008` | A renewed loan, a paid fine and a waived fine |

**Quick check:** sign in as `librarian`, open **Desk** and return `BK-0003-01`. The system charges `STU-002` 20 ETB and holds the book for `STU-003`.

This data is created when the system first starts. The live system goes back to it whenever the free host restarts.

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
scripts/         Backup command
docs/images/     Screenshots for this page
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for how the team works.
