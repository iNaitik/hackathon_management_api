import { authorizedFetch, getErrorDetail, logout, requireAuth } from "./auth.js";

function formatDate(value, includeTime = false) {
    if (!value) return "Not specified";
    const date = new Date(includeTime ? value : `${value}T00:00:00`);
    return Number.isNaN(date.getTime())
        ? "Not specified"
        : date.toLocaleString(undefined, includeTime
            ? { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }
            : { year: "numeric", month: "short", day: "numeric" });
}

function getEventStatus(hackathon) {
    if (hackathon.leaderboard_published) return "Results published";
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const start = new Date(`${hackathon.start_date}T00:00:00`);
    const end = new Date(`${hackathon.end_date}T00:00:00`);
    if (end < today) return "Completed";
    if (start > today) return "Upcoming";
    return "In progress";
}

async function readResponse(response, fallback) {
    if (response.status === 204) return null;
    let data;
    try {
        data = await response.json();
    } catch {
        if (response.ok) throw new Error("The server returned an invalid response.");
        data = null;
    }
    if (!response.ok) throw new Error(getErrorDetail(data, response.status, fallback));
    return data;
}

function setTableState(statusElement, wrapElement, message = "", isError = false) {
    statusElement.textContent = message;
    statusElement.classList.toggle("error", isError);
    wrapElement.hidden = Boolean(message);
}

function isSafeExternalUrl(value) {
    if (!value) return false;
    try {
        const url = new URL(value);
        return url.protocol === "http:" || url.protocol === "https:";
    } catch {
        return false;
    }
}

function addOverviewFact(container, label, value) {
    const wrapper = document.createElement("div");
    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    dd.textContent = value;
    wrapper.append(dt, dd);
    container.append(wrapper);
}

function setUnavailableStats() {
    ["participantStat", "teamStat", "submissionStat", "evaluatedStat", "pendingStat"].forEach(id => {
        document.getElementById(id).textContent = "Unavailable";
    });
}

function renderHackathonHeader(hackathon) {
    document.title = `${hackathon.title} - HMA`;
    document.getElementById("managementTitle").textContent = hackathon.title;
    document.getElementById("managementStatus").textContent = getEventStatus(hackathon);
    const editLink = document.getElementById("editHackathonLink");
    editLink.href = `./organizer-dashboard.html?edit=${encodeURIComponent(hackathon.id)}`;
    editLink.hidden = hackathon.leaderboard_published;
    if (hackathon.leaderboard_published) editLink.textContent = "Editing disabled";

    const overview = document.getElementById("overviewDetails");
    overview.replaceChildren();
    addOverviewFact(overview, "Description", hackathon.description || "No description provided.");
    addOverviewFact(overview, "Location", hackathon.location || "Not specified");
    addOverviewFact(overview, "Required team size", String(hackathon.team_size));
    addOverviewFact(overview, "Dates",
        `${formatDate(hackathon.start_date)} - ${formatDate(hackathon.end_date)}`
    );
    addOverviewFact(overview, "Registration deadline", formatDate(hackathon.registration_deadline));
    addOverviewFact(overview, "Publication", hackathon.leaderboard_published ? "Published" : "Draft");
    document.getElementById("overviewSection").hidden = false;
}

function getPublicationBlockReason(hackathon, submissions, submissionsLoaded) {
    if (hackathon.leaderboard_published) return "The leaderboard has already been published.";
    if (!submissionsLoaded || !Array.isArray(submissions)) {
        return "Could not verify project submissions. Reload this page to try again.";
    }

    const endDate = new Date(`${hackathon.end_date}T00:00:00`);
    if (Number.isNaN(endDate.getTime())) return "Could not determine whether the hackathon has ended.";
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (today <= endDate) return "The hackathon has not ended yet.";
    if (!submissions.length) return "No projects have been submitted.";
    if (submissions.some(submission => submission.score === null || submission.score === undefined)) {
        return "Evaluate all remaining projects before publishing.";
    }
    return "";
}

