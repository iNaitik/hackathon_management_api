from datetime import datetime, timedelta, timezone

from jose import jwt

from app import oauth2


def test_registration_and_login_return_roles_without_password(
    client, create_user
):
    participant = create_user("participant-auth@example.com", "participant")
    organizer = create_user("organizer-auth@example.com", "organizer")

    assert "password" not in participant["user"]
    assert "password" not in organizer["user"]
    assert participant["headers"]["Authorization"].startswith("Bearer ")
    assert organizer["headers"]["Authorization"].startswith("Bearer ")

    participant_login = client.post(
        "/login",
        data={"username": "participant-auth@example.com", "password": "password123"},
    )
    organizer_login = client.post(
        "/login",
        data={"username": "organizer-auth@example.com", "password": "password123"},
    )
    assert participant_login.status_code == 200, participant_login.text
    assert participant_login.json()["role"] == "participant"
    assert organizer_login.status_code == 200, organizer_login.text
    assert organizer_login.json()["role"] == "organizer"


def test_duplicate_email_registration_returns_conflict(client, create_user):
    create_user("duplicate@example.com", "participant")
    response = client.post(
        "/register",
        json={
            "name": "Duplicate User",
            "email": "duplicate@example.com",
            "password": "password123",
            "role": "participant",
        },
    )
    assert response.status_code == 409, response.text
    assert response.json()["detail"] == "Email is already registered"


def test_invalid_registration_inputs_return_unprocessable_entity(client):
    invalid_payloads = [
        {"email": "missing@example.com", "password": "password123"},
        {
            "name": "   ",
            "email": "whitespace@example.com",
            "password": "password123",
            "role": "participant",
        },
        {
            "name": "Invalid Email",
            "email": "not-an-email",
            "password": "password123",
            "role": "participant",
        },
        {
            "name": "Short Password",
            "email": "short@example.com",
            "password": "short",
            "role": "participant",
        },
        {
            "name": "Invalid Role",
            "email": "role@example.com",
            "password": "password123",
            "role": "administrator",
        },
    ]
    for payload in invalid_payloads:
        response = client.post("/register", json=payload)
        assert response.status_code == 422, response.text


def test_invalid_login_credentials_are_rejected(client, create_user):
    create_user("login-user@example.com", "participant")
    nonexistent = client.post(
        "/login",
        data={"username": "unknown@example.com", "password": "password123"},
    )
    wrong_password = client.post(
        "/login",
        data={"username": "login-user@example.com", "password": "wrong-password"},
    )
    assert nonexistent.status_code == 403, nonexistent.text
    assert nonexistent.json()["detail"] == "Invalid Credentials"
    assert wrong_password.status_code == 403, wrong_password.text
    assert wrong_password.json()["detail"] == "Invalid Credentials"


def test_protected_endpoints_reject_missing_invalid_and_expired_tokens(client):
    missing = client.get("/hackathons")
    invalid = client.get(
        "/hackathons",
        headers={"Authorization": "Bearer not-a-jwt"},
    )
    expired = jwt.encode(
        {
            "user_id": 1,
            "exp": datetime.now(timezone.utc) - timedelta(minutes=1),
        },
        oauth2.SECRET_KEY,
        algorithm=oauth2.ALGORITHM,
    )
    missing_exp = jwt.encode(
        {"user_id": 1},
        oauth2.SECRET_KEY,
        algorithm=oauth2.ALGORITHM,
    )
    invalid_user = jwt.encode(
        {
            "user_id": 999,
            "exp": datetime.now(timezone.utc) + timedelta(minutes=5),
        },
        oauth2.SECRET_KEY,
        algorithm=oauth2.ALGORITHM,
    )
    for token in (expired, missing_exp, invalid_user):
        response = client.get(
            "/hackathons",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert response.status_code == 401, response.text
    assert missing.status_code == 401, missing.text
    assert invalid.status_code == 401, invalid.text


def test_role_authorization_prevents_cross_role_access(
    client, participant, organizer
):
    participant_create = client.post(
        "/hackathons",
        headers=participant["headers"],
        json={
            "title": "Forbidden",
            "description": "Forbidden",
            "location": "Online",
            "team_size": 1,
            "registration_deadline": "2027-01-01",
            "start_date": "2027-01-02",
            "end_date": "2027-01-03",
        },
    )
    organizer_participant_endpoint = client.get(
        "/participant/hackathons",
        headers=organizer["headers"],
    )
    assert participant_create.status_code == 403, participant_create.text
    assert organizer_participant_endpoint.status_code == 403, organizer_participant_endpoint.text
