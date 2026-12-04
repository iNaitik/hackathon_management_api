import { authorizedFetch, getErrorDetail, requireAuth } from "./auth.js";

async function readResponse(response, fallback) {
    let data;
    try {
        data = await response.json();
    } catch {
        if (response.ok) throw new Error("The server returned an invalid response.");
        data = null;
    }
    if (!response.ok) {
        const error = new Error(getErrorDetail(data, response.status, fallback));
        error.status = response.status;
        throw error;
    }
    return data;
}

function setStatus(element, message, isError = false) {
    element.textContent = message;
    element.classList.toggle("error", isError);
}

function userFacingError(error, fallback) {
    if (error instanceof TypeError || /failed to fetch|networkerror/i.test(error?.message || "")) {
        return "Unable to connect to the server. Please try again.";
    }
    return error?.message || fallback;
}

function formatDate(value) {
    if (!value) return "Not specified";
    const date = new Date(`${value}T00:00:00`);
    return Number.isNaN(date.getTime())
        ? "Not specified"
        : date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function isValidHackathon(hackathon) {
    return hackathon && typeof hackathon === "object"
        && Number.isInteger(hackathon.id)
        && typeof hackathon.title === "string"
        && typeof hackathon.start_date === "string"
        && typeof hackathon.end_date === "string"
        && typeof hackathon.leaderboard_published === "boolean";
}

function isValidLeaderboard(entries) {
    return Array.isArray(entries) && entries.every(entry =>
        entry && Number.isInteger(entry.team_id)
        && typeof entry.team_name === "string"
        && typeof entry.project_name === "string"
        && Number.isInteger(entry.score) && entry.score >= 1 && entry.score <= 10
    );
}

function appendRankingRows(body, entries) {
    body.replaceChildren();
    const orderedEntries = [...entries].sort((first, second) => second.score - first.score);
    let rank = 0;
    let previousScore = null;

    orderedEntries.forEach((entry, index) => {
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
        body.append(row);
    });
}

async function loadPublishedHackathonList(status, list) {
    setStatus(status, "Loading published leaderboards...");
    try {
        const response = await authorizedFetch("/hackathons");
        const hackathons = await readResponse(response, "Could not load hackathons.");
        if (!Array.isArray(hackathons) || hackathons.some(item =>
            !isValidHackathon(item)
        )) {
            throw new Error("The server returned an invalid hackathon list.");
        }

        const publishedHackathons = hackathons.filter(item => item.leaderboard_published);
        list.replaceChildren();
        list.hidden = false;
        if (!publishedHackathons.length) {
            setStatus(status, "No hackathon results have been published yet.");
            return;
        }

        for (const hackathon of publishedHackathons) {
            const card = document.createElement("article");
            card.className = "published-hackathon-card";
            const heading = document.createElement("h2");
            heading.textContent = hackathon.title;
            const dates = document.createElement("p");
            dates.textContent = `${formatDate(hackathon.start_date)} - ${formatDate(hackathon.end_date)}`;
            const action = document.createElement("a");
            action.className = "primary-button";
            action.href = `./leaderboard.html?id=${encodeURIComponent(hackathon.id)}`;
            action.textContent = "View results";
            card.append(heading, dates, action);
            list.append(card);
        }
        setStatus(status, "");
    } catch (error) {
        list.replaceChildren();
        list.hidden = true;
        setStatus(status, userFacingError(error, "Could not load published leaderboards."), true);
    }
}

async function loadHackathonLeaderboard(id, status, results, tableWrap, tableBody, emptyState) {
    setStatus(status, "Loading leaderboard...");
    results.hidden = true;
    tableBody.replaceChildren();
    tableWrap.hidden = true;
    emptyState.hidden = true;
    let detailsLoaded = false;

    try {
        const hackathonResponse = await authorizedFetch(`/hackathons/${encodeURIComponent(id)}`);
        const hackathon = await readResponse(hackathonResponse, "Could not load hackathon details.");
        if (!isValidHackathon(hackathon) || hackathon.id !== Number(id)) {
            throw new Error("The server returned invalid hackathon details.");
        }
        detailsLoaded = true;

        document.title = `${hackathon.title} Leaderboard - HMA`;
        document.getElementById("leaderboardPageHeading").textContent = hackathon.title;
        document.getElementById("resultsTitle").textContent = hackathon.title;
        document.getElementById("resultsDates").textContent =
            `${formatDate(hackathon.start_date)} - ${formatDate(hackathon.end_date)}`;
        const publicationBadge = document.getElementById("resultsPublicationBadge");
        publicationBadge.textContent = hackathon.leaderboard_published ? "Published" : "Draft";
        publicationBadge.className = `results-publication-badge ${hackathon.leaderboard_published ? "published" : "draft"}`;
        results.hidden = false;

        if (!hackathon.leaderboard_published) {
            setStatus(status, "Results have not been published yet.");
            return;
        }

        const leaderboardResponse = await authorizedFetch(
            `/hackathons/${encodeURIComponent(id)}/leaderboard`
        );
        const entries = await readResponse(leaderboardResponse, "Could not load published results.");
        if (!isValidLeaderboard(entries)) {
            throw new Error("The server returned an invalid leaderboard.");
        }

        if (!entries.length) {
            emptyState.hidden = false;
            setStatus(status, "");
            return;
        }

        appendRankingRows(tableBody, entries);
        tableWrap.hidden = false;
        setStatus(status, "");
    } catch (error) {
        results.hidden = !detailsLoaded;
        setStatus(
            status,
            error?.status === 403
                ? "Results have not been published yet."
                : userFacingError(error, "Could not load the leaderboard."),
            error?.status !== 403
        );
    }
}

export async function initializeLeaderboardPage() {
    if (!requireAuth()) return;

    const status = document.getElementById("leaderboardPageStatus");
    const list = document.getElementById("publishedHackathons");
    const results = document.getElementById("leaderboardResults");
    const tableWrap = document.getElementById("leaderboardTableWrap");
    const tableBody = document.getElementById("leaderboardTableBody");
    const emptyState = document.getElementById("resultsEmptyState");
    const id = new URLSearchParams(window.location.search).get("id");

    if (!id) {
        results.hidden = true;
        await loadPublishedHackathonList(status, list);
        return;
    }
    if (!/^[1-9]\d*$/.test(id)) {
        setStatus(status, "A valid hackathon ID is required.", true);
        return;
    }

    list.hidden = true;
    await loadHackathonLeaderboard(id, status, results, tableWrap, tableBody, emptyState);
}

if (document.getElementById("leaderboardPageStatus")) {
    initializeLeaderboardPage();
}
