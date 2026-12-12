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
- For company logos and stamp/signature images on Hostinger, set `LOGO_STORAGE_DRIVER=filesystem` and set
  `LOGO_STORAGE_DIR` to a private absolute directory on persistent storage, outside
  every web root. The app serves only validated, re-encoded business images through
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

For an existing VianEasy installation, apply `product-catalog.sql` once before
deploying the version that uses saved products. It only creates the new catalog
table if it is missing and does not change existing invoices or quotations.
Existing installations also need `subscription-billing.sql` for subscription
records when that feature is deployed.
For Pro document drafts, apply `pro-productivity-suite.sql` once before deploying
the version that saves unfinished invoices and quotations. It only adds the
draft table; saved bank details, terms, numbering and message settings use the
existing business JSON column.

## Daily backups — external MySQL only

`ops/backup.mjs`, `ops/restore.mjs` and their shared helper are included in the
prepared bundle. They deliberately refuse non-MySQL configuration. **Never use
these tools for the Replit-managed PostgreSQL database or Replit App Storage.**
They connect only to the explicitly configured external MySQL deployment.

1. Set `BACKUP_DIR` to a private absolute directory outside `public` and every web
   document root. Do not place it inside the upload's public directory.
2. Create and securely store `BACKUP_ENCRYPTION_KEY`, a base64-encoded random
   32-byte key. Keep a secure copy separate from the backups: lost key means
   unrecoverable backups.
3. Set `LOGO_STORAGE_DRIVER=filesystem` and `LOGO_STORAGE_DIR` to the application's
   private persistent business-image directory for logos and stamp/signature images.
   It must already exist, even for a business with no images; create it with owner-only permissions if necessary. Keep
   `BACKUP_DIR` separate from it (neither directory may contain the other).
   Storage paths must not contain symlinks. The generic web-root names above
   are rejected, but you must also avoid any custom document-root directories.
   Configure a daily Hostinger cron job to run `node ops/backup.mjs` from the
   application directory with the MySQL, logo and backup environment variables available.
   Hosting cron jobs may not inherit the web app's environment. If a private
   environment file is needed, use Node's `--env-file=/private/path/billwise.env`;
   restrict file permissions and never put it under a web root.
 4. Each `.bwb` now contains both the MySQL records **and all saved logo and
    stamp/signature image versions**, including versions retained for previously
    issued invoices/quotations after business branding changes. Unfinished raw uploads, their temporary tickets,
   unrelated files, environment files and encryption keys are not included.
    Missing/unreadable saved images fail the backup; it never silently publishes a
   database-only archive. Backups use gzip followed by AES-256-GCM authenticated
   encryption, private directories (`0700`) and files (`0600`). The most recent
   14 completed archives are retained; partial files are not considered backups.
   Check cron exit status and alert on failure or a missing daily archive.
5. The script reads InnoDB tables in a repeatable-read consistent transaction, then
    copies the immutable business-image versions referenced by those records. Stop any manual
    file cleanup during backup; never delete historical image versions. Run only one
   backup job at a time. Allow free space for the archive.
6. **Copy completed encrypted `.bwb` files off the hosting account every day**,
   after a successful job, using an authenticated transfer to a separate account
    or storage provider. Never copy `.partial` files or unencrypted image directories
   to public storage. Check transfer success and compare SHA-256 checksums after
   transfer; use destination versioning/retention or immutable storage where
   available, with credentials that cannot delete older recovery points. Keep a
   longer independent off-host retention policy; local pruning retains only 14.
   Store the encryption key in a separate password manager/secret vault, not
   alongside the archives. Losing the hosting account must not lose either the
   only archive copy or the only key copy. Periodically restore an **off-host**
    copy into an isolated target to confirm business records, drafts and images are recoverable.

### Restore data, drafts and business images

1. Keep the application and all writers/cleanup jobs stopped during restore.
   Use a separate **empty** external MySQL/MariaDB database with `schema.sql`
   already imported (InnoDB required), not the preview PostgreSQL database.
