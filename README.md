
<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:09090b,50:172554,100:7c3aed&height=240&section=header&text=Hackathon%20Platform&fontSize=45&fontColor=ffffff&fontAlignY=40&desc=Build.%20Collaborate.%20Compete.&descSize=19&descAlignY=63" width="100%" alt="Hackathon Management Platform"/>

**An end-to-end platform for organizing and participating in hackathons.**

Create events, form teams, submit innovative projects, evaluate submissions and publish results — all from a unified platform.

<br/>

![Python](https://img.shields.io/badge/Python-3.12-3776AB?style=for-the-badge&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)

![Docker](https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![AWS](https://img.shields.io/badge/AWS-EC2-FF9900?style=for-the-badge&logo=amazonwebservices&logoColor=white)
![Nginx](https://img.shields.io/badge/Nginx-009639?style=for-the-badge&logo=nginx&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-2088FF?style=for-the-badge&logo=githubactions&logoColor=white)

<br/>

[![Build and Deploy](https://github.com/iNaitik/hackathon_management_api/actions/workflows/build-deploy.yml/badge.svg?branch=master)](https://github.com/iNaitik/hackathon_management_api/actions/workflows/build-deploy.yml)
![Last Commit](https://img.shields.io/github/last-commit/iNaitik/hackathon_management_api?style=flat-square)
![Repository Size](https://img.shields.io/github/repo-size/iNaitik/hackathon_management_api?style=flat-square)
![Authentication](https://img.shields.io/badge/Auth-JWT-8B5CF6?style=flat-square)
![API](https://img.shields.io/badge/API-REST-009688?style=flat-square)

<br/>

<a href="http://16.170.252.54/">
  <img src="https://img.shields.io/badge/Explore_Live_Demo-7C3AED?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Live Demo"/>
</a>
<a href="http://16.170.252.54/api/docs">
  <img src="https://img.shields.io/badge/API_Documentation-009688?style=for-the-badge&logo=swagger&logoColor=white" alt="API Documentation"/>
</a>

<br/><br/>

[Preview](#-application-preview) ·
[Features](#-features) ·
[Architecture](#-architecture) ·
[Quick Start](#-quick-start) ·
[API Reference](#-api-reference) ·
[Deployment](#-deployment)

</div>

---

## 📖 Overview

The Hackathon Management Platform simplifies the complete lifecycle of a hackathon — from event creation and participant registration to project evaluation and leaderboard publication.

The platform provides separate dashboards for organizers and participants, backed by a REST API with JWT authentication, role-based authorization and persistent PostgreSQL storage.

The application is deployed on AWS EC2 through an automated GitHub Actions CI/CD pipeline, with Nginx serving the frontend and reverse-proxying API requests.

> [!NOTE]
> The hosted demo currently uses HTTP. Use fictional account details and a disposable password, or run the application locally.


### 🌐 Live Application

**Live Demo:** [http://16.170.252.54/](http://16.170.252.54/)

**Swagger API:** [http://16.170.252.54/api/docs](http://16.170.252.54/api/docs)


## 📸 Application Preview

<div align="center">

<a href="docs/screenshots/home.png">
  <img src="docs/screenshots/home.png" width="100%" alt="Hackathon Platform Homepage"/>
</a>

<sub>Homepage — Discover hackathons and begin your journey.</sub>

</div>

<br/>

<table>
<tr>
<td width="50%" align="center">

**Explore Hackathons**

<a href="docs/screenshots/hackathons.png">
  <img src="docs/screenshots/hackathons.png" width="100%" alt="Hackathon Listing"/>
</a>

<sub>Browse events, registration deadlines and event status.</sub>

</td>
<td width="50%" align="center">

**Organizer Dashboard**

<a href="docs/screenshots/organizer.png">
  <img src="docs/screenshots/organizer.png" width="100%" alt="Organizer Dashboard"/>
</a>

<sub>Manage hackathons, submissions and published results.</sub>

</td>
</tr>
</table>

<div align="center">
<sub>Click any screenshot to view it at full resolution.</sub>
</div>

## ✨ Features

<table>
<tr>
<td width="50%">

### 🗓️ Event Management

Create and manage hackathons with configurable team sizes, registration deadlines and event timelines.

</td>
<td width="50%">

### 👥 Private Teams

Create teams, invite participants using invitation codes and enforce team capacity restrictions.

</td>
</tr>
<tr>
<td>

### 🔐 Authentication & Authorization

JWT-based authentication with dedicated organizer and participant permissions.

</td>
<td>

### 📦 Project Submissions

Submit repository links, demo links and project descriptions through a team-based submission system.

</td>
</tr>
<tr>
<td>

### ⭐ Project Evaluation

Organizers evaluate submitted projects using a structured scoring system from 1 to 10.

</td>
<td>

### 🏆 Leaderboard

Preview rankings, publish final results and lock scores after publication.

</td>
</tr>
<tr>
<td>

### 🧪 Automated Testing

Isolated application tests using pytest, FastAPI TestClient and SQLite.

</td>
<td>

### 🚀 Automated Deployment

GitHub Actions, Docker Hub, AWS EC2 and Nginx power the application delivery workflow.

</td>
</tr>
</table>

## 👤 User Roles

The platform separates organizer and participant functionality through role-based authorization.

| Organizer | Participant |
| :--- | :--- |
| Create and manage hackathons | Discover available hackathons |
| Configure registration deadlines | Register for hackathons |
| Set maximum team size | Create or join private teams |
| View registered participants | Invite team members |
| Review project submissions | Submit project details |
| Evaluate projects | View the team's submission |
| Preview and publish rankings | Access published leaderboards |

## 🔄 Hackathon Lifecycle

```mermaid
flowchart TD
    A["Organizer creates hackathon"]
    B["Participants register"]
    C["Teams are formed"]
    D["Projects are submitted"]
    E["Organizer evaluates submissions"]
    F["Leaderboard preview"]
    G["Publish final results"]
    H["Participants view rankings"]

    A --> B --> C --> D --> E --> F --> G --> H

    classDef organizer fill:#312e81,stroke:#818cf8,color:#fff
    classDef participant fill:#134e4a,stroke:#2dd4bf,color:#fff
    classDef results fill:#581c87,stroke:#c084fc,color:#fff

    class A,E,F organizer
    class B,C,D participant
    class G,H results
```

<details>
<summary><b>🔐 Private team management</b></summary>

<br/>

A registered participant creates a team and receives a private invitation code.

Only the team creator can retrieve the invitation code from the team details.

Before allowing another participant to join, the backend validates:

- Hackathon registration.
- Invitation code validity.
- Available team capacity.
- Existing team membership within the same hackathon.

These checks prevent unauthorized access and duplicate team membership.

</details>

<details>
<summary><b>🏆 Leaderboard publication rules</b></summary>

<br/>

Organizers can preview rankings before making the leaderboard available.

Publication requires:

- The hackathon to have ended.
- At least one project submission.
- Every submitted project to have a score.

Once the leaderboard is published, project scores are locked and rankings become accessible to signed-in users.

Equal scores are ordered by team ID.

</details>

## 🏗️ Architecture

The platform uses a layered architecture that separates presentation, application logic, database access and deployment infrastructure.

```mermaid
flowchart TD
    U["Browser / Client"]

    subgraph AWS["AWS EC2 Instance"]
        N["Nginx Reverse Proxy"]
        F["HTML · CSS · JavaScript"]

        subgraph Docker["Docker Compose"]
            A["FastAPI Application"]
            R["REST API Routes"]
            M["JWT Authentication & RBAC"]
            S["SQLAlchemy ORM"]
            P[("PostgreSQL 16")]
            V["Persistent Docker Volume"]

            A --> R
            R --> M
            M --> S
            S --> P
            P --- V
        end

        N -->|Static files| F
        N -->|/api/*| A
    end

    U <-->|HTTP| N

    classDef client fill:#172554,stroke:#60a5fa,color:#fff
    classDef backend fill:#134e4a,stroke:#2dd4bf,color:#fff
    classDef database fill:#312e81,stroke:#a78bfa,color:#fff
    classDef infra fill:#431407,stroke:#fb923c,color:#fff

    class U,F client
    class A,R,M,S backend
    class P,V database
    class N infra
```

### Authentication Flow

```mermaid
sequenceDiagram
    actor User
    participant Frontend
    participant Nginx
    participant API as FastAPI
    participant DB as PostgreSQL

    User->>Frontend: Enter credentials
    Frontend->>Nginx: POST /api/login
    Nginx->>API: POST /login
    API->>DB: Retrieve user
    DB-->>API: Account information

    alt Valid credentials
        API->>API: Verify password and generate JWT
        API-->>Nginx: Access token and role
        Nginx-->>Frontend: Authentication response
        Frontend-->>User: Role-specific dashboard
    else Invalid credentials
        API-->>Nginx: Authentication error
        Nginx-->>Frontend: Error response
    end

    Frontend->>Nginx: Protected request + Bearer token
    Nginx->>API: Forward request
    API->>API: Validate JWT and permissions
    API-->>Nginx: Response
    Nginx-->>Frontend: Response
```

> [!NOTE]
> Nginx forwards requests prefixed with `/api` to FastAPI. Authentication and authorization checks are enforced by the backend rather than relying solely on frontend restrictions.

## 🛠️ Tech Stack

<div align="center">

<img src="https://skillicons.dev/icons?i=python,fastapi,postgres,js,html,css,docker,aws,nginx,githubactions,git&perline=6" alt="Technology Stack"/>

</div>

<br/>

| Layer | Technologies | Source |
| :--- | :--- | :--- |
| **Frontend** | HTML, CSS, JavaScript modules | [Frontend](frontend) |
| **Backend** | Python 3.12, FastAPI | [API Routes](app/routes) |
| **Validation** | Pydantic | [Schemas](app/schemas.py) |
| **Authentication** | JWT, role-based authorization | [OAuth2](app/oauth2.py) |
| **Database** | PostgreSQL 16, SQLAlchemy | [Models](app/models.py) |
| **Migrations** | Alembic | [Migrations](alembic/versions) |
| **Testing** | pytest, TestClient, SQLite | [Tests](tests) |
| **Containerization** | Docker, Docker Compose | [Compose](docker-compose.yml) |
| **CI/CD** | GitHub Actions, Docker Hub | [Workflow](.github/workflows/build-deploy.yml) |
| **Cloud** | AWS EC2, Nginx | [Deployment](#-deployment) |

## 🚀 Quick Start

### Prerequisites

Ensure that the following tools are installed:

- Git
- Python 3.12
- Docker
- Docker Compose

### 01 — Clone the repository

```bash
git clone https://github.com/iNaitik/hackathon_management_api.git
cd hackathon_management_api
```

### 02 — Configure environment variables

Create a `.env` file in the project root.

```dotenv
POSTGRES_PASSWORD=REPLACE_DB_PASSWORD
DATABASE_URL=postgresql://postgres:REPLACE_DB_PASSWORD@postgres:5432/hackathon
SECRET_KEY=REPLACE_SIGNING_KEY
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=60
```

Generate secure random values using:

```bash
python -c "import secrets; print(secrets.token_hex(32))"
```

Run the command separately for the database password and JWT signing key.

> [!IMPORTANT]
> Use the same database password in `POSTGRES_PASSWORD` and `DATABASE_URL`. Keep your `.env` file private and never commit actual credentials to GitHub.

### 03 — Start PostgreSQL

```bash
docker compose up -d postgres
```

Verify database readiness:

```bash
docker compose exec postgres pg_isready -U postgres -d hackathon
```

### 04 — Build and start the API

Once PostgreSQL is ready, build the backend image and apply database migrations.

```bash
docker compose build api
docker compose run --rm api alembic upgrade head
docker compose up -d api
```

### 05 — Serve the frontend

From the repository root, open another terminal and run:

```bash
python -m http.server 5500 --bind 127.0.0.1 --directory frontend
```

### 06 — Access the application

| Service | Address |
| :--- | :--- |
| Web Application | [localhost:5500/html/index.html](http://127.0.0.1:5500/html/index.html) |
| Swagger API Docs | [localhost:8000/docs](http://localhost:8000/docs) |
| PostgreSQL | `localhost:5433` |

The frontend configuration automatically selects the appropriate local API address.

> [!TIP]
> Open the application in two separate browser profiles. Create a hackathon as an organizer in one profile, then register and create a team as a participant in the other.

## 🔌 API Reference

The following table contains selected REST API endpoints.

For complete request schemas, response models and interactive testing, explore the [Swagger API documentation](http://16.170.252.54/api/docs).

<details open>
<summary><b>🔐 Authentication</b></summary>

<br/>

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/register` | Register a user |
| `POST` | `/login` | Authenticate and obtain JWT |

</details>

<details open>
<summary><b>🗓️ Hackathons</b></summary>

<br/>

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/hackathons` | Browse hackathons |
| `POST` | `/hackathons` | Create a hackathon |
| `POST` | `/hackathons/{id}/register` | Register for a hackathon |

</details>

<details open>
<summary><b>👥 Teams & Submissions</b></summary>

<br/>

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/teams` | Create a private team |
| `POST` | `/teams/{id}/join` | Join using an invitation code |
| `GET` | `/teams/{id}/submission` | View a team's submission |

</details>

<details open>
<summary><b>🏆 Evaluation & Leaderboard</b></summary>

<br/>

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `PUT` | `/submissions/{id}/evaluate` | Evaluate a project |
| `PATCH` | `/hackathons/{id}/leaderboard/publish` | Publish final results |
| `GET` | `/hackathons/{id}/leaderboard` | Retrieve published rankings |

</details>

> On the hosted application, prefix API routes with `/api`.

## 🧪 Testing

The automated test suite uses pytest and FastAPI TestClient with an isolated SQLite database.

### Run the tests

From the repository root, activate your Python virtual environment and execute:

```bash
python -m pip install -r requirements.txt pytest
python -m pytest tests -v
```

### Verify database migrations

The SQLite test suite does not exercise PostgreSQL migration history. Verify the PostgreSQL schema separately after applying migrations.

```bash
docker compose exec api alembic current
docker compose exec api alembic check
```

<details>
<summary><b>Test coverage areas</b></summary>

<br/>

- User registration and authentication.
- Hackathon management.
- Team creation and membership.
- Leaderboard behavior.

</details>

## 🚀 Deployment

The application uses an automated CI/CD pipeline powered by GitHub Actions, Docker Hub and AWS EC2.

```mermaid
flowchart TD
    A["Push / Pull Request"]
    B["GitHub Actions"]
    C["Run pytest suite"]
    D{"Tests passed?"}
    E["Successful push to master"]
    F["Build Docker image"]
    G["Publish to Docker Hub"]
    H["Deploy to AWS EC2"]
    I["Apply Alembic migrations"]
    J["Update API container"]
    K["Deploy frontend assets"]
    L["Serve through Nginx"]
    X["Stop pipeline"]

    A --> B --> C --> D
    D -->|Yes| E
    D -->|No| X
    E --> F --> G --> H
    H --> I --> J --> K --> L

    classDef github fill:#18181b,stroke:#a1a1aa,color:#fff
    classDef testing fill:#134e4a,stroke:#2dd4bf,color:#fff
    classDef docker fill:#172554,stroke:#60a5fa,color:#fff
    classDef aws fill:#431407,stroke:#fb923c,color:#fff
    classDef failed fill:#450a0a,stroke:#f87171,color:#fff

    class A,B,E github
    class C,D testing
    class F,G docker
    class H,I,J,K,L aws
    class X failed
```

### Infrastructure

| Component | Responsibility |
| :--- | :--- |
| GitHub Actions | Automated testing, building and deployment |
| Docker Hub | Container image registry |
| AWS EC2 | Application hosting |
| Docker Compose | Service orchestration |
| Nginx | Static frontend delivery and API reverse proxy |
| PostgreSQL | Persistent application storage |
| Alembic | Database schema migrations |

The [deployment workflow](.github/workflows/build-deploy.yml) pulls the latest image on EC2, applies database migrations, updates the API container and copies frontend files into the Nginx-served directory.

The local Compose configuration builds images from source, while EC2 uses a separate configuration referencing published images.

The hosted API uses `ROOT_PATH=/api` for Swagger integration behind Nginx.

## 🐳 Docker Commands

| Command | Description |
| :--- | :--- |
| `docker compose up -d postgres` | Start PostgreSQL |
| `docker compose build api` | Build backend image |
| `docker compose up -d api` | Start API service |
| `docker compose ps` | View service status |
| `docker compose logs -f api` | Stream backend logs |
| `docker compose restart api` | Restart backend |
| `docker compose down` | Stop containers |

> [!WARNING]
> Running `docker compose down -v` removes the database volume and its persistent data.

## 💡 Engineering Highlights

- JWT-based authentication and role-based access control.
- Modular FastAPI routing and dependency injection.
- SQLAlchemy ORM and relational database modeling.
- Pydantic request and response validation.
- Private invitation-based team management.
- Server-side business logic and permission enforcement.
- Database schema versioning with Alembic.
- Isolated automated testing.
- Docker-based application packaging.
- Automated CI/CD through GitHub Actions.
- Cloud deployment with AWS EC2.
- Nginx reverse proxy and static asset delivery.

## 🗺️ Roadmap

- [x] User authentication and role-based authorization
- [x] Hackathon creation and registration
- [x] Private team management
- [x] Project submissions
- [x] Organizer evaluation system
- [x] Leaderboard publication
- [x] PostgreSQL database integration
- [x] Alembic database migrations
- [x] Responsive frontend
- [x] Automated API testing
- [x] Docker containerization
- [x] GitHub Actions CI/CD
- [x] AWS EC2 deployment
- [ ] HTTPS configuration
- [ ] Automated off-host database backups
- [ ] Database restoration testing
- [ ] Automated post-deployment health checks

---

<div align="center">

### Built by [Naitik Seth](https://github.com/iNaitik)

**Backend Engineering · REST APIs · Cloud Infrastructure**

<br/>

<a href="https://github.com/iNaitik">
  <img src="https://img.shields.io/badge/GitHub-iNaitik-181717?style=for-the-badge&logo=github&logoColor=white" alt="GitHub Profile"/>
</a>

<br/><br/>

If you find this project interesting, consider giving it a ⭐

[Back to top ↑](#)

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:09090b,50:172554,100:7c3aed&height=110&section=footer" width="100%" alt="Footer"/>

</div>
