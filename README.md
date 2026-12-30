# Folio · Kanban Board

Folio is a full-stack Kanban workspace for organizing tasks into boards, columns, and cards. Administrators share boards and assign permissions through roles. Team members can move tasks between columns without needing permission to change their content.

> **Access model** — A user with `board.read` can see their own boards and boards whose creator currently has the `Admin` role. This permission also allows drag-and-drop. There is no per-board membership list.

## Technology

| Layer | Stack | Responsibility |
| --- | --- | --- |
| Frontend | Next.js 16 App Router, React 19, JavaScript, CSS, Lucide | Forms, board interactions, and permission-aware controls |
| Backend | Node.js, Express 5 | HTTP routes, validation, authorization, and transactions |
| Database | PostgreSQL, node-postgres (`pg`) | Connection pooling, parameterized SQL, constraints, and persistent sessions |
| Authentication | bcrypt, Node.js crypto, Nodemailer, SMTP | Password hashing, email verification codes, and delivery |
| Access control | React Context, Express middleware, PostgreSQL | Role-based access control (RBAC) |
| Schema management | Custom JavaScript schema builder and migration runner | Generate SQL from metadata and apply versioned changes |

## Run locally

Use Node.js 22 or newer, npm, a running PostgreSQL server, and an SMTP account that can send email. The commands below use PowerShell.

### 1. Install the backend

```powershell
git clone https://github.com/vaishnavi-cloudstock/kanban-board.git
cd kanban-board/backend
npm ci
Copy-Item .env.example .env
```

Copy the template only on first setup. Keep real credentials in the ignored `backend/.env` file. Create an empty database named `backend_db` in PostgreSQL, or point `DB_NAME` at an existing project database. The migration runner creates tables inside that database.

| Setting | What to enter |
| --- | --- |
| `DB_HOST`, `DB_PORT`, `DB_NAME` | PostgreSQL host, port, and database name |
| `DB_USER`, `DB_PASSWORD` | Database credentials with permission to create tables and indexes |
| `DB_SSL`, `DB_POOL_MAX` | Local defaults are `false` and `10` |
| `SMTP_HOST`, `SMTP_PORT` | Outgoing mail server and port. Port 587 uses STARTTLS and 465 uses implicit TLS |
| `SMTP_USER`, `SMTP_PASS` | SMTP login and provider-issued password |
| `SMTP_FROM` | Authorized sender address. Defaults to `SMTP_USER` |
| `PORT` | Optional Express port, default `3000` |

### 2. Initialize PostgreSQL and start Express

Run these commands from `backend/`.

```powershell
npm run db:test
npm run migrate
npm run seed:admin
npm run dev
```

