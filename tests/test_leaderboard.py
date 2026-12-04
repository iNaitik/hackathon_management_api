from datetime import date, timedelta


def test_owner_can_preview_ranked_leaderboard_and_privacy_is_enforced(
    client, create_user, organizer, second_organizer,
    participant, second_participant, hackathon_factory, freeze_dates
):
    today = date.today()
    third = create_user("third-participant@example.com", "participant")
    hackathon = hackathon_factory(
        organizer["headers"],
        team_size=1,
        registration_deadline=today,
        start_date=today + timedelta(days=1),
        end_date=today + timedelta(days=3),
    )
    teams = []
    scores = (8, 5, None)
    for index, (user, score) in enumerate(
        ((participant, scores[0]), (second_participant, scores[1]), (third, scores[2]))
    ):
        registration = client.post(
            f"/hackathons/{hackathon['id']}/register",
            headers=user["headers"],
        )
        assert registration.status_code == 201, registration.text
        team = client.post(
            "/teams",
            headers=user["headers"],
            json={"name": f"Preview Team {index}", "hackathon_id": hackathon["id"]},
        )
        assert team.status_code == 201, team.text
        teams.append(team.json())

    freeze_dates(today + timedelta(days=1), "app.routes.submisions.date")
    submissions = []
    for index, team in enumerate(teams):
        submission = client.post(
            f"/teams/{team['id']}/submit",
            headers=(participant, second_participant, third)[index]["headers"],
            json={
                "project_name": f"Preview Project {index}",
                "demo_link": "https://example.com",
            },
        )
        assert submission.status_code == 201, submission.text
        submissions.append(submission.json())

    for submission, score in zip(submissions[:2], (8, 5)):
        evaluated = client.put(
            f"/submissions/{submission['id']}/evaluate",
            headers=organizer["headers"],
            json={"score": score},
        )
        assert evaluated.status_code == 200, evaluated.text

    preview = client.get(
        f"/hackathons/{hackathon['id']}/leaderboard",
        headers=organizer["headers"],
    )
    participant_preview = client.get(
        f"/hackathons/{hackathon['id']}/leaderboard",
        headers=participant["headers"],
    )
    other_preview = client.get(
        f"/hackathons/{hackathon['id']}/leaderboard",
        headers=second_organizer["headers"],
    )
    assert preview.status_code == 200, preview.text
    assert [item["score"] for item in preview.json()] == [8, 5]
    assert participant_preview.status_code == 403, participant_preview.text
    assert other_preview.status_code == 403, other_preview.text


def test_project_evaluation_persists_for_owner(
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
        json={"name": "Evaluated Team", "hackathon_id": hackathon["id"]},
    )
    freeze_dates(today + timedelta(days=1), "app.routes.submisions.date")
    submission = client.post(
        f"/teams/{team.json()['id']}/submit",
        headers=participant["headers"],
        json={"project_name": "Evaluated Project", "demo_link": "https://example.com"},
    )
    assert submission.status_code == 201, submission.text
    evaluation = client.put(
        f"/submissions/{submission.json()['id']}/evaluate",
        headers=organizer["headers"],
        json={"score": 9},
    )
    assert evaluation.status_code == 200, evaluation.text
    assert evaluation.json()["score"] == 9


def test_invalid_evaluation_scores_are_unprocessable(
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
        json={"name": "Score Validation Team", "hackathon_id": hackathon["id"]},
    )
    freeze_dates(today + timedelta(days=1), "app.routes.submisions.date")
    submission = client.post(
        f"/teams/{team.json()['id']}/submit",
        headers=participant["headers"],
        json={"project_name": "Score Validation", "demo_link": "https://example.com"},
    )
    assert submission.status_code == 201, submission.text

    invalid_scores = (0, 11, 7.5, True, "8")
    for score in invalid_scores:
        response = client.put(
            f"/submissions/{submission.json()['id']}/evaluate",
            json={"score": score},
            headers=organizer["headers"],
        )
        assert response.status_code == 422, response.text


