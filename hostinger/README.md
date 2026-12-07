# VianEasy on Hostinger Single

This is an independent GST billing application, not an installation of CustomerIsGod.
One Node.js server serves the compiled React frontend and Express API. MySQL is the
production target. The development preview uses PostgreSQL only because it is
available in the development environment; no Hostinger database has been connected.

## Prepare the upload

From the repository root, run:

```sh
node hostinger/prepare.mjs
```

This typechecks the app, builds frontend and backend, and produces a standalone
directory at `generated-artifacts/hostinger-app`. Upload its contents using
Hostinger's Node.js application deployment flow, or use a repository deployment
with equivalent build commands. The prepared directory has no workspace dependencies.

- Build/install: `npm install` (the prepared bundle only, not this pnpm repository).
- Start: `node dist/index.mjs`.
- The server uses the host's `PORT` when provided and otherwise defaults to 3000,
  matching Hostinger's Express example. It listens on one port only. Confirm that
  Hostinger routes to this port; do not replace a supplied host port with a fixed one.
  Startup logs identify whether the port came from the environment or the default.
- Node.js 22 or newer.
- Set `NODE_ENV=production`, `DB_CLIENT=mysql2`, `STATIC_DIR=public`.
- Set `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE`.
- For company logos on Hostinger, set `LOGO_STORAGE_DRIVER=filesystem` and set
  `LOGO_STORAGE_DIR` to a private absolute directory on persistent storage, outside
  every web root. The app serves only validated, re-encoded logo images through
  its API. Do not put uploaded files in the release directory or delete them on
  redeployment. Development uses Replit App Storage instead.
- Configure `CLERK_SECRET_KEY` and `CLERK_PUBLISHABLE_KEY` for a production Clerk
  application authorised for your real domain. Build the frontend with its
  matching `VITE_CLERK_PUBLISHABLE_KEY`. Configure `VITE_CLERK_PROXY_URL` and
  production domain/proxy routing according to the auth provider's production
  setup. Never reuse development credentials as a production launch shortcut.
  Replit's automatic production auth provisioning does not configure Hostinger.
- Configure secrets through the hosting environment, not in Git or public files.
- Enable HTTPS and redirect HTTP to HTTPS.

The generated `schema.sql` is MySQL-compatible. Import it once into a new empty
database through the hosting database interface before starting the app. It does
not delete or modify pre-existing tables. Do not run it against a database already
used by another application without reviewing it.

## Daily backups — external MySQL only

`ops/backup.mjs` is included in the prepared bundle. It does not run in the Replit
preview and deliberately refuses non-MySQL configuration.

1. Set `BACKUP_DIR` to a private absolute directory outside `public` and every web
   document root. Do not place it inside the upload's public directory.
2. Create and securely store `BACKUP_ENCRYPTION_KEY`, a base64-encoded random
   32-byte key. Keep a secure copy separate from the backups: lost key means
   unrecoverable backups.
3. Configure a daily Hostinger cron job to run `node ops/backup.mjs` from the
   application directory with the MySQL and backup environment variables available.
   Hosting cron jobs may not inherit the web app's environment. If a private
   environment file is needed, use Node's `--env-file=/private/path/billwise.env`;
   restrict file permissions and never put it under a web root.
4. Backups are encrypted and compressed; the most recent 14 files are retained.
   The script reads InnoDB tables in a repeatable-read consistent transaction.
5. Copy the encrypted files off the hosting account on a regular schedule.
   Local backups alone do not protect against losing the hosting account.
   Logo image files are separate from the database: include `LOGO_STORAGE_DIR`
   in your private file backups and off-host copies, and restore it alongside the
   database. The database-only backup script does not contain the image bytes.

Restore procedure: test on a separate empty MySQL database, set the backup key,
target MySQL environment variables and `ALLOW_BACKUP_RESTORE=yes`, then run
`node ops/restore.mjs /private/path/billwise-....bwb`. It refuses a non-empty target.
Verify row counts and several invoices before pointing the app at the recovered
database. No backup has been scheduled on Hostinger yet.

## Subscription payments

Each new business starts with 10 invoices and 10 quotations per calendar month.
Server-side usage checks include cancelled documents and copies. Invoice numbers
are unique per business and never reused.

Paid checkout is intentionally unavailable until a provider is connected and
verified subscription webhooks and cancellation handling are implemented. Neither
the client nor a business owner can self-activate Pro. Do not advertise paid
subscriptions as live before this is complete.

## Resource and data safety

- Five database connections maximum; no Redis, Docker, persistent workers or
  WebSockets are required.
- GST values are calculated server-side with decimal arithmetic.
- A blank received amount means zero, not full payment.
- Cancelling an invoice with payments is blocked; refunds/credit notes are not
  part of this first version.
- Shared document URLs are private bearer links: anyone with the link can view
  that document. Do not publish them in search indexes.
- Public pages omit customer phone/email and internal receipt notes.
- Each business can upload, replace or remove a PNG, JPG or WebP logo, up to 2 MB.
  Logos are public branding assets on shareable documents. Old versions remain
  available for previously issued invoice and quotation snapshots.
- The `/demo` dataset is fictional, read-only and isolated from real business data.
- Weekly host backups are a second recovery layer, not a substitute for the
  daily backup job and off-host copy.
- Hostinger Single compatibility is designed for, but has not been tested against
  a real Hostinger account or MySQL server yet. Verify this before accepting paying
  customers. Do not promise capacity by registered user count alone.
- Have your accountant verify GSTIN, HSN/SAC, rates, place-of-supply treatment and
  invoice requirements before using this as a statutory invoicing system.
