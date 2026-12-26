# University Library Digital Lending & Automated Fine Management System

A beginner-friendly full-stack prototype built with HTML, CSS, JavaScript, Node.js, Express, and SQLite. It follows the layered MVC approach described in Deliverables 2 and 3.

## Requirements
- Node.js 20 or newer
- npm

## Run locally
1. Extract the ZIP and open the `library-system` folder in IntelliJ IDEA.
2. Open the IntelliJ terminal in that folder.
3. Install packages:
   ```bash
   npm install
   ```
4. Copy `.env.example` to `.env` and change `SESSION_SECRET` to a long random value. On Windows PowerShell:
   ```powershell
   Copy-Item .env.example .env
   ```
5. Start the application:
   ```bash
   npm start
   ```
6. Open http://localhost:3000 in your browser.

The SQLite database and session database are created automatically in the `data` folder on first run.

## Demonstration accounts
| Role | Email | Password |
|---|---|---|
| Librarian | `admin@library.local` | `Admin123!` |
| Student | `student@library.local` | `Student123!` |

Change/remove these demo credentials before any real deployment. The app seeds these accounts only when the users table is empty.

## Main features
- Student registration and login; librarian/student role separation.
- Book catalogue search and librarian book CRUD.
- Student/member listing for librarians.
- Book issue and return, with a five-active-loan limit and configurable loan period.
- Reservations for books with no available copies.
- Overdue fine assessment when a book is returned; partial and full payment records.
- Librarian dashboard reports.

## Configuration
Edit `.env`:
- `PORT`: web server port (default 3000)
- `SESSION_SECRET`: secret used to sign sessions (must be changed)
- `DATABASE_FILE`: SQLite database path
- `LOAN_DAYS`: default loan period (14 days)
- `FINE_PER_DAY`: fine amount per overdue day (5)
- `CURRENCY`: display currency setting (the starter interface currently displays ETB)

**Important:** The 14-day loan period, ETB 5/day fine, five-book borrowing limit, and cash payment method are prototype defaults, not confirmed university policy. Confirm these with the library and supervisor before acceptance. The fine is assessed when a loan is returned; this prototype does not yet create daily accruing fine rows for books that remain overdue.

## Project structure
```text
src/
  config/database.js       SQLite connection and schema
  controllers/             Request handling
  middleware/auth.js       Authentication and role checks
  models/                  Data access functions
  routes/                  REST API routes
  services/fineService.js  Fine calculation rules
  server.js                Express application entry point
public/
  index.html
  css/styles.css
  js/app.js
```

## API overview
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- `GET /api/books`, `POST /api/books`, `PUT /api/books/:id`, `DELETE /api/books/:id`
- `GET /api/members`
- `GET /api/loans`, `POST /api/loans`, `POST /api/loans/:id/return`
- `GET /api/reservations`, `POST /api/reservations`, `DELETE /api/reservations/:id`
- `GET /api/fines`, `POST /api/fines/:id/payments`
- `GET /api/reports`

## Git / GitHub workflow
```bash
git init
git add .
git commit -m "Initial library management system"
git branch -M main
git remote add origin YOUR_GITHUB_REPOSITORY_URL
git push -u origin main
```
For group work, create feature branches from `develop`, submit pull requests, request a teammate review, and merge only after tests and manual checks pass.

## Before real deployment
This is an educational prototype, not a production-ready university service. Add CSRF protection, rate limiting, password reset, email verification, audit logs, automated backups, stronger session-secret management, HTTPS, database migration/versioning, comprehensive tests, and an approved payment workflow. Confirm borrowing, reservation, and fine policies. Do not expose the demo accounts to the public internet.