def test_participants_and_other_organizers_cannot_evaluate(
    client, organizer, second_organizer, participant,
    hackathon_factory, freeze_dates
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
        json={"name": "Unauthorized Evaluation", "hackathon_id": hackathon["id"]},
    )
    freeze_dates(today + timedelta(days=1), "app.routes.submisions.date")
    submission = client.post(
        f"/teams/{team.json()['id']}/submit",
        headers=participant["headers"],
        json={"project_name": "Protected Evaluation", "demo_link": "https://example.com"},
    )
    assert submission.status_code == 201, submission.text

    participant_result = client.put(
        f"/submissions/{submission.json()['id']}/evaluate",
        headers=participant["headers"],
        json={"score": 8},
    )
    organizer_result = client.put(
        f"/submissions/{submission.json()['id']}/evaluate",
        headers=second_organizer["headers"],
        json={"score": 8},
    )
    assert participant_result.status_code == 403, participant_result.text
    assert organizer_result.status_code == 403, organizer_result.text


def test_publication_rejects_before_end_no_submissions_and_unevaluated(
    client, organizer, participant, hackathon_factory, freeze_dates
):
    today = date.today()

    before_end = hackathon_factory(
        organizer["headers"],
        title="Before End",
        registration_deadline=today,
        start_date=today + timedelta(days=1),
        end_date=today + timedelta(days=2),
    )
    freeze_dates(today, "app.routes.leaderboard.date")
    before_response = client.patch(
        f"/hackathons/{before_end['id']}/leaderboard/publish",
        headers=organizer["headers"],
    )
    assert before_response.status_code == 400, before_response.text
    assert before_response.json()["detail"] == "Hackathon has not ended yet"

    no_submissions = hackathon_factory(
        organizer["headers"],
        title="No Submissions",
        registration_deadline=today - timedelta(days=3),
        start_date=today - timedelta(days=2),
        end_date=today - timedelta(days=1),
    )
    freeze_dates(today, "app.routes.leaderboard.date")
    no_submission_response = client.patch(
        f"/hackathons/{no_submissions['id']}/leaderboard/publish",
        headers=organizer["headers"],
    )
    assert no_submission_response.status_code == 400, no_submission_response.text
    assert no_submission_response.json()["detail"] == "No projects have been submitted"

    unevaluated = hackathon_factory(
        organizer["headers"],
        title="Unevaluated",
        registration_deadline=today - timedelta(days=3),
        start_date=today - timedelta(days=2),
        end_date=today - timedelta(days=1),
    )
    freeze_dates(
        today - timedelta(days=3),
        "app.routes.hackathon.date",
        "app.routes.teams.date",
    )
    client.post(
        f"/hackathons/{unevaluated['id']}/register",
        headers=participant["headers"],
    )
    team = client.post(
        "/teams",
        headers=participant["headers"],
        json={"name": "Unevaluated Team", "hackathon_id": unevaluated["id"]},
    )
    freeze_dates(today - timedelta(days=2), "app.routes.submisions.date")
    submission = client.post(
        f"/teams/{team.json()['id']}/submit",
        headers=participant["headers"],
        json={"project_name": "Unevaluated Project", "demo_link": "https://example.com"},
    )
    assert submission.status_code == 201, submission.text
    freeze_dates(today, "app.routes.leaderboard.date")
    unevaluated_response = client.patch(
        f"/hackathons/{unevaluated['id']}/leaderboard/publish",
        headers=organizer["headers"],
    )
    assert unevaluated_response.status_code == 400, unevaluated_response.text
    assert unevaluated_response.json()["detail"] == "All submissions must be evaluated before publishing"


