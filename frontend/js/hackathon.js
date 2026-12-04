import { authorizedFetch, getErrorDetail, getRole, isAuthenticated } from "./auth.js";

let registrationState = {
    hackathonId: null,
    ready: false,
    submitting: false
};

async function readJson(response, fallback) {
    let data;
    try {
        data = await response.json();
    } catch {
        if (response.ok) {
            throw new Error("The server returned an invalid response.");
        }
        data = null;
    }

    if (!response.ok) {
        const error = new Error(getErrorDetail(data, response.status, fallback));
        error.status = response.status;
        throw error;
    }
    return data;
}

function userFacingError(error, fallback) {
    if (error instanceof TypeError || /failed to fetch|networkerror/i.test(error?.message || "")) {
        return "Unable to connect to the server. Please try again.";
    }
    return error?.message || fallback;
}

function validId(id) {
    return typeof id === "string" && /^[1-9]\d*$/.test(id);
}

function setStatus(element, message, isError = false) {
    if (!element) return;
    element.textContent = message;
    element.classList.toggle("error", isError);
}

function addLoginLink(statusElement, text) {
    if (!statusElement) return;
    statusElement.replaceChildren(document.createTextNode(`${text} `));
    const login = document.createElement("a");
    login.href = "./login.html";
    login.className = "login-button";
    login.textContent = "Log in";
    statusElement.append(login);
}

export async function getHackathons() {
    const statusMessage = document.getElementById("statusMessage");
    const hackathonList = document.getElementById("hackathonList");
    if (!hackathonList) return;

    hackathonList.replaceChildren();
    if (!isAuthenticated()) {
        addLoginLink(statusMessage, "Log in to browse hackathons.");
        return;
    }

    setStatus(statusMessage, "Loading hackathons...");
    hackathonList.setAttribute("aria-busy", "true");

    try {
        const response = await authorizedFetch("/hackathons");
        const hackathons = await readJson(response, "Could not load hackathons.");
        if (!Array.isArray(hackathons)) {
            throw new Error("The server returned an invalid hackathon list.");
        }

        if (hackathons.length === 0) {
            setStatus(statusMessage, "No hackathons are available right now.");
            return;
        }

        displayHackathons(hackathons);
        setStatus(statusMessage, "");
    } catch (error) {
        setStatus(statusMessage, userFacingError(error, "Could not load hackathons."), true);
    } finally {
        hackathonList.removeAttribute("aria-busy");
    }
}

function displayHackathons(hackathons) {
    const hackathonList = document.getElementById("hackathonList");
    if (!hackathonList) return;
    hackathonList.replaceChildren();

    hackathons.forEach(hackathon => {
        const hackathonCard = document.createElement("article");
        hackathonCard.classList.add("hackathon-card");
        hackathonCard.tabIndex = 0;

        const header = document.createElement("div");
        header.className = "hackathon-card-header";
        const content = document.createElement("div");
        const title = document.createElement("h2");
        title.textContent = hackathon.title || "Untitled hackathon";
        const description = document.createElement("p");
        description.textContent = hackathon.description || "No description provided.";
        content.append(title, description);
        const status = document.createElement("span");
        status.className = "hackathon-card-id";
        status.textContent = formatEventStatus(hackathon);
        header.append(content, status);

        const meta = document.createElement("div");
        meta.className = "hackathon-card-meta";
        const dates = document.createElement("span");
        dates.textContent = `Event: ${formatDate(hackathon.start_date)} - ${formatDate(hackathon.end_date)}`;
        meta.append(dates);
        hackathonCard.append(header, meta);

        const openDetails = () => {
            if (validId(String(hackathon.id))) {
                window.location.href = `hackathon-details.html?id=${encodeURIComponent(hackathon.id)}`;
            }
        };
        hackathonCard.addEventListener("click", openDetails);
        hackathonCard.addEventListener("keydown", event => {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                openDetails();
            }
        });
        hackathonList.append(hackathonCard);
    });
}

function formatDate(value) {
    if (!value) return "Not specified";
    const date = new Date(`${value}T00:00:00`);
    return Number.isNaN(date.getTime())
        ? "Not specified"
        : date.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
}

