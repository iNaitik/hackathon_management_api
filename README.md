![Hackathon Management Platform — Form teams, submit projects, and publish results](docs/banner.svg)

<p align="center">
  <img alt="Python" src="https://img.shields.io/badge/Python-3.12-3776AB?style=flat-square&amp;logo=python&amp;logoColor=white">
  <img alt="FastAPI" src="https://img.shields.io/badge/FastAPI-009688?style=flat-square&amp;logo=fastapi&amp;logoColor=white">
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&amp;logo=postgresql&amp;logoColor=white">
  <img alt="JavaScript" src="https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&amp;logo=javascript&amp;logoColor=black">
  <img alt="Docker" src="https://img.shields.io/badge/Docker-2496ED?style=flat-square&amp;logo=docker&amp;logoColor=white">
  <img alt="AWS" src="https://img.shields.io/badge/AWS-EC2-FF9900?style=flat-square">
  <img alt="Nginx" src="https://img.shields.io/badge/Nginx-009639?style=flat-square&amp;logo=nginx&amp;logoColor=white">
</p>

<p align="center">
  <a href="http://16.170.252.54/"><strong>Explore the demo</strong></a> &nbsp; · &nbsp;
  <a href="http://16.170.252.54/api/docs"><strong>Swagger API docs</strong></a> &nbsp; · &nbsp;
  <a href="#getting-started"><strong>Run locally</strong></a>
</p>

<p align="center">
  <a href="https://github.com/iNaitik/hackathon_management_api/actions/workflows/build-deploy.yml"><img alt="Build and deploy on master" src="https://github.com/iNaitik/hackathon_management_api/actions/workflows/build-deploy.yml/badge.svg?branch=master"></a>
</p>

A full-stack platform for running hackathons, from the first registration to the final leaderboard. Organizers manage events and score projects. Participants form private teams, submit their work, and track results from a separate dashboard.

> [!NOTE]
> The hosted demo uses HTTP. Use fictional details and a disposable password, or try the app locally.