2. Set the target `MYSQL_*` environment variables, `DB_CLIENT=mysql2`,
   `BACKUP_ENCRYPTION_KEY` (the original key), `ALLOW_BACKUP_RESTORE=yes`,
   `LOGO_STORAGE_DRIVER=filesystem` and `LOGO_STORAGE_DIR` to a **new or empty
   private absolute directory** on the recovery host. Its parent must exist and
   allow creation of an adjacent private staging directory. Do not point at the
   live logo directory. The script refuses non-empty databases and logo targets.
3. Run `node ops/restore.mjs /private/path/billwise-....bwb`. Allow enough disk space
    for staged image files. Files are staged with private permissions and records
   are inserted in a transaction. Authentication, record counts, allowed paths,
   duplicate files, snapshot references and file completeness are checked before
   publishing files and committing records. Malformed/tampered archives and wrong
   keys roll back records and remove staged files. Existing target files are never
   overwritten. The tool does not restore credentials, auth configuration or cron.
4. Database transactions and filesystem renames cannot be one atomic operation.
   A host crash or lost connection at the final commit can require manual
   inspection. Keep the app offline; inspect both targets after an interruption.
   For a retry, create a fresh empty database and a new logo directory rather than
   merging into a partially restored target. Do not delete the only recovery copy.
5. Point an isolated app instance at **both** restored targets. Compare the reported
    row/file counts; open an invoice whose logo or stamp was subsequently changed
    and confirm it displays the saved version, while new documents use current branding.
   Check private share links and print/PDF output. Only then switch production to
   both recovered targets and re-enable backup/transfer jobs.

Older `BWB1` database-only archives restore only if they contain no saved-image
references; they cannot recover images and are rejected when images are needed.
Keep old independent file backups for those archives; do not treat them as complete
recovery points. New `BWB2` archives are not readable by the older restore script:
use the backup and restore tools from the same current bundle.

### Repeatable isolated recovery check

With project dependencies installed, Node.js 22+ and the `mariadb-install-db` and
`mariadbd` executables on PATH, run `pnpm test:hostinger`. This starts a temporary
socket-only MariaDB instance under ignored `generated-artifacts/`, creates source
and empty destination schemas, backs up real WebP logos and an invoice retaining
an older logo, and verifies restored bytes through the application's logo-storage
adapter. It also checks wrong keys, tampering, traversal, missing/duplicate files,
non-empty targets, legacy compatibility, permissions and PostgreSQL refusal.
It uses no existing database credentials and removes its temporary server/files.
This is not a live Hostinger test. No backup has been scheduled on Hostinger yet.

## Expired logo uploads

The prepared bundle includes `ops/cleanup-logos.mjs`. Schedule it hourly in
Hostinger cron, from the application directory, using Node.js 22 or newer:

```sh
0 * * * * cd /private/path/to/app && node --env-file=/private/path/billwise.env ops/cleanup-logos.mjs
```

Use your actual private paths. Cron must receive `LOGO_STORAGE_DRIVER=filesystem`
and the same `LOGO_STORAGE_DIR` as the app; it needs no database or backup key.
Keep the environment file owner-readable only and outside every web root.
The command reports its deletion count and exits nonzero on failure. No cron
job has been installed on a hosting account by preparing this bundle.

Only raw staging files matching `uploads/<business-id>/<upload-id>` older than
24 hours are removed. Tickets expire after 15 minutes; the extra time protects
in-flight uploads. This reclaims replaced, cancelled, invalid and abandoned
uploads even when no database ticket remains. Symlinked storage directories are
refused and symlink files are never followed. Keep storage owner-writable only.
Saved images under `logos/` and `signatures/` are never scanned or pruned, including
every current image and historical invoice/quotation version. Pause cron during restore.

Replit App Storage instead uses an automatic startup/hourly sweep inside the
existing API process, restricted to its private `uploads/logo-staging/` prefix,
with the same 24-hour retention and generation-conditional deletes. New upload
URLs use that prefix. Legacy unscoped cloud uploads cannot safely be identified
as business images once their tickets have already been lost; they are deliberately not
mass-deleted. Do not apply bucket-wide expiration to `logos/`, `signatures/` or generic uploads.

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