function formatEventStatus(hackathon) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const start = hackathon.start_date ? new Date(`${hackathon.start_date}T00:00:00`) : null;
    const end = hackathon.end_date ? new Date(`${hackathon.end_date}T00:00:00`) : null;
    if (end && end < today) return "Completed";
    if (start && start > today) return "Upcoming";
    if (start && end) return "In progress";
    return "Schedule unavailable";
}

export async function getHackathonDetails() {
    const hackathonId = new URLSearchParams(window.location.search).get("id");
    const statusMessage = document.getElementById("statusMessage");
    const controls = document.getElementById("registrationControls");
    const registerButton = document.getElementById("registerButton");
    const manageTeamLink = document.getElementById("joinTeamBtn");
    const loginLink = document.getElementById("loginToRegister");
    const registrationMessage = document.getElementById("registrationMessage");
    registrationState = { hackathonId: null, ready: false, submitting: false };

    if (registerButton) {
        registerButton.disabled = true;
        registerButton.hidden = true;
    }
    if (manageTeamLink) manageTeamLink.hidden = true;
    if (loginLink) loginLink.hidden = true;

    if (!validId(hackathonId)) {
        const title = document.getElementById("hackathonTitle");
        if (title) title.textContent = "Hackathon ID is required.";
        setStatus(statusMessage, "A valid hackathon ID is required.", true);
        if (controls) controls.hidden = true;
        return;
    }

    if (!isAuthenticated()) {
        const title = document.getElementById("hackathonTitle");
        const description = document.getElementById("hackathonDescription");
        if (title) title.textContent = "Log in to view hackathon details.";
        if (description) description.textContent = "Sign in to view this hackathon and its registration options.";
        if (controls) controls.hidden = false;
        if (loginLink) loginLink.hidden = false;
        setStatus(statusMessage, "Log in to view hackathon details and register.");
        setStatus(registrationMessage, "Login is required to register for this hackathon.");
        return;
    }

    const role = getRole();
    if (role !== "participant") {
        if (controls) controls.hidden = true;
    } else {
        if (controls) controls.hidden = false;
        setStatus(registrationMessage, "Checking registration status...");
    }

    let detailsLoaded = false;
    try {
        const detailsResponse = await authorizedFetch(`/hackathons/${hackathonId}`);
        const hackathon = await readJson(detailsResponse, "Could not load hackathon details.");
        if (!hackathon || typeof hackathon !== "object" || Number(hackathon.id) !== Number(hackathonId)) {
            throw new Error("The server returned invalid hackathon details.");
        }
        displayHackathonDetails(hackathon);
        detailsLoaded = true;
        setStatus(statusMessage, "");

        if (role !== "participant") return;

        const registered = await checkRegistration(hackathonId);
        registrationState = { hackathonId, ready: true, submitting: false };

        if (registered) {
            showManageTeam(hackathonId);
            setStatus(registrationMessage, "You are registered for this hackathon.");
            return;
        }

        const closed = registrationIsClosed(hackathon.registration_deadline);
        if (closed === null) {
            registrationState.ready = false;
            setStatus(registrationMessage, "Registration deadline is unavailable.", true);
            return;
        }
        if (closed) {
            if (registerButton) registerButton.hidden = true;
            setStatus(registrationMessage, "Registration Closed");
            return;
        }

        if (registerButton) {
            registerButton.hidden = false;
            registerButton.disabled = false;
            registerButton.textContent = "Register";
            registerButton.addEventListener("click", () => registerForHackathon(hackathonId));
        }
        setStatus(registrationMessage, "");
    } catch (error) {
        registrationState = { hackathonId, ready: false, submitting: false };
        const message = userFacingError(error, "Could not load hackathon details.");
        if (!detailsLoaded) {
            const title = document.getElementById("hackathonTitle");
            if (title) title.textContent = "Hackathon details unavailable.";
            setStatus(statusMessage, message, true);
        }
        if (registerButton) {
            registerButton.hidden = true;
            registerButton.disabled = true;
        }
        if (manageTeamLink) manageTeamLink.hidden = true;
        if (role === "participant") {
            setStatus(
                registrationMessage,
                `Registration status unavailable: ${message}`,
                true
            );
        }
    }
}