Leave `ADMIN_EMAIL` unset during first setup. The initial seed creates the Admin role and links the predefined permissions. Open [the backend](http://localhost:3000) to check that Express is running.

### 3. Start Next.js

In a second terminal, from the repository root, run the following.

```powershell
cd frontend
npm ci
npm run dev
```

Open [Folio](http://localhost:3001). If Express runs elsewhere, set `BACKEND_URL` in `frontend/.env.local` and restart Next.js. The default is `http://127.0.0.1:3000`.

### 4. Assign the first administrator

Register in Folio and complete the email code challenge. In a terminal inside `backend/`, replace the example address with the verified account and run the command below.

```powershell
npm run seed:admin -- admin@example.com
```

Refresh Folio. Open **Admin → Roles** to create a role and select permissions. Use **Admin → Users** to assign it. New accounts start without roles. The seed requires an active user with a session record from a completed sign-in.

## How a request works

```mermaid
flowchart LR
  A[React component] --> B[Frontend service]
  B --> C[Next.js API rewrite]
  C --> D[Express route]
  D --> E[Session and permission checks]
  E --> F[Controller]
  F --> G[(PostgreSQL)]
```

For example, dragging a card calls [the boards service](frontend/services/boards.js). It sends a PATCH request to `/api/boards/:boardId/cards/:cardId`. [Next.js rewrites](frontend/next.config.mjs) forward it to Express at `/boards/:boardId/cards/:cardId` with the session cookie.

```json
{
  "column_id": "destination-column-uuid",
  "position": 0
}
```

The [Kanban controller](backend/controllers/kanban.js) checks board visibility, locks the board row, and verifies that the destination belongs to the same board. It closes the gap in the source column, shifts cards at the destination, and saves the move in one transaction. Positions start at zero. After success, the frontend reloads the board.

### Authentication and sessions

1. Registration stores a bcrypt password hash. Login checks the password and the account's active status.
2. Both flows generate a six-digit code, store its hash, and send the code through [Nodemailer](backend/config/mail.js). The browser receives a challenge ID.
3. The code expires after five minutes. Each challenge allows five attempts. Resending has a 60-second cooldown and replaces the previous code.
4. On success, the [auth controller](backend/controllers/auth.js) marks the code used and creates a 24-hour PostgreSQL session. The browser receives an HTTP-only cookie with `SameSite=Strict`.
5. `GET /auth/me` returns the user and their effective permissions. Logout revokes the session and clears the cookie.

Every new login requires an email code. Registration creates the user before verification. If the original code expires or delivery fails, use **Sign in** with the registered credentials to request another code.

### Roles and permissions

The database connects `users → user_roles → roles → role_permissions → permissions`. A user receives the combined grants of their roles. [React permission checks](frontend/components/Permissions.jsx) control which components render. [Express middleware](backend/middleware/auth.js) checks protected requests independently.

| Permission | What it allows |
| --- | --- |
| `rbac.manage` | Manage roles and assignments, view permission definitions |
| `user.create`, `user.update`, `user.delete` | Add an account, edit its name, or delete an eligible account, respectively |
| `board.read` | View accessible boards and reorder columns or move cards |
| `board.create` | Create a board |
| `board.update` | Rename a board and manage its columns |
| `board.delete` | Delete a board |
| `card.create`, `card.update`, `card.delete` | Add, edit, or delete cards, respectively |

**Example** — Give a contributor `board.read` and `card.create`. They can open Admin boards, add tasks, and move them. Editing titles or deleting cards requires separate grants. Deleting a board or column containing cards also requires `card.delete`.

### Schema and migration approach

[Schema definitions](backend/schemas) describe columns, PostgreSQL types, defaults, relationships, checks, and indexes as JavaScript objects. The [schema builder](backend/lib/schema-builder.js) inspects this metadata and generates SQL. The project uses `pg` directly without an ORM.

The [migration runner](backend/lib/migration-runner.js) orders migrations by `dependsOn`, records completed IDs in `schema_migrations`, and runs each pending migration in a transaction. To change an existing table, add a new migration with the required ALTER statement. Editing a schema object alone does not change an existing table.

Permission definitions are managed through [migrations](backend/migrations). For a new capability, add its permission in a migration, enforce it on the Express route, and gate its React controls with `useCan()` or `<Allow>`. Update [the Admin seed](backend/scripts/seed-admin.js) if the default Admin role should receive it. The dashboard supports assigning existing permissions to roles.

## Project layout

```text
backend/
  config/        PostgreSQL pool and SMTP transport
  schemas/       Declarative table definitions
  lib/           SQL builder and migration runner
  migrations/    Versioned database changes
  scripts/       Connection check, migration entry point, Admin seed
  middleware/    Session and permission checks
  routes/        Endpoint definitions and access rules
  controllers/   Authentication, RBAC, users, and Kanban operations
frontend/
  app/           Entry page, layout, and global styles
  components/    Auth forms, workspace, Admin, Kanban, and editors
  services/      Shared HTTP client and API functions
```

## Quick verification

- Create a board as Admin, add two columns and a card.
- Assign a second account a role with only `board.read`. Sign in using a separate browser profile.
- Verify that the second account sees the board and can move the card. Edit, delete, and Admin controls should be hidden.
- Reload the board to verify that the new position persisted.

For a frontend production build, run `npm run build` followed by `npm start` inside `frontend/`. Start Express with `npm start` inside `backend/`.
