# Zaminex Real Estate CRM

A Persian (RTL) real-estate CRM with a Django backend and React frontend. **Local development uses SQLite by default**; PostgreSQL is not needed to run or test the project.

## Requirements

- Python 3.11 or newer
- Node.js 20 or newer only if you edit/rebuild the React frontend
- No database server and no environment variables are required for local development

The default SQLite file is `ZaminexB/db.sqlite3`. It is created automatically when you run migrations and is ignored by Git. To use a different SQLite file, you may optionally set `SQLITE_DATABASE_PATH`; relative paths are resolved from `ZaminexB`.

## First run on Ubuntu

From the repository root:

```bash
python3 -m venv .venv
source .venv/bin/activate
cd ZaminexB
pip install -r requirements.txt
python manage.py migrate
python manage.py loaddata fixtures/seed_data.json
python manage.py seed_basics
python manage.py bootstrap_general_manager --username YOUR_ADMIN_NAME
python manage.py runserver
```

Open <http://127.0.0.1:8000/>. The `bootstrap_general_manager` command prompts for the password privately. Choose a strong password; there is no default username/password.

For an existing `db.sqlite3`, **do not load the seed data again**. Back up the database, then run only:

```bash
cd ZaminexB
python manage.py migrate
python manage.py runserver
```

The development settings provide local-only defaults for Django's secret keys, `DEBUG`, and allowed hosts, so no `DJANGO_SECRET_KEY`, `SECRET_ENCRYPTION_KEY`, database credentials, or other exports are needed for this workflow. These development defaults are not appropriate for a public deployment; production must configure its own secret keys and turn debug mode off.

## Database and backups

The application uses `ZaminexB/db.sqlite3` by default. Before upgrading code or changing data, stop the development server and make a copy of that file somewhere outside the repository, for example:

```bash
cp ZaminexB/db.sqlite3 "$HOME/zaminex-db-backup.sqlite3"
```

After getting a newer code version, install any updated Python requirements and run `python manage.py migrate`. Do not reload `seed_data.json` into a database that already contains your data.

`zaminex_backup.sql` is a PostgreSQL-format dump retained in the repository as test/reference data. It is **not** a SQLite database and cannot be restored into `db.sqlite3` with SQLite commands or Django's `loaddata`. Do not delete or overwrite it. This SQLite setup does not use that SQL dump.

The `resync_sequences` management command is PostgreSQL-specific; do not run it when using SQLite. SQLite manages its own integer row IDs.

## Changing models

After editing Django models:

```bash
cd ZaminexB
python manage.py makemigrations
python manage.py migrate
```

To run the backend test suite with the default SQLite test database:

```bash
cd ZaminexB
python manage.py test
```

## Frontend

The built frontend assets are already present, so Node.js is not needed just to run the application. If you edit files under `ZaminexF/src/`, rebuild them with:

```bash
cd ZaminexF
npm ci
npm run build
```

Then return to `ZaminexB` and restart `python manage.py runserver`.

## Troubleshooting

### Django says migrations are pending

Run `python manage.py migrate` from `ZaminexB`. On a new database this creates the tables in the SQLite file; on an existing database it applies only migrations that have not run yet.

### `relation`/table already exists during `migrate`

Back up `db.sqlite3` first. Then inspect the migration repair without changing anything:

```bash
cd ZaminexB
python manage.py repair_migrations --dry-run
```

Only if the report confirms that the database objects match the unapplied migrations, run:

```bash
python manage.py repair_migrations
python manage.py migrate
```

### Blank page or missing frontend assets

If the Vite manifest or built assets are missing, rebuild the frontend as described above (`npm ci`, then `npm run build`).

### Production deployment

The built-in no-environment-variable defaults are for local testing only. Before any public deployment, explicitly configure secure Django secret keys and production settings; do not expose the development server or its defaults to the public internet.

## AI API setup guide (Persian)

For secure configuration of the OpenAI-compatible analysis API, see the [complete Persian guide](docs/AI_API_SETUP_FA.md).