function registrationIsClosed(deadlineValue) {
    if (!deadlineValue) return null;
    const deadline = new Date(`${deadlineValue}T00:00:00`);
    if (Number.isNaN(deadline.getTime())) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return today > deadline;
}

function displayHackathonDetails(hackathon) {
    const title = hackathon.title || "Untitled hackathon";
    const description = hackathon.description || "No description has been provided.";
    const datesLabel = `${formatDate(hackathon.registration_deadline)} - ${formatDate(hackathon.end_date)}`;

    document.title = `${title} - Hackathon Details`;
    document.getElementById("hackathonTitle").textContent = title;
    document.getElementById("hackathonDescription").textContent = description;
    document.getElementById("hackathonChallenge").textContent = description;
    document.getElementById("hackathonEyebrow").textContent = `HACKATHON · #${hackathon.id}`;
    document.getElementById("hackathonDates").textContent = datesLabel;
    document.getElementById("hackathonLocation").textContent = hackathon.location || "Not specified";
    document.getElementById("hackathonTeamSize").textContent =
        hackathon.team_size ? `${hackathon.team_size} people` : "Not specified";
    document.getElementById("hackathonCreatedBy").textContent =
        hackathon.created_by ? `Organizer #${hackathon.created_by}` : "Not specified";
    const resultsLink = document.getElementById("viewHackathonResults");
    if (resultsLink) {
        resultsLink.href = `./leaderboard.html?id=${encodeURIComponent(hackathon.id)}`;
        resultsLink.hidden = !hackathon.leaderboard_published;
    }

    setScheduleTime("hackathonRegistrationTime", hackathon.registration_deadline);
    setScheduleTime("hackathonStartTime", hackathon.start_date);
    setScheduleTime("hackathonEndTime", hackathon.end_date);
}

function setScheduleTime(elementId, value) {
    const element = document.getElementById(elementId);
    if (!element) return;
    element.textContent = formatDate(value);
    if (value) element.dateTime = value;
}

export async function checkRegistration(hackathonId) {
    if (!validId(hackathonId)) {
        throw new Error("A valid hackathon ID is required.");
    }
    const response = await authorizedFetch(`/hackathons/${hackathonId}/registration`);
    const data = await readJson(response, "Could not check registration status.");
    if (!data || typeof data.registered !== "boolean") {
        throw new Error("The server returned an invalid registration status.");
    }
    return data.registered;
}

function showManageTeam(hackathonId) {
    const registerButton = document.getElementById("registerButton");
    const manageTeamLink = document.getElementById("joinTeamBtn");
    if (registerButton) {
        registerButton.hidden = true;
        registerButton.disabled = true;
    }
    if (manageTeamLink) {
        manageTeamLink.href = `./team.html?id=${encodeURIComponent(hackathonId)}`;
        manageTeamLink.textContent = "Manage Team";
        manageTeamLink.hidden = false;
    }
}

export async function registerForHackathon(hackathonId) {
    const registerButton = document.getElementById("registerButton");
    const registrationMessage = document.getElementById("registrationMessage");
    if (!registerButton || !validId(hackathonId)
        || registrationState.hackathonId !== hackathonId
        || !registrationState.ready
        || registrationState.submitting
        || registerButton.disabled
        || registerButton.hidden) {
        return;
    }

    registrationState.submitting = true;
    registerButton.disabled = true;
    registerButton.textContent = "Registering...";

    try {
        const response = await authorizedFetch(`/hackathons/${hackathonId}/register`, { method: "POST" });
        const data = await readJson(response, "Registration failed.");
        showManageTeam(hackathonId);
        setStatus(registrationMessage, data?.detail || "Successfully registered!");
    } catch (error) {
        if (error?.status === 409 || /already registered/i.test(error.message || "")) {
            showManageTeam(hackathonId);
            setStatus(registrationMessage, error.message);
            return;
        }
        registerButton.disabled = false;
        registerButton.textContent = "Register";
        setStatus(registrationMessage, userFacingError(error, "Registration failed."), true);
    } finally {
        registrationState.submitting = false;
    }
}
