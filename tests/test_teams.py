from datetime import date, timedelta


def test_registered_participant_creates_team_as_first_member(
    client, organizer, participant, hackathon_factory
):
    hackathon = hackathon_factory(organizer["headers"], team_size=2)
    registration = client.post(
        f"/hackathons/{hackathon['id']}/register",
        headers=participant["headers"],
    )
    assert registration.status_code == 201, registration.text
    created = client.post(
        "/teams",
        headers=participant["headers"],
        json={"name": "First Team", "hackathon_id": hackathon["id"]},
    )
    assert created.status_code == 201, created.text
    team_id = created.json()["id"]

    teams = client.get(
        f"/hackathons/{hackathon['id']}/teams",
        headers=participant["headers"],
    )
    own_team = client.get(
        f"/hackathons/{hackathon['id']}/my-team",
        headers=participant["headers"],
    )
    assert teams.status_code == 200, teams.text
    assert next(team for team in teams.json() if team["id"] == team_id)["capacity"] == 1
    assert own_team.status_code == 200, own_team.text
    assert own_team.json()["id"] == team_id


def test_second_participant_joins_and_team_capacity_is_enforced(
    client, organizer, participant, second_participant, hackathon_factory
):
    hackathon = hackathon_factory(organizer["headers"], team_size=2)
    for user in (participant, second_participant):
        registration = client.post(
            f"/hackathons/{hackathon['id']}/register",
            headers=user["headers"],
        )
        assert registration.status_code == 201, registration.text
    team = client.post(
        "/teams",
        headers=participant["headers"],
        json={"name": "Capacity Team", "hackathon_id": hackathon["id"]},
    )
    assert team.status_code == 201, team.text
    team_id = team.json()["id"]

    joined = client.post(
        f"/teams/{team_id}/join",
        headers=second_participant["headers"],
    )
    assert joined.status_code == 200, joined.text
    teams = client.get(
        f"/hackathons/{hackathon['id']}/teams",
        headers=participant["headers"],
    )
    assert next(item for item in teams.json() if item["id"] == team_id)["capacity"] == 2

    third = second_participant["user"]["id"]
    extra = client.post(
        f"/teams/{team_id}/join",
        headers=second_participant["headers"],
    )
    assert extra.status_code == 400, extra.text


def test_unregistered_and_duplicate_team_participation_are_rejected(
    client, organizer, participant, second_participant, create_user,
    hackathon_factory
):
    hackathon = hackathon_factory(organizer["headers"], team_size=3)
    registration = client.post(
        f"/hackathons/{hackathon['id']}/register",
        headers=participant["headers"],
    )
    assert registration.status_code == 201, registration.text
    first_team = client.post(
        "/teams",
        headers=participant["headers"],
        json={"name": "Registered Team", "hackathon_id": hackathon["id"]},
    )
    assert first_team.status_code == 201, first_team.text

    unregistered_create = client.post(
        "/teams",
        headers=second_participant["headers"],
        json={"name": "Unregistered Team", "hackathon_id": hackathon["id"]},
    )
    unregistered_join = client.post(
        f"/teams/{first_team.json()['id']}/join",
        headers=second_participant["headers"],
    )
    duplicate_create = client.post(
        "/teams",
        headers=participant["headers"],
        json={"name": "Duplicate Team", "hackathon_id": hackathon["id"]},
    )
    assert unregistered_create.status_code == 403, unregistered_create.text
    assert unregistered_join.status_code == 403, unregistered_join.text
    assert duplicate_create.status_code == 400, duplicate_create.text


