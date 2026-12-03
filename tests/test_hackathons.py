from datetime import date, timedelta


def test_organizer_crud_persists_through_api(
    client, organizer, hackathon_factory
):
    created = hackathon_factory(
        organizer["headers"],
        title="Disposable Hackathon",
    )
    hackathon_id = created["id"]

    retrieved = client.get(
        f"/hackathons/{hackathon_id}",
        headers=organizer["headers"],
    )
    assert retrieved.status_code == 200, retrieved.text
    assert retrieved.json()["title"] == "Disposable Hackathon"

    update_payload = {
        "title": "Updated Hackathon",
        "description": created["description"],
        "location": created["location"],
        "team_size": created["team_size"],
        "registration_deadline": created["registration_deadline"],
        "start_date": created["start_date"],
        "end_date": created["end_date"],
    }
    updated = client.put(
        f"/hackathons/{hackathon_id}",
        headers=organizer["headers"],
        json=update_payload,
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["title"] == "Updated Hackathon"

    deleted = client.delete(
        f"/hackathons/{hackathon_id}",
        headers=organizer["headers"],
    )
    assert deleted.status_code == 204, deleted.text
    missing = client.get(
        f"/hackathons/{hackathon_id}",
        headers=organizer["headers"],
    )
    assert missing.status_code == 404, missing.text


def test_invalid_hackathon_inputs_are_rejected(client, organizer):
    today = date.today()
    invalid_payloads = [
        {
            "title": "Invalid Dates",
            "description": "Bad dates",
            "location": "Online",
            "team_size": 1,
            "registration_deadline": (today + timedelta(days=3)).isoformat(),
            "start_date": today.isoformat(),
            "end_date": (today - timedelta(days=1)).isoformat(),
        },
        {
            "title": "Bad Size",
            "description": "Bad size",
            "location": "Online",
            "team_size": 0,
            "registration_deadline": (today - timedelta(days=1)).isoformat(),
            "start_date": today.isoformat(),
            "end_date": (today + timedelta(days=1)).isoformat(),
        },
        {
            "title": "   ",
            "description": "Whitespace",
            "location": "   ",
            "team_size": 1,
            "registration_deadline": (today - timedelta(days=1)).isoformat(),
            "start_date": today.isoformat(),
            "end_date": (today + timedelta(days=1)).isoformat(),
        },
    ]
    for payload in invalid_payloads:
        response = client.post(
            "/hackathons",
            headers=organizer["headers"],
            json=payload,
        )
        assert response.status_code == 422, response.text


def test_hackathon_ownership_and_dashboard_are_enforced(
    client, organizer, second_organizer, hackathon_factory
):
    own = hackathon_factory(organizer["headers"], title="Organizer One")
    other = hackathon_factory(second_organizer["headers"], title="Organizer Two")

    update_payload = {
        "title": "Unauthorized Update",
        "description": other["description"],
        "location": other["location"],
        "team_size": other["team_size"],
        "registration_deadline": other["registration_deadline"],
        "start_date": other["start_date"],
        "end_date": other["end_date"],
    }
    updated = client.put(
        f"/hackathons/{other['id']}",
        headers=organizer["headers"],
        json=update_payload,
    )
    deleted = client.delete(
        f"/hackathons/{other['id']}",
        headers=organizer["headers"],
    )
    dashboard = client.get(
        "/organizer/hackathons",
        headers=organizer["headers"],
    )
    assert updated.status_code == 403, updated.text
    assert deleted.status_code == 403, deleted.text
    assert dashboard.status_code == 200, dashboard.text
    ids = [item["id"] for item in dashboard.json()]
    assert own["id"] in ids
    assert other["id"] not in ids


def test_team_size_is_locked_after_team_creation(
    client, organizer, participant, hackathon_factory
):
    hackathon = hackathon_factory(
        organizer["headers"],
        team_size=2,
    )
    register = client.post(
        f"/hackathons/{hackathon['id']}/register",
        headers=participant["headers"],
    )
    assert register.status_code == 201, register.text
    team = client.post(
        "/teams",
        headers=participant["headers"],
        json={"name": "Locked Team", "hackathon_id": hackathon["id"]},
    )
    assert team.status_code == 201, team.text

    changed_payload = {
        "title": hackathon["title"],
        "description": hackathon["description"],
        "location": hackathon["location"],
        "team_size": 3,
        "registration_deadline": hackathon["registration_deadline"],
        "start_date": hackathon["start_date"],
        "end_date": hackathon["end_date"],
    }
    changed = client.put(
        f"/hackathons/{hackathon['id']}",
        headers=organizer["headers"],
        json=changed_payload,
    )
    assert changed.status_code == 400, changed.text
    assert changed.json()["detail"] == "Cannot change team size after teams have been created"

    changed_payload["team_size"] = 2
    preserved = client.put(
        f"/hackathons/{hackathon['id']}",
        headers=organizer["headers"],
        json=changed_payload,
    )
    assert preserved.status_code == 200, preserved.text
    assert preserved.json()["team_size"] == 2


def test_completed_dates_and_published_hackathons_cannot_be_updated(
    client, organizer, participant, hackathon_factory, freeze_dates, monkeypatch
):
    today = date.today()
    completed = hackathon_factory(
        organizer["headers"],
        title="Completed Hackathon",
        registration_deadline=today - timedelta(days=3),
        start_date=today - timedelta(days=2),
        end_date=today - timedelta(days=1),
    )
    completed_payload = {
        "title": completed["title"],
        "description": completed["description"],
        "location": completed["location"],
        "team_size": completed["team_size"],
        "registration_deadline": (today - timedelta(days=4)).isoformat(),
        "start_date": completed["start_date"],
        "end_date": completed["end_date"],
    }
    date_update = client.put(
        f"/hackathons/{completed['id']}",
        headers=organizer["headers"],
        json=completed_payload,
    )
    assert date_update.status_code == 400, date_update.text

    pub_start = today + timedelta(days=1)
    pub_end = today + timedelta(days=2)
    publish_hackathon = hackathon_factory(
        organizer["headers"],
        title="Published Hackathon",
        registration_deadline=today,
        start_date=pub_start,
        end_date=pub_end,
    )
    client.post(
        f"/hackathons/{publish_hackathon['id']}/register",
        headers=participant["headers"],
    )
    team = client.post(
        "/teams",
        headers=participant["headers"],
        json={"name": "Publish Team", "hackathon_id": publish_hackathon["id"]},
    )
    assert team.status_code == 201, team.text
    freeze_dates(today + timedelta(days=1), "app.routes.submisions.date", "app.routes.teams.date")
    submission = client.post(
        f"/teams/{team.json()['id']}/submit",
        headers=participant["headers"],
        json={"project_name": "Published Project", "demo_link": "https://example.com"},
    )
    assert submission.status_code == 201, submission.text
    client.put(
        f"/submissions/{submission.json()['id']}/evaluate",
        headers=organizer["headers"],
        json={"score": 8},
    )
    freeze_dates(
        today + timedelta(days=3),
        "app.routes.hackathon.date",
        "app.routes.leaderboard.date",
    )
    published = client.patch(
        f"/hackathons/{publish_hackathon['id']}/leaderboard/publish",
        headers=organizer["headers"],
    )
    assert published.status_code == 200, published.text

    published_payload = {
        "title": "Cannot Update",
        "description": publish_hackathon["description"],
        "location": publish_hackathon["location"],
        "team_size": publish_hackathon["team_size"],
        "registration_deadline": publish_hackathon["registration_deadline"],
        "start_date": publish_hackathon["start_date"],
        "end_date": publish_hackathon["end_date"],
    }
    published_update = client.put(
        f"/hackathons/{publish_hackathon['id']}",
        headers=organizer["headers"],
        json=published_payload,
    )
    assert published_update.status_code == 400, published_update.text


def test_participant_registers_and_retrieves_status_and_hackathons(
    client, participant, organizer, hackathon_factory
):
    hackathon = hackathon_factory(organizer["headers"])
    registration = client.post(
        f"/hackathons/{hackathon['id']}/register",
        headers=participant["headers"],
    )
    assert registration.status_code == 201, registration.text
    status = client.get(
        f"/hackathons/{hackathon['id']}/registration",
        headers=participant["headers"],
    )
    registered = client.get(
        "/participant/hackathons",
        headers=participant["headers"],
    )
    assert status.status_code == 200, status.text
    assert status.json()["registered"] is True
    assert registered.status_code == 200, registered.text
    assert hackathon["id"] in [item["id"] for item in registered.json()]


def test_duplicate_hackathon_registration_is_rejected(
    client, participant, organizer, hackathon_factory
):
    hackathon = hackathon_factory(organizer["headers"])
    first = client.post(
        f"/hackathons/{hackathon['id']}/register",
        headers=participant["headers"],
    )
    duplicate = client.post(
        f"/hackathons/{hackathon['id']}/register",
        headers=participant["headers"],
    )
    assert first.status_code == 201, first.text
    assert duplicate.status_code == 409, duplicate.text


def test_registration_is_rejected_after_deadline(
    client, participant, organizer, hackathon_factory, freeze_dates, monkeypatch
):
    today = date.today()
    hackathon = hackathon_factory(
        organizer["headers"],
        registration_deadline=today - timedelta(days=1),
        start_date=today + timedelta(days=1),
        end_date=today + timedelta(days=3),
    )
    freeze_dates(today, "app.routes.hackathon.date")
    response = client.post(
        f"/hackathons/{hackathon['id']}/register",
        headers=participant["headers"],
    )
    assert response.status_code == 400, response.text
    assert response.json()["detail"] == "Registration deadline has passed"
