# Zaminex Real Estate CRM

A Persian (RTL) real-estate CRM with a Django backend, React frontend, and **PostgreSQL** database. The default local configuration is intended for a personal development machine and starts without environment-variable setup.

## Requirements

- Python 3.11 or newer
- PostgreSQL 18 or newer
- Node.js 20 or newer only if you edit/rebuild the React frontend; built assets are already present

## Local PostgreSQL setup on Ubuntu

Install PostgreSQL locally:

```bash
sudo apt update
sudo apt install postgresql postgresql-contrib
```

The local development settings default to database `zaminex`, user `zaminex`, password `zaminex`, host `localhost`, and port `5432`. These shared defaults are **for local development only**; do not use them for a public deployment.

If the local role or database does not already exist, create them once:

```bash
sudo -u postgres psql
```

At the PostgreSQL prompt:

```sql
CREATE USER zaminex WITH LOGIN PASSWORD 'zaminex';
CREATE DATABASE zaminex OWNER zaminex;
\q
```

If either already exists, do not recreate it or drop its database. Check the connection with:

```bash
psql -h localhost -U zaminex -d zaminex -c "SELECT 1"
```

The Django settings also accept optional `DATABASE_*` variables or `DATABASE_URL` overrides. They are not needed for the default local setup. Local defaults use `DEBUG=True` and development-only Django secret keys; configure secure keys and credentials before any public deployment.

## First run

From the repository root:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r ZaminexB/requirements.txt
cd ZaminexB
python manage.py migrate
python manage.py loaddata fixtures/seed_data.json
python manage.py seed_basics
python manage.py bootstrap_general_manager --username YOUR_ADMIN_NAME
python manage.py runserver 127.0.0.1:8000
```

Open <http://127.0.0.1:8000/>. The general-manager bootstrap command prompts for a password privately. There is no default application username or password.

For an **existing** database, make a backup first, then run `python manage.py migrate` and `python manage.py runserver`. Do not load `seed_data.json` again into a database that already contains application data.

## Database backups and the included test dump

Before changing or replacing a database, back it up. A PostgreSQL backup can be made with:

```bash
pg_dump -h localhost -U zaminex -d zaminex -f "$HOME/zaminex-before-change.sql"
```

The repository includes `zaminex_backup.sql` as PostgreSQL-format test/reference data. Keep this file intact. It is not an SQLite file and cannot be loaded with SQLite commands or Django's `loaddata`. Do not restore it over a working database. If you need its test data, restore it into a separate, empty PostgreSQL database instead:

```bash
sudo -u postgres psql
```

```sql
CREATE DATABASE zaminex_test OWNER zaminex;
\q
```

Then, from `ZaminexB`, load the dump and run the PostgreSQL sequence/migration steps against that test database:

```bash
psql -h localhost -U zaminex -d zaminex_test -v ON_ERROR_STOP=1 -f ../zaminex_backup.sql
DATABASE_NAME=zaminex_test python manage.py resync_sequences
DATABASE_NAME=zaminex_test python manage.py migrate
DATABASE_NAME=zaminex_test python manage.py runserver 127.0.0.1:8000
```

The `DATABASE_NAME=...` prefix only overrides the database for that individual command; normal startup still uses the default `zaminex` database. If `DATABASE_URL` is already set in your shell, it takes precedence over the `DATABASE_*` settings.

## Administrator accounts

There are no default application usernames or passwords. After migrations, create the first general manager with a securely prompted password:

```bash
cd ZaminexB
python manage.py bootstrap_general_manager --username YOUR_ADMIN_NAME
```

The command never accepts or prints the password on the command line, requires a strong password, and can promote an existing account only with the explicit `--promote-existing` option.

## Backing up and updating an existing installation

After entering real data, back it up before changing code or schema. When updating the project:

```bash
cd ZaminexB
python -m pip install -r requirements.txt
python manage.py migrate
```

Your existing database remains in place; do not reload `seed_data.json` after an update. If you changed Django models yourself, create and apply migrations:

```bash
python manage.py makemigrations
python manage.py migrate
```

## `resync_sequences`

PostgreSQL sequence counters can fall behind restored data. Run this after restoring a PostgreSQL dump, before adding new records:

```bash
cd ZaminexB
python manage.py resync_sequences
```

To inspect without changing anything:

```bash
python manage.py resync_sequences --dry-run
```

SQLite does not apply here; Zaminex's configured database is PostgreSQL.

## Frontend

Node.js is not needed just to run the project because built assets are included. If you edit files under `ZaminexF/src/`, rebuild them with:

```bash
cd ZaminexF
npm ci
npm run build
```

Then restart Django with `python manage.py runserver 127.0.0.1:8000` from `ZaminexB`.

## Tests

Run the Django test suite from `ZaminexB` against the configured PostgreSQL test database:

```bash
python manage.py test
```

## Troubleshooting

- **PostgreSQL connection refused:** confirm the local PostgreSQL server is reachable with `psql -h localhost -U zaminex -d zaminex -c "SELECT 1"`; check the defaults in `config/settings.py` or optional `DATABASE_*`/`DATABASE_URL` overrides.
- **Duplicate-key/sequence error after restoring data:** run `python manage.py resync_sequences`.
- **A relation already exists during `migrate`:** back up the database, inspect with `python manage.py repair_migrations --dry-run`, and only then run `python manage.py repair_migrations` if its report confirms the existing schema matches.
- **Blank page or missing frontend assets:** rebuild the frontend as described above.

## AI API setup guide (Persian)

For secure configuration of the OpenAI-compatible analysis API, see the [complete Persian guide](docs/AI_API_SETUP_FA.md).
