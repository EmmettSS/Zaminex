# Zaminex Real Estate CRM

A simple real estate CRM: **Django** backend, **React** frontend, **PostgreSQL** database.
The whole interface is Persian (RTL).

---

## Contents

1. [Quick guide: which situation am I in?](#1-quick-guide-which-situation-am-i-in)
2. [Requirements](#2-requirements)
3. [Install PostgreSQL](#3-install-postgresql)
4. [Create the database user and database (once)](#4-create-the-database-user-and-database-once)
5. [Administrator accounts](#5-administrator-accounts)
6. [Database backups and `seed_data.json`](#6-database-backups-and-seed_datajson)
7. [Situation 1: you got the project for the first time](#7-situation-1-you-got-the-project-for-the-first-time)
8. [Situation 2: you worked on the project and want to save it](#8-situation-2-you-worked-on-the-project-and-want-to-save-it)
9. [Situation 3: you have the project and receive a new version of the code](#9-situation-3-you-have-the-project-and-receive-a-new-version-of-the-code)
10. [Restore your own private backup (moving to a new computer)](#10-restore-your-own-private-backup-moving-to-a-new-computer)
11. [The `resync_sequences` command — why and when](#11-the-resync_sequences-command--why-and-when)
12. [Build the frontend (only if you edit React)](#12-build-the-frontend-only-if-you-edit-react)
13. [Run the project](#13-run-the-project)
14. [If something goes wrong](#14-if-something-goes-wrong)
15. [Final checklist](#15-final-checklist)
16. [AI API setup guide (Persian)](docs/AI_API_SETUP_FA.md)

---

## 1. Quick guide: which situation am I in?

| Your situation | Go to | What you do, in one sentence |
|---|---|---|
| I just received the project | [Situation 1](#7-situation-1-you-got-the-project-for-the-first-time) | Install Python and PostgreSQL, then start the project |
| The project works and I have entered real data | [Situation 2](#8-situation-2-you-worked-on-the-project-and-want-to-save-it) | Make one backup file called `zaminex_backup.sql` |
| I received a new version of the code | [Situation 3](#9-situation-3-you-have-the-project-and-receive-a-new-version-of-the-code) | Back up first, then replace the code and run `migrate` |
| I want to continue on another computer or server | [Restore a backup](#10-restore-a-backup-moving-to-a-new-computer-or-server) | Run 5 commands, one after another |
| I see `duplicate key value violates unique constraint` | [`resync_sequences`](#11-the-resync_sequences-command--why-and-when) | Run one command and the problem is fixed |
| `migrate` stops with `relation "…" already exists` | [`repair_migrations`](#error-relation--already-exists-when-running-migrate) | Run one command and the problem is fixed |

---

## 2. Requirements

- **Python 3.11** or newer
- **PostgreSQL 18** or newer
- **Node.js 20** or newer — *only* if you need to build or test the React interface. It is not needed to run the application when built assets are already present.

---

## 3. Install PostgreSQL

Install PostgreSQL locally using the package manager or official installer for your operating system. Use a supported PostgreSQL release; this project requires PostgreSQL.

On Ubuntu/Debian, the PostgreSQL packages are available through the distribution package manager. Do not copy a database password from project documentation or source files.

---

## 4. Create the local database account (once)

Choose a unique database password and enter it through PostgreSQL's hidden password prompt. Do not place it in a command, source file, or shell history.

```text
CREATE USER zaminex LOGIN;
\password zaminex
CREATE DATABASE zaminex OWNER zaminex;
```

If the user or database already exists, do not recreate it. Configure the application with `DATABASE_NAME`, `DATABASE_USER`, `DATABASE_PASSWORD`, `DATABASE_HOST`, and `DATABASE_PORT` environment variables.

---

## 5. Administrator accounts

There are no default application usernames or passwords. Set `DJANGO_SECRET_KEY`, `SECRET_ENCRYPTION_KEY`, and the database credentials in your local environment before starting Django. `DEBUG` is off by default; set `DJANGO_DEBUG=1` only for local development.

After migrations, create the first general manager with a securely prompted password:

```bash
cd ZaminexB
python manage.py bootstrap_general_manager --username YOUR_ADMIN_NAME
```

The command never accepts or prints the password on the command line, requires a strong password, and can promote an existing account only with the explicit `--promote-existing` option.

---

## 6. Database backups and `seed_data.json`

The repository intentionally does **not** ship a database dump. SQL backups can contain personal records, property data, login history, and password hashes. Keep your own backup outside Git or in an ignored local file; never commit or distribute it. A local `zaminex_backup.sql` is ignored by Git and remains usable for your own restore.

These files serve different purposes:

| File | What is inside | When to use it |
|---|---|---|
| Your private `zaminex_backup.sql` | **Your own database data**: properties, consultants, tasks, tickets, settings, and more | Moving your own data to another computer or restoring it after a failure; do not use a dump supplied by someone else |
| `ZaminexB/fixtures/seed_data.json` | Only the **basic reference data**: property types, usages, provinces/cities/districts, company settings (234 items) | When initializing an empty database without a private backup |

Three golden rules:

- **First time:** restore only your own private backup if you have one. Otherwise, start from an empty database and use `seed_data.json`.
- **Never replace `seed_data.json` with real data.** That file must stay basic data only.
- **When you get a new version of the project, do not load `seed_data.json` again.** Your database stays as it is; you only need `migrate`.

---

## 7. Situation 1: you got the project for the first time

### Route A: you have your own private backup

The repository does not include a backup. Place your own dump at the repository root as the ignored local file `zaminex_backup.sql`, or change the `-f` argument below to its private path. Create the user and database first ([section 4](#4-create-the-database-user-and-database-once)), then run these commands in order:

```bash
cd ZaminexB
pip install -r requirements.txt
```

```bash
psql -U postgres -c "DROP DATABASE IF EXISTS zaminex WITH (FORCE);"
psql -U postgres -c "CREATE DATABASE zaminex OWNER zaminex;"
psql -U postgres -d zaminex -v ON_ERROR_STOP=1 -f ../zaminex_backup.sql
python manage.py resync_sequences
python manage.py migrate
```

```bash
python manage.py runserver
```

Then open http://localhost:8000/ in your browser.

> **Why `resync_sequences` before `migrate`?** Restoring a backup file can move the database's id
> counters backwards, which later causes `duplicate key value violates unique constraint` errors.
> This command puts the counters back in line with your data. Full explanation in
> [section 11](#11-the-resync_sequences-command--why-and-when).

### Route B: you have no backup and start with an empty database

```bash
cd ZaminexB
pip install -r requirements.txt
python manage.py migrate
python manage.py loaddata fixtures/seed_data.json
python manage.py seed_basics
python manage.py bootstrap_general_manager --username YOUR_ADMIN_NAME
python manage.py runserver
```

Then open http://localhost:8000/ and sign in with the general-manager account you just created. The bootstrap command prompts for its password privately.

---

## 8. Situation 2: you worked on the project and want to save it

### A) If you changed the models in the code

```bash
cd ZaminexB
python manage.py makemigrations
python manage.py migrate
```

### B) After entering real data, take a backup immediately

```bash
# Plain text backup (readable, recommended for moving data)
pg_dump -U postgres -d zaminex -h localhost -p 5432 -f zaminex_backup.sql

# Or the compressed format
pg_dump -U postgres -d zaminex -h localhost -p 5432 --format=custom -f zaminex_backup.dump
```

This file is **your real data**. Keep it somewhere safe.

> Do not overwrite `seed_data.json` with real data; that file must stay basic data only.

---

## 9. Situation 3: you have the project and receive a new version of the code

```bash
# 1) Back up your current database first
pg_dump -U postgres -d zaminex -h localhost -p 5432 -f zaminex_backup_before_update.sql

# 2) Replace the project files with the new version
#    (keep your own zaminex_backup.sql file)
```

```bash
# 3) Inside the ZaminexB folder
cd ZaminexB
pip install -r requirements.txt
python manage.py migrate
```

```bash
# 4) If the frontend changed, build it once - see section 12
# 5) Run
python manage.py runserver
```

**Your data stays in place.** There is no need to load `seed_data.json` again.

> If `migrate` stops with `relation "…" already exists`, your database and the
> migration list are out of step. One command fixes it - see
> [`repair_migrations`](#error-relation--already-exists-when-running-migrate).

---

## 10. Restore your own private backup (moving to a new computer)

The repository does not supply database exports. Keep a backup you create yourself outside Git; if it is stored at the repository root as `zaminex_backup.sql`, `.gitignore` prevents it from being committed. To restore your own data on another computer, run these commands in order:

```bash
cd ZaminexB
pip install -r requirements.txt
```

```bash
psql -U postgres -c "DROP DATABASE IF EXISTS zaminex WITH (FORCE);"
psql -U postgres -c "CREATE DATABASE zaminex OWNER zaminex;"
psql -U postgres -d zaminex -v ON_ERROR_STOP=1 -f ../zaminex_backup.sql
python manage.py resync_sequences
python manage.py migrate
```

```bash
python manage.py runserver
```

What each line does:

1. `DROP DATABASE ... WITH (FORCE)` — deletes the previous database completely. **If it holds important data, take a backup of it first.**
2. `CREATE DATABASE ... OWNER zaminex` — creates a new, empty database.
3. `psql -v ON_ERROR_STOP=1 -f ...` — loads the backup file into the empty database. `ON_ERROR_STOP=1` means: if any line fails, stop right there instead of continuing.
4. `python manage.py resync_sequences` — brings the id counters back in line with the data ([section 11](#11-the-resync_sequences-command--why-and-when)).
5. `python manage.py migrate` — finishes any remaining database structure changes.

> Note: if `psql` asks for a username or cannot connect, add `-U postgres -h localhost` to the same command.

---

## 11. The `resync_sequences` command — why and when

### In plain words

Every table in the database has an **id counter**: each new row gets the next number.
When you restore a backup file (`zaminex_backup.sql`), the counter of some tables can end up
**behind the data**, meaning the counter is about to hand out a number that is already used.
The result is this error:

```
duplicate key value violates unique constraint "common_notification_pkey"
```

`resync_sequences` looks at every table, moves the counters that are behind **up to the highest id
that exists**, and fixes the problem for good. It never moves a counter backwards, so an id is never
handed out twice.

### When to run it

- **Always** right after restoring a backup ([section 10](#10-restore-your-own-private-backup-moving-to-a-new-computer)), that is, between `psql -f zaminex_backup.sql` and `migrate`.
- Any time you import or restore data with `psql` or another tool.

### The main command

```bash
cd ZaminexB
python manage.py resync_sequences
```

### Check-only mode (changes nothing)

```bash
python manage.py resync_sequences --dry-run
```

- If everything is fine, the output says `هماهنگ است` (in line) and the program ends with code 0.
- If some table is behind, it lists them and ends with code 1 — meaning "something needs attention".

### Other options

```bash
# Check/repair only one table
python manage.py resync_sequences --table properties_property

# More detail: also list the healthy tables
python manage.py resync_sequences -v 2
```

Example output:

```
بررسی دنباله‌های شماره‌گذاری (resync_sequences)
  پایگاه داده       : zaminex
  اسکیما            : public
  حالت              : اصلاح — دنباله‌های عقب‌مانده جابه‌جا می‌شوند

2 دنباله با دادهٔ جدولش تلاقی می‌کند:
  table                                     next id       max id   status
  common_notification                        14 → 34           33   FIXED
  properties_property                        17 → 24           23   FIXED

  FIXED  : دنباله به بیشینهٔ جدول منتقل شد؛ شناسهٔ بعدی حالا max + 1 است.
```

Reading the table: `next id` is the number the counter was about to give out, `max id` is the
highest number already used in that table. `FIXED` means the counter was moved forward.

---

## 12. Build the frontend (only if you edit React)

You do not need this to run the project; the ready-made frontend files are already inside the project.

If you changed files in `ZaminexF/src/`, do this once:

```bash
cd ZaminexF
npm install
npm run build
```

The build writes straight into `ZaminexB/static/frontend/` (replacing the old bundle automatically),
and `base.html` reads the new file names from the Vite manifest — no copying, no deleting old files,
no editing `base.html`.

After building, run the server as usual:

```bash
cd ZaminexB
python manage.py runserver
```

---

## 13. Run the project

```bash
cd ZaminexB
python manage.py runserver
```

Then open http://localhost:8000/

---

## 14. If something goes wrong

### The server starts but prints nothing and no page opens

This is not the code — **PostgreSQL is not answering.** While running its system checks, the
application connects to the database; when the server accepts the connection but never replies, the
process waits there and prints nothing more.

That wait is now bounded (`DATABASE_CONNECT_TIMEOUT`, 5 seconds by default), so instead of waiting
forever you get a message like:

```
ERRORS:
?: (database.E001) Cannot reach the PostgreSQL server at localhost:5432
   (database 'zaminex', user 'zaminex'): ... timeout expired
```

**Check the causes in this order:**

1. Confirm PostgreSQL is running locally using the tools available on your operating system.
2. Test the local connection without putting a password in the command line:
   ```bash
   psql -h localhost -U zaminex -d zaminex -c "SELECT 1"
   ```
3. Configure `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_NAME`, `DATABASE_USER`, and
   `DATABASE_PASSWORD` in the process environment. Settings have no shared password default.
4. If the local role or database is missing, create it from an interactive PostgreSQL prompt and
   set its password with PostgreSQL's hidden `\password zaminex` prompt.

If a local database is slow to respond, adjust `DATABASE_CONNECT_TIMEOUT` rather than removing the
connection timeout.

### Error `duplicate key value violates unique constraint "…_pkey"`

The id counter of that table is behind its data. One command is enough:

```bash
cd ZaminexB
python manage.py resync_sequences
```

Full explanation in [section 11](#11-the-resync_sequences-command--why-and-when).

### Error `relation "…" already exists` when running `migrate`

**In plain words.** Django keeps its own list of the migrations it has run (the
`django_migrations` table) and compares it with the migration files in the project. When the two
disagree - after a backup restored by hand, or after a migration was run from another copy of the
project - Django tries to create something that is already there and stops:

```
django.db.utils.ProgrammingError: relation "accounts_loginsettings" already exists
```

**Do not fix this with `migrate --fake`.** That marks migrations as done without looking at the
database, so a half-finished database can stay half-finished and the next error is even harder to
read.

`repair_migrations` looks at every migration that Django believes is missing, compares it with what
is really in the database, and then:

- records the migrations whose tables, columns and indexes are already there - nothing is run twice;
- applies only the parts that are genuinely missing.

```bash
cd ZaminexB
python manage.py repair_migrations --dry-run   # look first, changes nothing
python manage.py repair_migrations             # repair
python manage.py migrate                       # now says: No migrations to apply
```

### Warning `pg_trgm.W001` after restoring `zaminex_backup.sql`

The backup file records the migration `common.0006_pg_trgm_extension` as already applied but does not
contain the extension itself, so fuzzy search runs on a much slower path. Fix it once, as a superuser:

```bash
psql -U postgres -d zaminex -c "CREATE EXTENSION IF NOT EXISTS pg_trgm;"
```

The warning disappears on the next `runserver`.

### Blank page at http://localhost:8000/ with warning `vite_assets.W001`

The built frontend files are not kept in Git (see [section 12](#12-build-the-frontend-only-if-you-edit-react)). Build them once:

```bash
cd ZaminexF
npm ci
npm run build
```

---

## 15. Final checklist

- [ ] PostgreSQL is installed with a unique local database password
- [ ] The local PostgreSQL server is reachable with the database settings in the process environment
- [ ] The `zaminex` user and the `zaminex` database exist
- [ ] `pip install -r requirements.txt` has been run
- [ ] If restoring your own private backup, `python manage.py resync_sequences` was run right after it — or the database was created empty with `seed_data.json`
- [ ] `python manage.py migrate` finished without errors
- [ ] If `migrate` complained about a relation that already exists, `python manage.py
      repair_migrations` was run first and `migrate` was run again afterwards
- [ ] `python manage.py runserver` runs and http://localhost:8000/ opens
- [ ] After entering real data, you immediately took a `pg_dump` backup

## 16. AI API setup guide (Persian)

For secure configuration of the OpenAI-compatible analysis API, see the [complete Persian guide](docs/AI_API_SETUP_FA.md).