export async function initializeOrganizerHackathonPage() {
    if (!requireAuth("organizer")) return;

    document.getElementById("managementLogout")?.addEventListener("click", logout);
    const hackathonId = new URLSearchParams(window.location.search).get("id");
    const managementStatus = document.getElementById("managementStatus");

    if (!hackathonId || !/^\d+$/.test(hackathonId)) {
        managementStatus.textContent = "A valid hackathon ID is required.";
        managementStatus.classList.add("error");
        setUnavailableStats();
        return;
    }

    let hackathon;
    try {
        const ownedResponse = await authorizedFetch("/organizer/hackathons");
        const ownedHackathons = await readResponse(ownedResponse, "Could not verify hackathon ownership.");
        if (!Array.isArray(ownedHackathons)) {
            throw new Error("The server returned an invalid owned hackathon list.");
        }
        const ownedHackathon = ownedHackathons.find(item => item?.id === Number(hackathonId));
        if (!ownedHackathon) {
            throw new Error("You do not have permission to manage this hackathon.");
        }

        const response = await authorizedFetch(`/hackathons/${encodeURIComponent(hackathonId)}`);
        hackathon = await readResponse(response, "Could not load the hackathon.");
        if (!hackathon || typeof hackathon !== "object" || !Number.isInteger(hackathon.id)
            || !Number.isInteger(hackathon.team_size)
            || typeof hackathon.end_date !== "string"
            || typeof hackathon.leaderboard_published !== "boolean") {
            throw new Error("The server returned invalid hackathon data.");
        }
    } catch (error) {
        managementStatus.textContent = error?.message || "Could not load the hackathon.";
        managementStatus.classList.add("error");
        setUnavailableStats();
        return;
    }

    renderHackathonHeader(hackathon);

    const participantStatus = document.getElementById("participantStatus");
    const participantWrap = document.getElementById("participantTableWrap");
    const participantBody = document.getElementById("participantTableBody");
    let participantsLoaded = false;
    try {
        const response = await authorizedFetch(`/hackathons/${encodeURIComponent(hackathonId)}/participants`);
        const participants = await readResponse(response, "Could not load registered participants.");
        if (!Array.isArray(participants)) throw new Error("The server returned an invalid participant list.");
        participantsLoaded = true;
        participantBody.replaceChildren();
        if (!participants.length) {
            setTableState(participantStatus, participantWrap, "No registered participants.");
        } else {
            setTableState(participantStatus, participantWrap);
            participantWrap.hidden = false;
            document.getElementById("participantCount").textContent = `${participants.length} participant${participants.length === 1 ? "" : "s"}`;
            for (const participant of participants) {
                const row = document.createElement("tr");
                [participant.user_id, participant.name, participant.email,
                    formatDate(participant.registered_at, true)].forEach(value => {
                    const cell = document.createElement("td");
                    cell.textContent = value == null ? "Not specified" : String(value);
                    row.append(cell);
                });
                participantBody.append(row);
            }
        }
        document.getElementById("participantStat").textContent = String(participants.length);
    } catch (error) {
        setTableState(participantStatus, participantWrap, error?.message || "Could not load registered participants.", true);
        document.getElementById("participantStat").textContent = "Unavailable";
        document.getElementById("participantCount").textContent = "Unavailable";
    }

    const teamStatus = document.getElementById("teamStatus");
    const teamWrap = document.getElementById("teamTableWrap");
    const teamBody = document.getElementById("teamTableBody");
    let teams = null;
    let teamsLoaded = false;
    try {
        const response = await authorizedFetch(`/hackathons/${encodeURIComponent(hackathonId)}/teams`);
        teams = await readResponse(response, "Could not load teams.");
        if (!Array.isArray(teams)) throw new Error("The server returned an invalid team list.");
        teamsLoaded = true;
        teamBody.replaceChildren();
        if (!teams.length) {
            setTableState(teamStatus, teamWrap, "No teams have been created.");
        } else {
            setTableState(teamStatus, teamWrap);
            teamWrap.hidden = false;
            document.getElementById("teamCount").textContent = `${teams.length} team${teams.length === 1 ? "" : "s"}`;
            for (const team of teams) {
                const row = document.createElement("tr");
                const capacity = Number.isInteger(team.capacity) ? team.capacity : 0;
                const values = [team.id, team.name, capacity, hackathon.team_size, formatDate(team.created_at, true)];
                values.forEach(value => {
                    const cell = document.createElement("td");
                    cell.textContent = value == null ? "Not specified" : String(value);
                    row.append(cell);
                });
                const capacityCell = document.createElement("td");
                const badge = document.createElement("span");
                const full = capacity >= hackathon.team_size;
                badge.className = `capacity-badge ${full ? "full" : "available"}`;
                badge.textContent = full ? "Full" : "Available";
                capacityCell.append(badge);
                row.append(capacityCell);
                teamBody.append(row);
            }
        }
        document.getElementById("teamStat").textContent = String(teams.length);
    } catch (error) {
        setTableState(teamStatus, teamWrap, error?.message || "Could not load teams.", true);
        document.getElementById("teamStat").textContent = "Unavailable";
        document.getElementById("teamCount").textContent = "Unavailable";
    }

    const leaderboardBadge = document.getElementById("leaderboardPublicationBadge");
    const leaderboardVisibilityStatus = document.getElementById("leaderboardVisibilityStatus");
    const leaderboardEligibilityStatus = document.getElementById("leaderboardEligibilityStatus");
    const leaderboardPreviewStatus = document.getElementById("leaderboardPreviewStatus");
    const leaderboardPreviewWrap = document.getElementById("leaderboardPreviewTableWrap");
    const leaderboardPreviewBody = document.getElementById("leaderboardPreviewBody");
    const publishButton = document.getElementById("publishLeaderboardButton");
    const viewPublishedLink = document.getElementById("viewPublishedLeaderboardLink");
    const publishStatus = document.getElementById("leaderboardPublishStatus");
    let latestSubmissions = null;
    let submissionsLoaded = false;
    let evaluationsInProgress = 0;
    let publicationInProgress = false;

    function setEvaluationControlsDisabled(disabled) {
        document.querySelectorAll(".evaluation-controls input, .evaluation-controls button")
            .forEach(control => { control.disabled = disabled; });
    }

    function updatePublicationControls() {
        const published = hackathon.leaderboard_published;
        leaderboardBadge.textContent = published ? "Published" : "Draft";
        leaderboardBadge.className = `status-badge ${published ? "published" : "draft"}`;
        leaderboardVisibilityStatus.textContent = published
            ? "Published results are visible to authenticated users."
            : "Only you can view these rankings until the leaderboard is published.";
        publishButton.hidden = published;
        viewPublishedLink.hidden = !published;
        viewPublishedLink.href = `./leaderboard.html?id=${encodeURIComponent(hackathon.id)}`;

        let reason = getPublicationBlockReason(hackathon, latestSubmissions, submissionsLoaded);
        if (!reason && evaluationsInProgress) {
            reason = "Wait for evaluation updates to finish before publishing.";
        }
        if (!reason && publicationInProgress) reason = "Publishing leaderboard...";
        leaderboardEligibilityStatus.textContent = reason
            || "All requirements are met. You can publish this leaderboard.";
        leaderboardEligibilityStatus.classList.toggle("error", Boolean(reason));
        publishButton.disabled = Boolean(reason);
    }

    async function renderLeaderboardPreview() {
        leaderboardPreviewBody.replaceChildren();
        leaderboardPreviewWrap.hidden = true;
        setTableState(leaderboardPreviewStatus, leaderboardPreviewWrap, "Loading leaderboard...");

        try {
            const response = await authorizedFetch(
                `/hackathons/${encodeURIComponent(hackathonId)}/leaderboard`
            );
            const entries = await readResponse(response, "Could not load the leaderboard preview.");
            if (!Array.isArray(entries) || entries.some(entry =>
                !entry || !Number.isInteger(entry.team_id)
                || typeof entry.team_name !== "string"
                || typeof entry.project_name !== "string"
                || !Number.isInteger(entry.score) || entry.score < 1 || entry.score > 10
            )) {
                throw new Error("The server returned an invalid leaderboard.");
            }

            if (!entries.length) {
                setTableState(leaderboardPreviewStatus, leaderboardPreviewWrap,
                    "No projects have been evaluated yet.");
                return false;
            }

            const sortedEntries = [...entries].sort((first, second) => second.score - first.score);
            let rank = 0;
            let previousScore = null;
            sortedEntries.forEach((entry, index) => {
                if (index === 0 || entry.score !== previousScore) rank = index + 1;
                previousScore = entry.score;

                const row = document.createElement("tr");
                if (rank === 1) row.classList.add("first-place");
                [String(rank), entry.team_name, entry.project_name, `${entry.score} / 10`]
                    .forEach(value => {
                        const cell = document.createElement("td");
                        cell.textContent = value;
                        row.append(cell);
                    });
                leaderboardPreviewBody.append(row);
            });
            setTableState(leaderboardPreviewStatus, leaderboardPreviewWrap);
            leaderboardPreviewWrap.hidden = false;
            return true;
        } catch (error) {
            setTableState(
                leaderboardPreviewStatus,
                leaderboardPreviewWrap,
                error?.message || "Could not load the leaderboard preview.",
                true
            );
            return false;
        }
    }

    const renderSubmissions = async () => {
        const submissionStatus = document.getElementById("submissionStatus");
        const submissionWrap = document.getElementById("submissionTableWrap");
        const submissionBody = document.getElementById("submissionTableBody");
        submissionBody.replaceChildren();
        submissionWrap.hidden = true;
        setTableState(submissionStatus, submissionWrap, "Loading submissions...");
        try {
            const response = await authorizedFetch(`/hackathons/${encodeURIComponent(hackathonId)}/submissions`);
            const submissions = await readResponse(response, "Could not load project submissions.");
            if (!Array.isArray(submissions) || submissions.some(submission =>
                !submission || !Number.isInteger(submission.id) || !Number.isInteger(submission.team_id)
                || (submission.score !== null && submission.score !== undefined
                    && (!Number.isInteger(submission.score) || submission.score < 1 || submission.score > 10))
            )) {
                throw new Error("The server returned an invalid submission list.");
            }
            latestSubmissions = submissions;
            submissionsLoaded = true;
            const teamNames = new Map((teamsLoaded && teams ? teams : []).map(team => [team.id, team.name]));
            if (!submissions.length) {
                setTableState(submissionStatus, submissionWrap, "No project submissions.");
            } else {
                setTableState(submissionStatus, submissionWrap);
                submissionWrap.hidden = false;
            }
            document.getElementById("submissionCount").textContent = submissions.length
                ? `${submissions.length} submission${submissions.length === 1 ? "" : "s"}`
                : "0 submissions";

            let evaluatedCount = 0;
            for (const submission of submissions) {
                if (Number.isInteger(submission.score)) evaluatedCount++;
                const row = document.createElement("tr");
                const basicValues = [
                    submission.id,
                    teamNames.get(submission.team_id) || "Unknown team",
                    submission.project_name,
                    null,
                    formatDate(submission.created_at, true),
                    submission.score == null ? "Not Evaluated" : "Evaluated",
                    submission.score == null ? "Not Evaluated" : String(submission.score)
                ];
                for (let index = 0; index < basicValues.length; index++) {
                    const cell = document.createElement("td");
                    if (index === 3) {
                        if (isSafeExternalUrl(submission.demo_link)) {
                            const link = document.createElement("a");
                            link.className = "demo-link";
                            link.href = submission.demo_link;
                            link.target = "_blank";
                            link.rel = "noopener noreferrer";
                            link.textContent = "Open demo";
                            cell.append(link);
                        } else {
                            cell.textContent = submission.demo_link ? "Invalid demo URL" : "Not provided";
                        }
                    } else if (index === 5) {
                        const status = document.createElement("span");
                        status.className = `evaluation-status ${submission.score == null ? "" : "evaluated"}`;
                        status.textContent = basicValues[index];
                        cell.append(status);
                    } else {
                        cell.textContent = basicValues[index] == null ? "Not specified" : String(basicValues[index]);
                    }
                    row.append(cell);
                }

                const evaluationCell = document.createElement("td");
                evaluationCell.className = "evaluation-cell";
                const controls = document.createElement("div");
                controls.className = "evaluation-controls";
                const input = document.createElement("input");
                input.type = "number";
                input.min = "1";
                input.max = "10";
                input.step = "1";
                input.className = "score-input";
                input.setAttribute("aria-label", `Score for submission ${submission.id}`);
                input.value = submission.score == null ? "" : String(submission.score);
                const evaluateButton = document.createElement("button");
                evaluateButton.type = "button";
                evaluateButton.className = "primary-button";
                evaluateButton.textContent = submission.score == null ? "Evaluate" : "Update";
                if (hackathon.leaderboard_published || publicationInProgress) {
                    input.disabled = true;
                    evaluateButton.disabled = true;
                    if (hackathon.leaderboard_published) {
                        evaluateButton.textContent = "Final score";
                        evaluationCell.title = "Evaluation is locked after leaderboard publication.";
                    }
                }
                evaluateButton.addEventListener("click", async () => {
                    if (evaluateButton.disabled || publicationInProgress) return;
                    const score = Number(input.value);
                    if (!/^\d+$/.test(input.value) || !Number.isInteger(score) || score < 1 || score > 10) {
                        submissionStatus.textContent = "Score must be an integer from 1 to 10.";
                        submissionStatus.className = "table-status error";
                        return;
                    }
                    evaluateButton.disabled = true;
                    input.disabled = true;
                    evaluateButton.textContent = "Saving...";
                    evaluationsInProgress++;
                    updatePublicationControls();
                    try {
                        const evaluationResponse = await authorizedFetch(
                            `/submissions/${encodeURIComponent(submission.id)}/evaluate`,
                            {
                                method: "PUT",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ score })
                            }
                        );
                        await readResponse(evaluationResponse, "Could not save the evaluation.");
                        const refreshed = await renderSubmissions();
                        await renderLeaderboardPreview();
                        if (refreshed) {
                            submissionStatus.textContent = "Evaluation saved successfully.";
                            submissionStatus.className = "table-status success";
                        }
                    } catch (error) {
                        submissionStatus.textContent = error?.message || "Could not save the evaluation.";
                        submissionStatus.className = "table-status error";
                        evaluateButton.disabled = false;
                        input.disabled = false;
                        evaluateButton.textContent = submission.score == null ? "Evaluate" : "Update";
                    } finally {
                        evaluationsInProgress--;
                        updatePublicationControls();
                    }
                });
            controls.append(input, evaluateButton);
            evaluationCell.append(controls);
            row.append(evaluationCell);
            submissionBody.append(row);
            }

            document.getElementById("submissionStat").textContent = String(submissions.length);
            document.getElementById("evaluatedStat").textContent = String(evaluatedCount);
            document.getElementById("pendingStat").textContent = String(submissions.length - evaluatedCount);
            updatePublicationControls();
        } catch (error) {
            latestSubmissions = null;
            submissionsLoaded = false;
            setTableState(submissionStatus, submissionWrap, error?.message || "Could not load project submissions.", true);
            document.getElementById("submissionStat").textContent = "Unavailable";
            document.getElementById("evaluatedStat").textContent = "Unavailable";
            document.getElementById("pendingStat").textContent = "Unavailable";
            document.getElementById("submissionCount").textContent = "Unavailable";
            updatePublicationControls();
        }
        return submissionsLoaded;
    };
    publishButton.addEventListener("click", async () => {
        if (publishButton.disabled || publicationInProgress || evaluationsInProgress) return;
        const confirmed = window.confirm(
            "Publish this leaderboard?\n\nRankings will become visible to other authenticated users. " +
            "Evaluation scores will be locked, this hackathon can no longer be edited, and new project " +
            "submissions will not be accepted. Publication cannot be reversed in the current application."
        );
        if (!confirmed) return;

        publicationInProgress = true;
        publishButton.textContent = "Publishing...";
        publishStatus.textContent = "Publishing leaderboard...";
        publishStatus.className = "table-status";
        setEvaluationControlsDisabled(true);
        updatePublicationControls();
        let publicationConfirmed = false;
        try {
            const response = await authorizedFetch(
                `/hackathons/${encodeURIComponent(hackathonId)}/leaderboard/publish`,
                { method: "PATCH" }
            );
            const result = await readResponse(response, "Could not publish the leaderboard.");
            if (!result || result.hackathon_id !== Number(hackathonId)
                || result.leaderboard_published !== true) {
                throw new Error("The server did not confirm leaderboard publication.");
            }
            publicationConfirmed = true;

            const latestResponse = await authorizedFetch(
                `/hackathons/${encodeURIComponent(hackathonId)}`
            );
            const latestHackathon = await readResponse(latestResponse, "Could not refresh the hackathon.");
            if (!latestHackathon || latestHackathon.id !== Number(hackathonId)
                || !Number.isInteger(latestHackathon.team_size)
                || typeof latestHackathon.end_date !== "string"
                || latestHackathon.leaderboard_published !== true) {
                throw new Error("The server returned invalid published hackathon details.");
            }
            hackathon = latestHackathon;
            renderHackathonHeader(hackathon);
            await renderSubmissions();
            await renderLeaderboardPreview();
            publishStatus.textContent = "Leaderboard published successfully.";
            publishStatus.className = "table-status success";
        } catch (error) {
            if (publicationConfirmed) {
                hackathon.leaderboard_published = true;
                renderHackathonHeader(hackathon);
                publishStatus.textContent =
                    "Leaderboard was published, but the latest information could not be refreshed. Reload this page to confirm all data.";
            } else {
                publishStatus.textContent = error?.message || "Could not publish the leaderboard.";
            }
            publishStatus.className = "table-status error";
        } finally {
            publicationInProgress = false;
            publishButton.textContent = "Publish leaderboard";
            setEvaluationControlsDisabled(hackathon.leaderboard_published);
            updatePublicationControls();
        }
    });

    await renderSubmissions();
    await renderLeaderboardPreview();

    if (!participantsLoaded) document.getElementById("participantStat").textContent = "Unavailable";
    if (!teamsLoaded) document.getElementById("teamStat").textContent = "Unavailable";
    if (!submissionsLoaded) {
        document.getElementById("submissionStat").textContent = "Unavailable";
        document.getElementById("evaluatedStat").textContent = "Unavailable";
        document.getElementById("pendingStat").textContent = "Unavailable";
    }
}

if (document.getElementById("managementTitle")) {
    initializeOrganizerHackathonPage();
}