def test_team_creation_and_joining_stop_after_completion_or_publication(
    client, organizer, participant, second_participant,
    hackathon_factory, freeze_dates
):
    today = date.today()
    completed = hackathon_factory(
        organizer["headers"],
        title="Completed Team Event",
        registration_deadline=today - timedelta(days=3),
        start_date=today - timedelta(days=2),
        end_date=today - timedelta(days=1),
    )
    for user in (participant, second_participant):
        client.post(
            f"/hackathons/{completed['id']}/register",
            headers=user["headers"],
        )
    completed_create = client.post(
        "/teams",
        headers=participant["headers"],
        json={"name": "Too Late", "hackathon_id": completed["id"]},
    )
    assert completed_create.status_code == 400, completed_create.text

    published = hackathon_factory(
        organizer["headers"],
        title="Published Team Event",
        registration_deadline=today - timedelta(days=2),
        start_date=today - timedelta(days=1),
        end_date=today,
    )
    freeze_dates(
        today - timedelta(days=2),
        "app.routes.hackathon.date",
        "app.routes.teams.date",
    )
    for user in (participant, second_participant):
        client.post(
            f"/hackathons/{published['id']}/register",
            headers=user["headers"],
        )
    freeze_dates(today, "app.routes.teams.date", "app.routes.submisions.date")
    existing_team = client.post(
        "/teams",
        headers=participant["headers"],
        json={"name": "Existing Team", "hackathon_id": published["id"]},
    )
    assert existing_team.status_code == 201, existing_team.text
    submission = client.post(
        f"/teams/{existing_team.json()['id']}/submit",
        headers=participant["headers"],
        json={"project_name": "Existing Project", "demo_link": "https://example.com"},
    )
    assert submission.status_code == 201, submission.text
    client.put(
        f"/submissions/{submission.json()['id']}/evaluate",
        headers=organizer["headers"],
        json={"score": 7},
    )
    freeze_dates(
        today + timedelta(days=1),
        "app.routes.hackathon.date",
        "app.routes.leaderboard.date",
    )
    published_response = client.patch(
        f"/hackathons/{published['id']}/leaderboard/publish",
        headers=organizer["headers"],
    )
    assert published_response.status_code == 200, published_response.text

    published_create = client.post(
        "/teams",
        headers=second_participant["headers"],
        json={"name": "Published Team", "hackathon_id": published["id"]},
    )
    published_join = client.post(
        f"/teams/{existing_team.json()['id']}/join",
        headers=second_participant["headers"],
    )
    visible = client.get(
        f"/hackathons/{published['id']}/teams",
        headers=participant["headers"],
    )
    assert published_create.status_code == 400, published_create.text
    assert published_join.status_code == 400, published_join.text
    assert visible.status_code == 200, visible.text
    assert any(team["id"] == existing_team.json()["id"] for team in visible.json())


def test_undersized_team_cannot_submit_until_full(
    client, organizer, participant, second_participant,
    hackathon_factory, freeze_dates
):
    today = date.today()
    hackathon = hackathon_factory(
        organizer["headers"],
        team_size=2,
        registration_deadline=today,
        start_date=today + timedelta(days=1),
        end_date=today + timedelta(days=2),
    )
    for user in (participant, second_participant):
        registration = client.post(
            f"/hackathons/{hackathon['id']}/register",
            headers=user["headers"],
        )
        assert registration.status_code == 201, registration.text
    team = client.post(
        "/teams",
        headers=participant["headers"],
        json={"name": "Size Regression Team", "hackathon_id": hackathon["id"]},
    )
    assert team.status_code == 201, team.text
    freeze_dates(today + timedelta(days=1), "app.routes.submisions.date")

    payload = {"project_name": "Regression Project", "demo_link": "https://example.com"}
    undersized = client.post(
        f"/teams/{team.json()['id']}/submit",
        headers=participant["headers"],
        json=payload,
    )
    assert undersized.status_code == 400, undersized.text
    assert undersized.json()["detail"] == "Team must have at least 2 members to submit a project"

    joined = client.post(
        f"/teams/{team.json()['id']}/join",
        headers=second_participant["headers"],
    )
    assert joined.status_code == 200, joined.text
    complete = client.post(
        f"/teams/{team.json()['id']}/submit",
        headers=participant["headers"],
        json=payload,
    )
    assert complete.status_code == 201, complete.text
    assert complete.json()["project_name"] == "Regression Project"


def test_team_can_submit_only_once_during_active_period(
    client, organizer, participant, hackathon_factory, freeze_dates
):
    today = date.today()
    hackathon = hackathon_factory(
        organizer["headers"],
        registration_deadline=today,
        start_date=today + timedelta(days=1),
        end_date=today + timedelta(days=2),
    )
    client.post(
        f"/hackathons/{hackathon['id']}/register",
        headers=participant["headers"],
    )
    team = client.post(
        "/teams",
        headers=participant["headers"],
        json={"name": "One Submission", "hackathon_id": hackathon["id"]},
    )
    freeze_dates(today + timedelta(days=1), "app.routes.submisions.date")
    payload = {"project_name": "Only Once", "demo_link": "https://example.com"}
    first = client.post(
        f"/teams/{team.json()['id']}/submit",
        headers=participant["headers"],
        json=payload,
    )
    duplicate = client.post(
        f"/teams/{team.json()['id']}/submit",
        headers=participant["headers"],
        json=payload,
    )
    assert first.status_code == 201, first.text
    assert duplicate.status_code == 409, duplicate.text


