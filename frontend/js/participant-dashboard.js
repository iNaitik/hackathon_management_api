import { authorizedFetch, getErrorDetail, requireAuth } from "./auth.js";

function formatDate(value) {
    if (!value) return "Not specified";
    const date = new Date(`${value}T00:00:00`);
    return Number.isNaN(date.getTime())
        ? "Not specified"
        : date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function getEventStatus(hackathon) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const start = new Date(`${hackathon.start_date}T00:00:00`);
    const end = new Date(`${hackathon.end_date}T00:00:00`);
    if (end < today) return "Completed";
    if (start > today) return "Upcoming";
    return "In progress";
}

async function readResponse(response, fallback) {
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

function userFacingError(error) {
    if (error instanceof TypeError || /failed to fetch|networkerror/i.test(error?.message || "")) {
        return "Unable to connect to the server. Please try again.";
    }
    return error?.message || "Could not load registered hackathons.";
}

export async function initializeParticipantDashboard() {
    if (!requireAuth("participant")) return;

    const status = document.getElementById("dashboardStatus");
    const grid = document.getElementById("registeredHackathons");

    try {
        const response = await authorizedFetch("/participant/hackathons");
        const hackathons = await readResponse(response, "Could not load registered hackathons.");
        if (!Array.isArray(hackathons)
            || hackathons.some(hackathon => !hackathon || typeof hackathon !== "object"
                || !Number.isInteger(hackathon.id))) {
            throw new Error("The server returned an invalid hackathon list.");
        }

        grid.replaceChildren();
        if (!hackathons.length) {
            status.textContent = "";
            const empty = document.createElement("div");
            empty.className = "dashboard-empty";
            const heading = document.createElement("h3");
            heading.textContent = "No registered hackathons";
            const text = document.createElement("p");
            text.textContent = "Browse the available hackathons and register for one.";
            const link = document.createElement("a");
            link.className = "primary-button";
            link.href = "./hackathon.html";
            link.textContent = "Browse hackathons";
            empty.append(heading, text, link);
            grid.append(empty);
            return;
        }

        status.textContent = "";
        for (const hackathon of hackathons) {
            const card = document.createElement("article");
            card.className = "dashboard-hackathon-card";

            const heading = document.createElement("h3");
            heading.textContent = hackathon.title;
            const statusBadge = document.createElement("span");
            statusBadge.className = "dashboard-status-badge";
            statusBadge.textContent = getEventStatus(hackathon);

            const details = document.createElement("dl");
            details.className = "dashboard-facts";
            [
                ["Location", hackathon.location || "Not specified"],
                ["Registration deadline", formatDate(hackathon.registration_deadline)],
                ["Start date", formatDate(hackathon.start_date)],
                ["End date", formatDate(hackathon.end_date)]
            ].forEach(([label, value]) => {
                const dt = document.createElement("dt");
                dt.textContent = label;
                const dd = document.createElement("dd");
                dd.textContent = value;
                details.append(dt, dd);
            });

            const actions = document.createElement("div");
            actions.className = "dashboard-actions";
            const view = document.createElement("a");
            view.className = "secondary-button";
            view.href = `./hackathon-details.html?id=${encodeURIComponent(hackathon.id)}`;
            view.textContent = "View details";

            const team = document.createElement("a");
            team.className = "primary-button";
            team.href = `./team.html?id=${encodeURIComponent(hackathon.id)}`;
            team.textContent = "Manage team";
            actions.append(view, team);

            if (hackathon.leaderboard_published) {
                const results = document.createElement("a");
                results.className = "secondary-button";
                results.href = `./leaderboard.html?id=${encodeURIComponent(hackathon.id)}`;
                results.textContent = "View results";
                actions.append(results);
            }

            card.append(heading, statusBadge, details, actions);
            grid.append(card);
        }
    } catch (error) {
        status.textContent = userFacingError(error);
        status.classList.add("error");
    }
}
