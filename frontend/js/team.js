import { authorizedFetch, getErrorDetail, requireAuth } from "./auth.js";

function formatDate(value) {
    if (!value) return "Not specified";
    const date = new Date(`${value}T00:00:00`);
    return Number.isNaN(date.getTime())
        ? "Not specified"
        : date.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
}

function setStatus(message, isError = false) {
    const status = document.getElementById("teamStatus");
    if (!status) return;
    status.textContent = message;
    status.classList.toggle("error", isError);
}

function createCard(title, content) {
    const card = document.createElement("section");
    card.className = "team-card";
    if (title) {
        const heading = document.createElement("h2");
        heading.textContent = title;
        card.append(heading);
    }
    if (content) card.append(content);
    return card;
}

async function readJsonResponse(response, fallback) {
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

function userFacingError(error, fallback) {
    if (error instanceof TypeError || /failed to fetch|networkerror/i.test(error?.message || "")) {
        return "Unable to connect to the server. Please try again.";
    }
    return error?.message || fallback;
}

export async function initializeTeamPage() {
    if (!requireAuth("participant")) return;

    const hackathonId = new URLSearchParams(window.location.search).get("id");
    const content = document.getElementById("teamContent");
    if (!hackathonId) {
        setStatus("A hackathon ID is required. Return to the hackathon list.", true);
        content.replaceChildren();
        return;
    }

    const backLink = document.getElementById("backToHackathon");
    backLink.href = `./hackathon-details.html?id=${encodeURIComponent(hackathonId)}`;

    await loadTeamState(hackathonId);
}

async function loadTeamState(hackathonId) {
    const content = document.getElementById("teamContent");
    content.replaceChildren();
    setStatus("Loading team information...");

    try {
        const [hackathonResponse, registrationResponse, teamResponse] = await Promise.all([
            authorizedFetch(`/hackathons/${hackathonId}`),
            authorizedFetch(`/hackathons/${hackathonId}/registration`),
            authorizedFetch(`/hackathons/${hackathonId}/my-team`)
        ]);

        const hackathon = await readJsonResponse(hackathonResponse, "Could not load hackathon details.");
        const registration = await readJsonResponse(registrationResponse, "Could not check registration.");
        const team = await readJsonResponse(teamResponse, "Could not load your team.");

        if (!hackathon || typeof hackathon !== "object"
            || !registration || typeof registration.registered !== "boolean"
            || (team !== null && (typeof team !== "object" || !Number.isInteger(team.id)))) {
            throw new Error("The server returned invalid team information.");
        }

        document.getElementById("teamPageTitle").textContent = hackathon.title;
        document.title = `${hackathon.title} Teams - HMA`;

        if (!registration.registered) {
            setStatus("Registration is required before creating or joining a team.", true);
            const card = document.createElement("section");
            card.className = "team-card";
            const heading = document.createElement("h2");
            heading.textContent = "Registration required";
            const text = document.createElement("p");
            text.textContent = `Register for ${hackathon.title} before managing a team.`;
            const link = document.createElement("a");
            link.className = "primary-button";
            link.href = `./hackathon-details.html?id=${encodeURIComponent(hackathonId)}`;
            link.textContent = "Register for this hackathon";
            card.append(heading, text, link);
            content.append(card);
            return;
        }

        setStatus("");
        if (team) {
            await renderMyTeam(hackathon, team, content);
        } else {
            await renderTeamSelection(hackathon, hackathonId, content);
        }
    } catch (error) {
        setStatus(userFacingError(error, "Could not load team information."), true);
    }
}

async function renderMyTeam(hackathon, team, content) {
    let submission = null;
    let submissionError = null;
    try {
        const response = await authorizedFetch(`/teams/${team.id}/submission`);
        submission = await readJsonResponse(response, "Could not load the project submission.");
    } catch (error) {
        submissionError = error;
    }

    const card = document.createElement("section");
    card.className = "team-card my-team-card";

    const heading = document.createElement("h2");
    heading.textContent = "My Team";
    card.append(heading);

    const facts = document.createElement("dl");
    facts.className = "team-facts";
    [
        ["Team name", team.name],
        ["Team ID", String(team.id)],
        ["Hackathon", hackathon.title],
        ["Members", `${team.capacity} / ${hackathon.team_size}`],
        ["Project", submissionError
            ? "Status unavailable"
            : submission ? submission.project_name : "Not submitted"]
    ].forEach(([label, value]) => {
        const dt = document.createElement("dt");
        dt.textContent = label;
        const dd = document.createElement("dd");
        dd.textContent = value;
        facts.append(dt, dd);
    });
    card.append(facts);

    const link = document.createElement("a");
    link.className = "primary-button";
    link.href = `./submission.html?id=${encodeURIComponent(hackathon.id)}&team=${encodeURIComponent(team.id)}`;
    link.textContent = submissionError
        ? "Check project submission"
        : submission ? "View project submission" : "Submit a project";
    card.append(link);
    content.append(card);
    if (submissionError) {
        setStatus(`Team loaded, but project status could not be checked: ${submissionError.message}`, true);
    }
}

async function renderTeamSelection(hackathon, hackathonId, content) {
    let mutationInProgress = false;
    let joinControls = [];
    const createCardElement = document.createElement("div");
    const createHeading = document.createElement("h2");
    createHeading.textContent = "Create a team";
    const form = document.createElement("form");
    form.id = "createTeamForm";
    form.className = "team-form";

    const label = document.createElement("label");
    label.htmlFor = "teamName";
    label.textContent = "Team name";
    const input = document.createElement("input");
    input.id = "teamName";
    input.name = "name";
    input.required = true;
    input.maxLength = 100;
    input.autocomplete = "off";
    const button = document.createElement("button");
    button.type = "submit";
    button.className = "primary-button";
    button.textContent = "Create team";
    button.disabled = true;
    const formStatus = document.createElement("p");
    formStatus.className = "team-form-status";
    formStatus.setAttribute("role", "status");
    form.append(label, input, button, formStatus);
    createCardElement.append(createHeading, form);

    const creationCard = createCard("", createCardElement);
    creationCard.classList.add("create-team-card");
    content.append(creationCard);

    const setMutationState = busy => {
        mutationInProgress = busy;
        button.disabled = busy;
        joinControls.forEach(({ control, full }) => {
            control.disabled = busy || full;
        });
    };

    form.addEventListener("submit", async event => {
        event.preventDefault();
        if (mutationInProgress) return;
        const teamName = input.value.trim();
        if (!teamName) {
            formStatus.textContent = "Enter a team name.";
            formStatus.className = "team-form-status error";
            return;
        }
        setMutationState(true);
        button.textContent = "Creating...";
        formStatus.textContent = "";

        try {
            const response = await authorizedFetch("/teams", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name: teamName, hackathon_id: Number(hackathonId) })
            });
            const createdTeam = await readJsonResponse(response, "Team could not be created.");
            if (!createdTeam || !Number.isInteger(createdTeam.id)) {
                throw new Error("The server returned invalid team information.");
            }
            await loadTeamState(hackathonId);
        } catch (error) {
            formStatus.textContent = userFacingError(error, "Team could not be created.");
            formStatus.className = "team-form-status error";
            setMutationState(false);
            button.textContent = "Create team";
        }
    });

    const teamsCard = document.createElement("section");
    teamsCard.className = "team-card available-teams";
    const teamsHeading = document.createElement("h2");
    teamsHeading.textContent = "Available teams";
    teamsCard.append(teamsHeading);
    content.append(teamsCard);
    setStatus("Loading available teams...");

    try {
        const response = await authorizedFetch(`/hackathons/${hackathonId}/teams`);
        const teams = await readJsonResponse(response, "Could not load available teams.");
        if (!Array.isArray(teams)
            || teams.some(team => !team || typeof team !== "object"
                || !Number.isInteger(team.id)
                || typeof team.name !== "string"
                || !Number.isInteger(team.capacity))) {
            throw new Error("The server returned an invalid teams list.");
        }

        if (!teams.length) {
            const empty = document.createElement("p");
            empty.className = "empty-state";
            empty.textContent = "No teams have been created yet.";
            teamsCard.append(empty);
            button.disabled = false;
            setStatus("");
            return;
        }

        const list = document.createElement("div");
        list.className = "team-list";
        teams.forEach(team => {
            const item = document.createElement("article");
            item.className = "team-list-item";
            const name = document.createElement("h3");
            name.textContent = team.name;
            const capacity = document.createElement("p");
            const full = team.capacity >= hackathon.team_size;
            capacity.textContent = `${team.capacity} / ${hackathon.team_size} members${full ? " - Full" : ""}`;
            const join = document.createElement("button");
            join.type = "button";
            join.className = "secondary-button";
            join.textContent = full ? "Team full" : "Join team";
            join.disabled = full;
            joinControls.push({ control: join, full });

            join.addEventListener("click", async () => {
                if (mutationInProgress || join.disabled) return;
                setMutationState(true);
                join.textContent = "Joining...";
                try {
                    const joinResponse = await authorizedFetch(`/teams/${team.id}/join`, { method: "POST" });
                    await readJsonResponse(joinResponse, "Could not join the team.");
                    await loadTeamState(hackathonId);
                } catch (error) {
                    setStatus(userFacingError(error, "Could not join the team."), true);
                    setMutationState(false);
                    join.textContent = full ? "Team full" : "Join team";
                }
            });

            item.append(name, capacity, join);
            list.append(item);
        });
        teamsCard.append(list);
        button.disabled = false;
        setStatus("");
    } catch (error) {
        button.disabled = false;
        setStatus(userFacingError(error, "Could not load available teams."), true);
    }
}
