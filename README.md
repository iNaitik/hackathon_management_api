# Hackathon Management Platform

Organizers can run a hackathon from registration through final rankings. Participants can find events, form teams by invitation, submit a project, and see results once the organizer publishes them.

Built by [Naitik](https://github.com/iNaitik) with **FastAPI, PostgreSQL, and vanilla JavaScript**. Deployed on **AWS EC2** with Docker Compose, Nginx, and GitHub Actions.

[Live demo](http://16.170.252.54/) · [API documentation](http://16.170.252.54/api/docs) · [Run locally](#run-locally) · [Deployment workflow](.github/workflows/build-deploy.yml)

> The demo currently uses HTTP. Use fictional data and a disposable password. For account testing, the local setup is preferable.

## How a hackathon works

| Stage | Organizer | Participant |
| --- | --- | --- |
| Registration | Set dates, location, registration deadline, and team size | Browse events and register |
| Team formation | Review registered participants | Create a team or join with an invitation code |
| Submission | Review submitted projects | Submit one project per team |
| Evaluation | Score each project from 1 to 10 | Wait for results |
| Results | Publish the leaderboard after the event ends | View ranked teams and projects |

### Rules enforced by the API

- **Team membership.** A participant must register before joining a team. The API checks the invitation code, available places, and whether the participant already belongs to a team in that event.
- **Invitation privacy.** The team list omits invitation codes. Only the team creator can retrieve the code from the team's private details.
- **Result publication.** Only the event owner can publish results. The event must have ended, at least one project must be submitted, and every submission must have a score. Publication closes scoring.
- **Ranking.** Projects appear in descending score order. Equal scores are ordered by team ID so the display stays consistent.

## Architecture

```mermaid
flowchart TD
    browser[Browser] --> nginx
    subgraph ec2[AWS EC2]
        nginx[Nginx] -->|Pages and assets| web[HTML, CSS, JavaScript]
        nginx -->|/api/| api[FastAPI container]
        api -->|SQLAlchemy| db[PostgreSQL 16 container]
        db --> volume[(Persistent Docker volume)]
    end
```

Nginx serves the frontend and forwards API requests on the same host. For example, the browser calls `/api/login` and FastAPI receives `/login`. The production setting `ROOT_PATH=/api` keeps Swagger URLs aligned with that public prefix.

FastAPI validates requests with Pydantic and uses JWTs for authentication. The [route handlers](app/routes) check roles, ownership, and event rules. [SQLAlchemy models](app/models.py) describe the data, and [Alembic migrations](alembic/versions) track schema changes.

## Run locally

Install Git, Docker with Compose, and Python 3.12. Start Docker before continuing.

### 1. Clone the repository

```bash
git clone https://github.com/iNaitik/hackathon_management_api.git
cd hackathon_management_api
```

### 2. Configure the environment

Create a file named `.env` in the repository root. Replace both placeholders with separate random values. Run `python -c "import secrets; print(secrets.token_hex(32))"` twice to generate them.

```dotenv
POSTGRES_PASSWORD=REPLACE_DB_PASSWORD
DATABASE_URL=postgresql://postgres:REPLACE_DB_PASSWORD@postgres:5432/hackathon
SECRET_KEY=REPLACE_SIGNING_KEY
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=60
```

Use the same database password in both places. Keep `.env` private. Inside Compose, the database address is `postgres:5432`. A database client on your computer can use `localhost:5433`.

### 3. Start PostgreSQL and initialize the API

```bash
docker compose up -d postgres
docker compose exec postgres pg_isready -U postgres -d hackathon
```

Once PostgreSQL reports that it is accepting connections, run the migrations and start the API.

```bash
docker compose build api
docker compose run --rm api alembic upgrade head
docker compose up -d api
```

Open [local Swagger UI](http://localhost:8000/docs) to explore the API.

### 4. Serve the frontend

From the repository root, run the following in another terminal.

```bash
python -m http.server 5500 --bind 127.0.0.1 --directory frontend
```

Open the [local homepage](http://127.0.0.1:5500/html/index.html). The [frontend configuration](frontend/js/config.js) selects the local API automatically. To try both dashboards, register an organizer and a participant in separate browser profiles.

To stop the frontend, press Ctrl+C. Run `docker compose down` to stop the containers while preserving the database volume.

## Tests and migrations

The [pytest suite](tests) covers authentication, hackathons, teams, and leaderboard behavior. It uses an isolated SQLite database. Run it from the repository root in an activated Python virtual environment.

```bash
python -m pip install -r requirements.txt pytest
python -m pytest tests -v
```

The SQLite tests do not exercise the PostgreSQL migration history. After applying migrations locally, verify the current revision and check for schema differences separately.

```bash
docker compose exec api alembic current
docker compose exec api alembic check
```

## Deployment

[GitHub Actions](https://github.com/iNaitik/hackathon_management_api/actions) runs tests on pushes and pull requests. A successful push to `master` also triggers deployment.

1. GitHub Actions builds the Docker image and publishes it to Docker Hub.
2. EC2 pulls the image and runs `alembic upgrade head` in a temporary API container.
3. Docker Compose updates the API service while PostgreSQL keeps its persistent volume.
4. The workflow copies the bundled frontend to `/var/www/hackathon/frontend/`, where Nginx serves it.

The repository's [Compose file](docker-compose.yml) is for local development. EC2 uses a separate Compose configuration, server-side environment settings, and an existing Nginx site.

### Next improvements

- Enable HTTPS before accepting real user credentials.
- Automate off-host database backups and test restoration.
- Add post-deployment checks for the homepage and API.