def test_submissions_stop_outside_period_and_after_publication(
    client, organizer, participant, hackathon_factory,
    freeze_dates
):
    today = date.today()
    outside = hackathon_factory(
        organizer["headers"],
        title="Outside Period",
        registration_deadline=today,
        start_date=today + timedelta(days=1),
        end_date=today + timedelta(days=3),
    )
    client.post(
        f"/hackathons/{outside['id']}/register",
        headers=participant["headers"],
    )
    outside_team = client.post(
        "/teams",
        headers=participant["headers"],
        json={"name": "Outside Team", "hackathon_id": outside["id"]},
    )
    freeze_dates(today, "app.routes.submisions.date")
    outside_response = client.post(
        f"/teams/{outside_team.json()['id']}/submit",
        headers=participant["headers"],
        json={"project_name": "Too Early", "demo_link": "https://example.com"},
    )
    assert outside_response.status_code == 400, outside_response.text

    published = hackathon_factory(
        organizer["headers"],
        title="Submission Published",
        registration_deadline=today - timedelta(days=2),
        start_date=today - timedelta(days=1),
        end_date=today,
    )
    freeze_dates(
        today - timedelta(days=2),
        "app.routes.hackathon.date",
        "app.routes.teams.date",
    )
    client.post(
        f"/hackathons/{published['id']}/register",
        headers=participant["headers"],
    )
    published_team = client.post(
        "/teams",
        headers=participant["headers"],
        json={"name": "Published Submission Team", "hackathon_id": published["id"]},
    )
    freeze_dates(today - timedelta(days=1), "app.routes.submisions.date")
    submission = client.post(
        f"/teams/{published_team.json()['id']}/submit",
        headers=participant["headers"],
        json={"project_name": "Before Publish", "demo_link": "https://example.com"},
    )
    assert submission.status_code == 201, submission.text
    client.put(
        f"/submissions/{submission.json()['id']}/evaluate",
        headers=organizer["headers"],
        json={"score": 6},
    )
    freeze_dates(
        today + timedelta(days=1),
        "app.routes.leaderboard.date",
        "app.routes.submisions.date",
    )
    published_result = client.patch(
        f"/hackathons/{published['id']}/leaderboard/publish",
        headers=organizer["headers"],
    )
    assert published_result.status_code == 200, published_result.text
    late = client.post(
        f"/teams/{published_team.json()['id']}/submit",
        headers=participant["headers"],
        json={"project_name": "Too Late", "demo_link": "https://example.com"},
    )
    assert late.status_code == 400, late.text


def test_submission_privacy_is_enforced(
    client, organizer, participant, second_participant, second_organizer,
    hackathon_factory, freeze_dates
):
    today = date.today()
    hackathon = hackathon_factory(
        organizer["headers"],
        registration_deadline=today,
        start_date=today + timedelta(days=1),
        end_date=today + timedelta(days=2),
    )
    for user in (participant, second_participant):
        client.post(
            f"/hackathons/{hackathon['id']}/register",
            headers=user["headers"],
        )
    team = client.post(
        "/teams",
        headers=participant["headers"],
        json={"name": "Private Team", "hackathon_id": hackathon["id"]},
    )
    freeze_dates(today + timedelta(days=1), "app.routes.submisions.date")
    nonmember_submit = client.post(
        f"/teams/{team.json()['id']}/submit",
        headers=second_participant["headers"],
        json={"project_name": "Unauthorized", "demo_link": "https://example.com"},
    )
    member_submit = client.post(
        f"/teams/{team.json()['id']}/submit",
        headers=participant["headers"],
        json={"project_name": "Private Project", "demo_link": "https://example.com"},
    )
    assert nonmember_submit.status_code == 403, nonmember_submit.text
    assert member_submit.status_code == 201, member_submit.text

    member_view = client.get(
        f"/teams/{team.json()['id']}/submission",
        headers=participant["headers"],
    )
    outsider_view = client.get(
        f"/teams/{team.json()['id']}/submission",
        headers=second_participant["headers"],
    )
    assert member_view.status_code == 200, member_view.text
    assert member_view.json()["score"] is None
    assert outsider_view.status_code == 403, outsider_view.text

    owner_submissions = client.get(
        f"/hackathons/{hackathon['id']}/submissions",
        headers=organizer["headers"],
    )
    other_owner_submissions = client.get(
        f"/hackathons/{hackathon['id']}/submissions",
        headers=second_organizer["headers"],
    )
    assert owner_submissions.status_code == 200, owner_submissions.text
    assert owner_submissions.json()[0]["project_name"] == "Private Project"
    assert other_owner_submissions.status_code == 403, other_owner_submissions.text