[Screenshots](#screenshots) · [Features](#features) · [Architecture](#architecture) · [Tech stack](#tech-stack) · [API endpoints](#api-endpoints) · [Testing](#testing) · [Deployment](#deployment)

## Screenshots

[![Homepage with links to create an account and explore hackathons](docs/screenshots/home.png)](docs/screenshots/home.png)

| Browse hackathons | Organizer dashboard |
| :--- | :--- |
| [![Event listing with dates and completion status](docs/screenshots/hackathons.png)](docs/screenshots/hackathons.png) | [![Organizer dashboard with team size, registration deadline and published results](docs/screenshots/organizer.png)](docs/screenshots/organizer.png) |
| Participants can check event dates and see which hackathons have ended. | Organizers can manage an event, review its settings, and open published results. |

_Select any screenshot to view it at full size._

## Features

| 🗓️ Organizer dashboard | 👥 Participant dashboard |
| --- | --- |
| Create events and set registration deadlines | Browse hackathons and register |
| Set team size and view participants | Create a team or join by invitation |
| Review submitted projects | Submit a project for the team |
| Score each project from 1 to 10 | View the team's submission |
| Preview rankings and publish results | Explore the published leaderboard |

### 🔐 How private teams work

A registered participant creates a team and receives an invitation code. Only the creator can retrieve that code from the team details. When someone joins, the API checks the code, available places, and whether they already belong to a team in the same event.

### 🏆 How results become final

The organizer can preview rankings while scoring. Publication requires the event to have ended, at least one submission, and a score for every project. Publishing locks the scores and makes the leaderboard visible to signed-in users. Equal scores appear in team ID order.

## Architecture

```mermaid
flowchart TD
    B[Browser] --> N
    subgraph EC2 [AWS EC2]
        N[Nginx] -->|Pages and assets| F[HTML · CSS · JavaScript]
        N -->|/api/| A[FastAPI]
        A -->|SQLAlchemy| P[(PostgreSQL 16)]
        P --> V[Persistent Docker volume]
    end
    classDef web fill:#102846,stroke:#82baff,color:#ffffff
    classDef api fill:#104942,stroke:#56dfc7,color:#ffffff
    classDef data fill:#392e60,stroke:#b8a5ff,color:#ffffff
    class B,N,F web
    class A api
    class P,V data
```

**One request, end to end.** The browser sends a login request to `/api/login`. Nginx forwards it to FastAPI at `/login`. FastAPI checks the account in PostgreSQL and returns a JWT on success. The frontend sends that token with subsequent protected requests.

## Tech stack

| Layer | Tools | Where to look |
| --- | --- | --- |
| Interface | HTML, CSS, JavaScript modules | [Pages](frontend/html) · [Client logic](frontend/js) |
| API | Python 3.12, FastAPI, Pydantic, JWT | [Routes](app/routes) · [Schemas](app/schemas.py) |
| Data | PostgreSQL 16, SQLAlchemy, Alembic | [Models](app/models.py) · [Migrations](alembic/versions) |
| Testing | pytest, FastAPI TestClient, SQLite | [Test suite](tests) |
| Delivery | Docker Compose, GitHub Actions, AWS EC2, Nginx | [Dockerfile](Dockerfile) · [Workflow](.github/workflows/build-deploy.yml) |

## API endpoints

Selected routes are shown below. Prefix them with `/api` on the hosted demo. The [interactive API reference](http://16.170.252.54/api/docs) includes request bodies and response schemas.

| Method | Route | Action |
| --- | --- | --- |
| `POST` | `/register` · `/login` | Create an account or sign in |
| `GET` | `/hackathons` | Browse events |
| `POST` | `/hackathons` | Create an event |
| `POST` | `/hackathons/{id}/register` | Register for an event |
| `POST` | `/teams` | Create a team |
| `POST` | `/teams/{id}/join` | Join by invitation |
| `GET` | `/teams/{id}/submission` | View a team's submission |
| `PUT` | `/submissions/{id}/evaluate` | Score a project |
| `PATCH` | `/hackathons/{id}/leaderboard/publish` | Publish results |
| `GET` | `/hackathons/{id}/leaderboard` | Read the rankings |

## Getting started

You'll need Git, Python 3.12, and Docker with Compose. Start Docker, then follow the two steps below.

<details>
<summary><strong>1. Clone the project and configure your environment</strong></summary>

```bash
git clone https://github.com/iNaitik/hackathon_management_api.git
cd hackathon_management_api
```

Create a file named `.env` in the repository root. Replace both placeholders with separate random values. Run `python -c "import secrets; print(secrets.token_hex(32))"` twice to generate them.

```dotenv
POSTGRES_PASSWORD=REPLACE_DB_PASSWORD
DATABASE_URL=postgresql://postgres:REPLACE_DB_PASSWORD@postgres:5432/hackathon
SECRET_KEY=REPLACE_SIGNING_KEY
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=60
```

Use the same database password in both places. Keep `.env` private. Inside Compose, the database address is `postgres:5432`. A database client on your computer can use `localhost:5433`.

</details>

<details>
<summary><strong>2. Start PostgreSQL, the API, and the frontend</strong></summary>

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

**Serve the frontend**

From the repository root, run the following in another terminal.

```bash
python -m http.server 5500 --bind 127.0.0.1 --directory frontend
```

Open the [local homepage](http://127.0.0.1:5500/html/index.html). The [frontend configuration](frontend/js/config.js) selects the local API automatically.

To stop the frontend, press Ctrl+C. Run `docker compose down` to stop the containers while preserving the database volume.

</details>

| Local service | Address |
| --- | --- |
| Web app | [Open homepage](http://127.0.0.1:5500/html/index.html) |
| API documentation | [Open Swagger UI](http://localhost:8000/docs) |
| PostgreSQL | `localhost:5433` |

**Try it yourself.** Open two browser profiles. Create an event as an organizer in one, then register for it and create a team as a participant in the other.

## Testing

<details>
<summary><strong>Run the application tests and check the PostgreSQL schema</strong></summary>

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

</details>

## Deployment

**Push or pull request** → Run tests<br>
**Successful push to `master`** → Build image → Publish to Docker Hub → Deploy to EC2

The [deployment workflow](.github/workflows/build-deploy.yml) pulls the image on EC2, applies database migrations, updates the API container, and copies the frontend into the directory served by Nginx.

The [local Compose file](docker-compose.yml) builds from source. EC2 uses a separate Compose configuration with the published image and `ROOT_PATH=/api` for Swagger.

### What's next

- [ ] Enable HTTPS for the public demo.
- [ ] Automate off-host backups and test database restoration.
- [ ] Check the homepage and API automatically after deployment.

---

<p align="center">Built by <a href="https://github.com/iNaitik"><strong>Naitik</strong></a> &nbsp; · &nbsp; <a href="#features">Back to features ↑</a></p>
