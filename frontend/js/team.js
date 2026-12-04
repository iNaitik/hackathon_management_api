import { authorizedFetch, getErrorDetail, requireAuth } from "./auth.js";

const INVITE_CODE_PATTERN = /^[A-Z0-9]{4}$/;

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

function getTeamFormationState(hackathon) {
    if (hackathon.leaderboard_published) {
        return { allowed: false, message: "Team creation and joining are closed because the leaderboard has been published." };
    }
    if (typeof hackathon.end_date !== "string") {
        return { allowed: false, message: "Team creation and joining are unavailable because the hackathon end date could not be verified." };
    }

    const endDate = new Date(`${hackathon.end_date}T00:00:00`);
    if (Number.isNaN(endDate.getTime())) {
        return { allowed: false, message: "Team creation and joining are unavailable because the hackathon end date could not be verified." };
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (today > endDate) {
        return { allowed: false, message: "Team creation and joining are closed because the hackathon has ended." };
    }
    return { allowed: true, message: "" };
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
        const response = await authorizedFetch(`/teams/${encodeURIComponent(team.id)}/submission`);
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

    if (typeof team.invite_code === "string" && INVITE_CODE_PATTERN.test(team.invite_code)) {
        const invitePanel = document.createElement("section");
        invitePanel.className = "invite-code-panel";
        const inviteHeading = document.createElement("h3");
        inviteHeading.textContent = "Your invitation code";
        const instruction = document.createElement("p");
        instruction.textContent = "Share this code privately with the teammates you want to invite.";
        const code = document.createElement("code");
        code.className = "invite-code";
        code.textContent = team.invite_code;
        const copyButton = document.createElement("button");
        copyButton.type = "button";
        copyButton.className = "secondary-button";
        copyButton.textContent = "Copy Code";
        const copyStatus = document.createElement("p");
        copyStatus.className = "team-form-status";
        copyStatus.setAttribute("role", "status");

        copyButton.addEventListener("click", async () => {
            if (!navigator.clipboard?.writeText) {
                copyStatus.textContent = "Clipboard access is unavailable. Select and copy the code manually.";
                copyStatus.className = "team-form-status error";
                return;
            }
            copyButton.disabled = true;
            try {
                await navigator.clipboard.writeText(team.invite_code);
                copyStatus.textContent = "Invitation code copied.";
                copyStatus.className = "team-form-status success";
            } catch {
                copyStatus.textContent = "Could not copy the code. Select and copy it manually.";
                copyStatus.className = "team-form-status error";
            } finally {
                copyButton.disabled = false;
            }
        });

        invitePanel.append(inviteHeading, instruction, code, copyButton, copyStatus);
        card.append(invitePanel);
    } else {
        const privacyNote = document.createElement("p");
        privacyNote.className = "invite-code-note";
        privacyNote.textContent = "Only the team creator can access the invitation code.";
        card.append(privacyNote);
    }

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
    const formation = getTeamFormationState(hackathon);
    const joinControls = [];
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
    input.minLength = 2;
    input.maxLength = 100;
    input.autocomplete = "off";
    const button = document.createElement("button");
    button.type = "submit";
    button.className = "primary-button";
    button.textContent = "Create team";
    button.disabled = !formation.allowed;
    const formStatus = document.createElement("p");
    formStatus.className = "team-form-status";
    formStatus.setAttribute("role", "status");
    form.append(label, input, button, formStatus);
    createCardElement.append(createHeading, form);

    if (!formation.allowed) {
        const lifecycle = document.createElement("p");
        lifecycle.className = "team-form-status";
        lifecycle.textContent = formation.message;
        createCardElement.append(lifecycle);
    }

    const creationCard = createCard("", createCardElement);
    creationCard.classList.add("create-team-card");
    content.append(creationCard);

    const setMutationState = busy => {
        mutationInProgress = busy;
        button.disabled = busy || !formation.allowed;
        joinControls.forEach(({ control, full, submit, cancel }) => {
            control.disabled = busy || full || !formation.allowed;
            if (submit) submit.disabled = busy || !formation.allowed;
            if (cancel) cancel.disabled = busy;
        });
    };

    form.addEventListener("submit", async event => {
        event.preventDefault();
        if (mutationInProgress || !formation.allowed) return;
        const teamName = input.value.trim();
        if (teamName.length < 2 || teamName.length > 100) {
            formStatus.textContent = "Team name must contain between 2 and 100 characters.";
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
            if (!createdTeam || !Number.isInteger(createdTeam.id)
                || !Number.isInteger(createdTeam.created_by)
                || typeof createdTeam.invite_code !== "string"
                || !INVITE_CODE_PATTERN.test(createdTeam.invite_code)) {
                throw new Error("The team was created, but the server did not return a valid invitation code.");
            }
            content.replaceChildren();
            setStatus("");
            await renderMyTeam(hackathon, createdTeam, content);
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
            setStatus(formation.message);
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

            const joinButton = document.createElement("button");
            joinButton.type = "button";
            joinButton.className = "secondary-button";
            joinButton.textContent = full ? "Team full" : "Join team";
            joinButton.disabled = full || !formation.allowed;

            const joinForm = document.createElement("form");
            joinForm.className = "team-form invite-form";
            joinForm.hidden = true;
            const joinHeading = document.createElement("h4");
            joinHeading.textContent = `Join ${team.name}`;
            const inviteLabel = document.createElement("label");
            inviteLabel.textContent = "Four-character invitation code";
            const inviteInput = document.createElement("input");
            inviteInput.name = "invite_code";
            inviteInput.type = "text";
            inviteInput.required = true;
            inviteInput.minLength = 4;
            inviteInput.maxLength = 4;
            inviteInput.pattern = "[A-Z0-9]{4}";
            inviteInput.autocomplete = "off";
            inviteInput.autocapitalize = "characters";
            inviteInput.spellcheck = false;
            const joinStatus = document.createElement("p");
            joinStatus.className = "team-form-status";
            joinStatus.setAttribute("role", "status");
            const actions = document.createElement("div");
            actions.className = "invite-form-actions";
            const submit = document.createElement("button");
            submit.type = "submit";
            submit.className = "primary-button";
            submit.textContent = "Join";
            const cancel = document.createElement("button");
            cancel.type = "button";
            cancel.className = "secondary-button";
            cancel.textContent = "Cancel";
            actions.append(submit, cancel);
            inviteLabel.htmlFor = `inviteCode-${team.id}`;
            inviteInput.id = `inviteCode-${team.id}`;
            joinForm.append(joinHeading, inviteLabel, inviteInput, actions, joinStatus);

            joinControls.push({ control: joinButton, full, submit, cancel });
            joinButton.addEventListener("click", () => {
                if (mutationInProgress || !formation.allowed || full) return;
                joinButton.hidden = true;
                joinForm.hidden = false;
                inviteInput.focus();
            });
            inviteInput.addEventListener("input", () => {
                const start = inviteInput.selectionStart;
                const end = inviteInput.selectionEnd;
                inviteInput.value = inviteInput.value.toUpperCase();
                if (start !== null && end !== null) inviteInput.setSelectionRange(start, end);
            });
            cancel.addEventListener("click", () => {
                if (mutationInProgress) return;
                inviteInput.value = "";
                joinStatus.textContent = "";
                joinStatus.className = "team-form-status";
                joinForm.hidden = true;
                joinButton.hidden = false;
            });
            joinForm.addEventListener("submit", async event => {
                event.preventDefault();
                if (mutationInProgress || !formation.allowed) return;
                const inviteCode = inviteInput.value.trim().toUpperCase();
                inviteInput.value = inviteCode;
                if (!INVITE_CODE_PATTERN.test(inviteCode)) {
                    joinStatus.textContent = "Enter exactly four uppercase letters or numbers.";
                    joinStatus.className = "team-form-status error";
                    return;
                }

                setMutationState(true);
                submit.textContent = "Joining...";
                joinStatus.textContent = "";
                try {
                    const joinResponse = await authorizedFetch(
                        `/teams/${encodeURIComponent(team.id)}/join`,
                        {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ invite_code: inviteCode })
                        }
                    );
                    await readJsonResponse(joinResponse, "Could not join the team.");
                    await loadTeamState(hackathonId);
                } catch (error) {
                    joinStatus.textContent = userFacingError(error, "Could not join the team.");
                    joinStatus.className = "team-form-status error";
                    setMutationState(false);
                    submit.textContent = "Join";
                }
            });

            item.append(name, capacity, joinButton, joinForm);
            list.append(item);
        });
        teamsCard.append(list);
        setStatus(formation.message);
    } catch (error) {
        setStatus(userFacingError(error, "Could not load available teams."), true);
    }
}