def test_owner_publishes_after_end_and_scores_become_visible(
    client, organizer, participant, hackathon_factory, freeze_dates
):
    today = date.today()
    hackathon = hackathon_factory(
        organizer["headers"],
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
        f"/hackathons/{hackathon['id']}/register",
        headers=participant["headers"],
    )
    team = client.post(
        "/teams",
        headers=participant["headers"],
        json={"name": "Published Ranking", "hackathon_id": hackathon["id"]},
    )
    freeze_dates(today - timedelta(days=1), "app.routes.submisions.date")
    submission = client.post(
        f"/teams/{team.json()['id']}/submit",
        headers=participant["headers"],
        json={"project_name": "Published Project", "demo_link": "https://example.com"},
    )
    assert submission.status_code == 201, submission.text
    evaluated = client.put(
        f"/submissions/{submission.json()['id']}/evaluate",
        headers=organizer["headers"],
        json={"score": 10},
    )
    assert evaluated.status_code == 200, evaluated.text

    freeze_dates(today + timedelta(days=1), "app.routes.leaderboard.date")
    published = client.patch(
        f"/hackathons/{hackathon['id']}/leaderboard/publish",
        headers=organizer["headers"],
    )
    assert published.status_code == 200, published.text

    participant_leaderboard = client.get(
        f"/hackathons/{hackathon['id']}/leaderboard",
        headers=participant["headers"],
    )
    own_submission = client.get(
        f"/teams/{team.json()['id']}/submission",
        headers=participant["headers"],
    )
    assert participant_leaderboard.status_code == 200, participant_leaderboard.text
    assert participant_leaderboard.json()[0]["score"] == 10
    assert own_submission.status_code == 200, own_submission.text
    assert own_submission.json()["score"] == 10


def test_post_publication_actions_are_rejected_and_ranking_is_unchanged(
    client, organizer, participant, hackathon_factory, freeze_dates
):
    today = date.today()
    hackathon = hackathon_factory(
        organizer["headers"],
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
        f"/hackathons/{hackathon['id']}/register",
        headers=participant["headers"],
    )
    team = client.post(
        "/teams",
        headers=participant["headers"],
        json={"name": "Immutable Ranking", "hackathon_id": hackathon["id"]},
    )
    freeze_dates(today - timedelta(days=1), "app.routes.submisions.date")
    submission = client.post(
        f"/teams/{team.json()['id']}/submit",
        headers=participant["headers"],
        json={"project_name": "Immutable Project", "demo_link": "https://example.com"},
    )
    assert submission.status_code == 201, submission.text
    client.put(
        f"/submissions/{submission.json()['id']}/evaluate",
        headers=organizer["headers"],
        json={"score": 6},
    )
    freeze_dates(today + timedelta(days=1), "app.routes.leaderboard.date")
    publish = client.patch(
        f"/hackathons/{hackathon['id']}/leaderboard/publish",
        headers=organizer["headers"],
    )
    assert publish.status_code == 200, publish.text
    before = client.get(
        f"/hackathons/{hackathon['id']}/leaderboard",
        headers=organizer["headers"],
    )

    duplicate = client.patch(
        f"/hackathons/{hackathon['id']}/leaderboard/publish",
        headers=organizer["headers"],
    )
    evaluation = client.put(
        f"/submissions/{submission.json()['id']}/evaluate",
        headers=organizer["headers"],
        json={"score": 10},
    )
    update_payload = {
        "title": "Updated After Publish",
        "description": hackathon["description"],
        "location": hackathon["location"],
        "team_size": hackathon["team_size"],
        "registration_deadline": hackathon["registration_deadline"],
        "start_date": hackathon["start_date"],
        "end_date": hackathon["end_date"],
    }
    update = client.put(
        f"/hackathons/{hackathon['id']}",
        headers=organizer["headers"],
        json=update_payload,
    )
    freeze_dates(today + timedelta(days=1), "app.routes.submisions.date")
    new_submission = client.post(
        f"/teams/{team.json()['id']}/submit",
        headers=participant["headers"],
        json={"project_name": "New Project", "demo_link": "https://example.com"},
    )
    after = client.get(
        f"/hackathons/{hackathon['id']}/leaderboard",
        headers=organizer["headers"],
    )

    assert duplicate.status_code == 400, duplicate.text
    assert evaluation.status_code == 400, evaluation.text
    assert update.status_code == 400, update.text
    assert new_submission.status_code == 400, new_submission.text
    assert after.json() == before.json()
