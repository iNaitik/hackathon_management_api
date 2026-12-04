import { authorizedFetch, getErrorDetail, requireAuth } from "./auth.js";

function formatDateTime(value) {
    if (!value) return "Not specified";
    const date = new Date(value);
    return Number.isNaN(date.getTime())
        ? "Not specified"
        : date.toLocaleString(undefined, {
            year: "numeric",
            month: "long",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit"
        });
}

function parseLocalDate(value) {
    if (!value) return null;
    const date = new Date(`${value}T00:00:00`);
    return Number.isNaN(date.getTime()) ? null : date;
}

function isSubmissionPeriodActive(hackathon) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const start = parseLocalDate(hackathon.start_date);
    const end = parseLocalDate(hackathon.end_date);
    return Boolean(start && end && today >= start && today <= end);
}

function getSubmissionPeriodMessage(hackathon) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const start = parseLocalDate(hackathon.start_date);
    const end = parseLocalDate(hackathon.end_date);
    if (!start || !end) return "Submission dates are unavailable. Contact the hackathon organizer.";
    if (start && today < start) return "The submission period has not started yet.";
    if (end && today > end) return "The submission period has ended.";
    return "";
}

function isSafeDemoUrl(value) {
    try {
        const url = new URL(value);
        return url.protocol === "http:" || url.protocol === "https:";
    } catch {
        return false;
    }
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

function userFacingError(error, fallback) {
    if (error instanceof TypeError || /failed to fetch|networkerror/i.test(error?.message || "")) {
        return "Unable to connect to the server. Please try again.";
    }
    return error?.message || fallback;
}

function setStatus(message, state = "") {
    const status = document.getElementById("submissionStatus");
    status.textContent = message;
    status.classList.toggle("error", state === "error");
    status.classList.toggle("success", state === "success");
}

export async function initializeSubmissionPage() {
    if (!requireAuth("participant")) return;

    const hackathonId = new URLSearchParams(window.location.search).get("id");
    const content = document.getElementById("submissionContent");
    if (!hackathonId) {
        setStatus("A hackathon ID is required.", "error");
        content.replaceChildren();
        return;
    }

    await loadSubmissionState(hackathonId);
}

async function loadSubmissionState(hackathonId) {
    const content = document.getElementById("submissionContent");
    content.replaceChildren();
    setStatus("Loading submission information...");

    try {
        const [hackathonResponse, teamResponse] = await Promise.all([
            authorizedFetch(`/hackathons/${hackathonId}`),
            authorizedFetch(`/hackathons/${hackathonId}/my-team`)
        ]);
        const hackathon = await readResponse(hackathonResponse, "Could not load hackathon details.");
        const team = await readResponse(teamResponse, "Could not determine your team.");
        if (!hackathon || typeof hackathon !== "object"
            || !Number.isInteger(hackathon.team_size)
            || (team !== null && (typeof team !== "object"
                || !Number.isInteger(team.id) || !Number.isInteger(team.capacity)))) {
            throw new Error("The server returned invalid hackathon or team information.");
        }

        document.getElementById("submissionPageTitle").textContent = hackathon.title;
        document.title = `${hackathon.title} Submission - HMA`;
        const backLink = document.getElementById("backToTeam");
        backLink.href = `./team.html?id=${encodeURIComponent(hackathon.id)}`;

        if (!team) {
            setStatus("You must join or create a team before submitting a project.", "error");
            const card = document.createElement("section");
            card.className = "submission-card";
            const heading = document.createElement("h2");
            heading.textContent = "Team required";
            const link = document.createElement("a");
            link.className = "primary-button";
            link.href = `./team.html?id=${encodeURIComponent(hackathon.id)}`;
            link.textContent = "Manage team";
            card.append(heading, link);
            content.append(card);
            return;
        }

        const submissionResponse = await authorizedFetch(`/teams/${team.id}/submission`);
        const submission = await readResponse(submissionResponse, "Could not load the project submission.");

        if (submission) {
            if (typeof submission !== "object" || !Number.isInteger(submission.id)) {
                throw new Error("The server returned invalid submission details.");
            }
            renderExistingSubmission(hackathon, team, submission, content);
            setStatus("Project submission found.");
            return;
        }

        const periodActive = isSubmissionPeriodActive(hackathon);
        const periodMessage = getSubmissionPeriodMessage(hackathon);
        if (periodMessage) {
            setStatus(periodMessage, "error");
        } else {
            setStatus("");
        }
        renderSubmissionForm(hackathon, team, content, periodActive);
    } catch (error) {
        setStatus(userFacingError(error, "Could not load submission information."), "error");
    }
}

function renderExistingSubmission(hackathon, team, submission, content) {
    const card = document.createElement("section");
    card.className = "submission-card";
    const heading = document.createElement("h2");
    heading.textContent = "Submitted project";
    card.append(heading);

    const details = document.createElement("dl");
    details.className = "submission-details";
    const fields = [
        ["Team", team.name],
        ["Hackathon", hackathon.title],
        ["Project name", submission.project_name],
        ["Submission date", formatDateTime(submission.created_at)],
        ["Status", "Submitted"]
    ];

    if (hackathon.leaderboard_published
        && submission.score !== null
        && submission.score !== undefined) {
        fields.push(["Evaluation score", `${submission.score} / 10`]);
    } else {
        fields.push(["Evaluation score", "Not published"]);
    }

    fields.forEach(([label, value]) => {
        const dt = document.createElement("dt");
        dt.textContent = label;
        const dd = document.createElement("dd");
        dd.textContent = value;
        details.append(dt, dd);
    });

    if (isSafeDemoUrl(submission.demo_link)) {
        const dt = document.createElement("dt");
        dt.textContent = "Demo link";
        const dd = document.createElement("dd");
        const link = document.createElement("a");
        link.href = submission.demo_link;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = submission.demo_link;
        dd.append(link);
        details.append(dt, dd);
    } else {
        const dt = document.createElement("dt");
        dt.textContent = "Demo link";
        const dd = document.createElement("dd");
        dd.textContent = "Unavailable";
        details.append(dt, dd);
    }

    card.append(details);
    content.append(card);
}

function renderSubmissionForm(hackathon, team, content, periodActive) {
    const teamMeetsMinimum = team.capacity >= hackathon.team_size;
    const card = document.createElement("section");
    card.className = "submission-card";
    const heading = document.createElement("h2");
    heading.textContent = "Submit project";
    const form = document.createElement("form");
    form.className = "submission-form";

    const nameLabel = document.createElement("label");
    nameLabel.htmlFor = "projectName";
    nameLabel.textContent = "Project name";
    const nameInput = document.createElement("input");
    nameInput.id = "projectName";
    nameInput.name = "project_name";
    nameInput.required = true;
    nameInput.minLength = 2;
    nameInput.maxLength = 150;

    const linkLabel = document.createElement("label");
    linkLabel.htmlFor = "demoLink";
    linkLabel.textContent = "Demo link";
    const linkInput = document.createElement("input");
    linkInput.id = "demoLink";
    linkInput.name = "demo_link";
    linkInput.type = "url";
    linkInput.required = true;
    linkInput.placeholder = "https://example.com";

    const button = document.createElement("button");
    button.type = "submit";
    button.className = "primary-button";
    button.textContent = "Submit project";
    button.disabled = !periodActive || !teamMeetsMinimum;

    const formStatus = document.createElement("p");
    formStatus.className = "submission-form-status";
    formStatus.setAttribute("role", "status");
    if (!teamMeetsMinimum) {
        const remainingMembers = hackathon.team_size - team.capacity;
        formStatus.textContent = `Your team needs ${remainingMembers} more member${remainingMembers === 1 ? "" : "s"} before it can submit.`;
        formStatus.classList.add("error");
    }

    form.append(nameLabel, nameInput, linkLabel, linkInput, button, formStatus);
    card.append(heading, form);
    content.append(card);

    form.addEventListener("submit", async event => {
        event.preventDefault();
        if (!teamMeetsMinimum) {
            const remainingMembers = hackathon.team_size - team.capacity;
            formStatus.textContent = `Your team needs ${remainingMembers} more member${remainingMembers === 1 ? "" : "s"} before it can submit.`;
            formStatus.className = "submission-form-status error";
            return;
        }
        if (button.disabled) return;
        const projectName = nameInput.value.trim();
        const projectNameLength = Array.from(projectName).length;
        if (projectNameLength < 2 || projectNameLength > 150) {
            formStatus.textContent = "Project name must contain between 2 and 150 characters.";
            formStatus.className = "submission-form-status error";
            return;
        }
        if (!isSafeDemoUrl(linkInput.value.trim())) {
            formStatus.textContent = "Enter a valid demo link using http:// or https://.";
            formStatus.className = "submission-form-status error";
            return;
        }
        button.disabled = true;
        button.textContent = "Submitting...";
        formStatus.textContent = "";

        try {
            const response = await authorizedFetch(`/teams/${team.id}/submit`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    project_name: projectName,
                    demo_link: linkInput.value.trim()
                })
            });
            const savedSubmission = await readResponse(response, "Could not submit the project.");
            if (!savedSubmission || typeof savedSubmission !== "object"
                || !Number.isInteger(savedSubmission.id)) {
                throw new Error("The server returned invalid submission details.");
            }
            await loadSubmissionState(hackathon.id);
        } catch (error) {
            formStatus.textContent = userFacingError(error, "Could not submit the project.");
            formStatus.className = "submission-form-status error";
            button.disabled = false;
            button.textContent = "Submit project";
        }
    });
}
