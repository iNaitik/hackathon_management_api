import { authorizedFetch, getErrorDetail, logout, requireAuth } from "./auth.js";

function formatDate(value) {
    if (!value) return "Not specified";
    const date = new Date(`${value}T00:00:00`);
    return Number.isNaN(date.getTime())
        ? "Not specified"
        : date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function getEventStatus(hackathon) {
    if (hackathon.leaderboard_published) return { text: "Results published", className: "published" };
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const start = new Date(`${hackathon.start_date}T00:00:00`);
    const end = new Date(`${hackathon.end_date}T00:00:00`);
    if (!Number.isNaN(end.getTime()) && end < today) return { text: "Completed", className: "completed" };
    if (!Number.isNaN(start.getTime()) && start > today) return { text: "Upcoming", className: "upcoming" };
    return { text: "In progress", className: "in-progress" };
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

function setStatus(element, message, isError = false) {
    if (!element) return;
    element.textContent = message;
    element.classList.toggle("error", isError);
}

function createFact(label, value) {
    const wrapper = document.createElement("div");
    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    dd.textContent = value;
    wrapper.append(dt, dd);
    return wrapper;
}

function validateHackathonForm(payload) {
    if (!payload.title.trim()) return "Title is required and cannot contain only whitespace.";
    if (!payload.location.trim()) return "Location is required and cannot contain only whitespace.";
    if (!Number.isInteger(payload.team_size) || payload.team_size <= 0) {
        return "Team size must be a positive integer.";
    }
    if (!payload.registration_deadline || !payload.start_date || !payload.end_date) {
        return "Registration deadline and both event dates are required.";
    }
    if (payload.registration_deadline >= payload.start_date) {
        return "Registration deadline must be strictly before the start date.";
    }
    if (payload.end_date < payload.start_date) {
        return "End date must be on or after the start date.";
    }
    return null;
}

export async function initializeOrganizerDashboard() {
    if (!requireAuth("organizer")) return;

    const grid = document.getElementById("hackathonGrid");
    const status = document.getElementById("dashboardStatus");
    const modal = document.getElementById("hackathonModal");
    const form = document.getElementById("hackathonForm");
    const formStatus = document.getElementById("hackathonFormStatus");
    const saveButton = document.getElementById("saveHackathonButton");
    let submitting = false;

    document.getElementById("dashboardLogout")?.addEventListener("click", logout);

    function closeModal() {
        if (submitting) return;
        modal.hidden = true;
        form.reset();
        formStatus.textContent = "";
        formStatus.className = "form-status";
    }

    function openModal(hackathon = null, teams = []) {
        form.reset();
        formStatus.textContent = "";
        formStatus.className = "form-status";
        document.getElementById("hackathonId").value = hackathon?.id || "";
        document.getElementById("hackathonModalTitle").textContent = hackathon ? "Edit Hackathon" : "Create Hackathon";
        saveButton.textContent = hackathon ? "Save Changes" : "Create Hackathon";
        document.getElementById("title").value = hackathon?.title || "";
        document.getElementById("description").value = hackathon?.description || "";
        document.getElementById("location").value = hackathon?.location || "";
        document.getElementById("teamSize").value = hackathon?.team_size ?? "";
        document.getElementById("registrationDeadline").value = hackathon?.registration_deadline || "";
        document.getElementById("startDate").value = hackathon?.start_date || "";
        document.getElementById("endDate").value = hackathon?.end_date || "";
        const teamSizeInput = document.getElementById("teamSize");
        const dateInputs = [
            document.getElementById("registrationDeadline"),
            document.getElementById("startDate"),
            document.getElementById("endDate")
        ];
        const hasTeams = Boolean(hackathon && teams.length);
        const endDate = hackathon ? new Date(`${hackathon.end_date}T00:00:00`) : null;
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const datesLocked = Boolean(hackathon && endDate && !Number.isNaN(endDate.getTime())
            && today > endDate);
        teamSizeInput.disabled = hasTeams;
        teamSizeInput.title = hasTeams ? "Required team size cannot change after teams are created." : "";
        dateInputs.forEach(input => {
            input.disabled = datesLocked;
            input.title = datesLocked ? "Hackathon dates cannot change after the event has ended." : "";
        });
        if (hasTeams || datesLocked) {
            formStatus.textContent = [
                hasTeams ? "Required team size is locked because teams already exist." : "",
                datesLocked ? "Dates are locked because the hackathon has ended." : ""
            ].filter(Boolean).join(" ");
        }
        modal.hidden = false;
        document.getElementById("title").focus();
    }

    async function openExistingHackathon(hackathon) {
        if (hackathon.leaderboard_published) {
            setStatus(status, "Editing is disabled after leaderboard publication.", true);
            return;
        }
        try {
            const response = await authorizedFetch(`/hackathons/${encodeURIComponent(hackathon.id)}/teams`);
            const teams = await readResponse(response, "Could not verify existing teams.");
            if (!Array.isArray(teams)) {
                throw new Error("Could not verify existing teams. Editing remains unavailable.");
            }
            openModal(hackathon, teams);
        } catch (error) {
            setStatus(status, error.message || "Could not verify existing teams. Editing remains unavailable.", true);
        }
    }

    document.getElementById("createHackathonButton")?.addEventListener("click", () => openModal());
    document.getElementById("closeHackathonModal")?.addEventListener("click", closeModal);
    document.getElementById("cancelHackathonModal")?.addEventListener("click", closeModal);
    modal?.addEventListener("click", event => {
        if (event.target === modal) closeModal();
    });

    async function loadHackathons() {
        setStatus(status, "Loading your hackathons...");
        try {
            const response = await authorizedFetch("/organizer/hackathons");
            const hackathons = await readResponse(response, "Could not load your hackathons.");
            if (!Array.isArray(hackathons) || hackathons.some(item =>
                !item || typeof item !== "object" || !Number.isInteger(item.id))) {
                throw new Error("The server returned an invalid hackathon list.");
            }

            grid.replaceChildren();
            setStatus(status, "");
            if (!hackathons.length) {
                const empty = document.createElement("div");
                empty.className = "empty-state";
                const heading = document.createElement("h2");
                heading.textContent = "No hackathons yet";
                const text = document.createElement("p");
                text.textContent = "Create your first hackathon to get started.";
                empty.append(heading, text);
                grid.append(empty);
                return;
            }

            for (const hackathon of hackathons) {
                const card = document.createElement("article");
                card.className = "organizer-card";

                const heading = document.createElement("div");
                heading.className = "card-heading";
                const title = document.createElement("h2");
                title.textContent = hackathon.title;
                const eventStatus = getEventStatus(hackathon);
                const badge = document.createElement("span");
                badge.className = `status-badge ${eventStatus.className}`;
                badge.textContent = eventStatus.text;
                heading.append(title, badge);

                const description = document.createElement("p");
                description.className = "organizer-description";
                description.textContent = hackathon.description || "No description provided.";

                const facts = document.createElement("dl");
                facts.className = "organizer-facts";
                facts.append(
                    createFact("Location", hackathon.location || "Not specified"),
                    createFact("Required team size", String(hackathon.team_size)),
                    createFact("Registration deadline", formatDate(hackathon.registration_deadline)),
                    createFact("Start date", formatDate(hackathon.start_date)),
                    createFact("End date", formatDate(hackathon.end_date))
                );

                const publication = document.createElement("div");
                const publishedBadge = document.createElement("span");
                publishedBadge.className = `status-badge ${hackathon.leaderboard_published ? "published" : "draft"}`;
                publishedBadge.textContent = hackathon.leaderboard_published ? "Published" : "Draft";
                publication.append(publishedBadge);

                const actions = document.createElement("div");
                actions.className = "organizer-card-actions";
                const manage = document.createElement("a");
                manage.className = "primary-button";
                manage.href = `./organizer-hackathon.html?id=${encodeURIComponent(hackathon.id)}`;
                manage.textContent = "Manage";
                actions.append(manage);

                if (hackathon.leaderboard_published) {
                    const results = document.createElement("a");
                    results.className = "secondary-button";
                    results.href = `./leaderboard.html?id=${encodeURIComponent(hackathon.id)}`;
                    results.textContent = "View results";
                    actions.append(results);
                }

                const edit = document.createElement("button");
                edit.type = "button";
                edit.className = "secondary-button";
                edit.textContent = "Edit";
                edit.disabled = hackathon.leaderboard_published;
                if (hackathon.leaderboard_published) edit.title = "Editing is disabled after leaderboard publication.";
                edit.addEventListener("click", async () => {
                    try {
                        const response = await authorizedFetch(`/hackathons/${encodeURIComponent(hackathon.id)}`);
                        const current = await readResponse(response, "Could not load hackathon details.");
                        await openExistingHackathon(current);
                    } catch (error) {
                        setStatus(status, error.message || "Could not load hackathon details.", true);
                    }
                });

                const remove = document.createElement("button");
                remove.type = "button";
                remove.className = "danger-button";
                remove.textContent = "Delete";
                remove.addEventListener("click", () => deleteHackathon(hackathon));
                actions.append(edit, remove);
                card.append(heading, publication, description, facts, actions);
                grid.append(card);
            }
        } catch (error) {
            grid.replaceChildren();
            setStatus(status, error?.message || "Could not load your hackathons.", true);
        }
    }

    async function deleteHackathon(hackathon) {
        const confirmed = window.confirm(
            `Delete "${hackathon.title}"?\n\nAssociated registrations, teams, submissions, and evaluation scores may also be deleted. This action cannot be undone.`
        );
        if (!confirmed) return;
        try {
            setStatus(status, "Deleting hackathon...");
            const response = await authorizedFetch(`/hackathons/${encodeURIComponent(hackathon.id)}`, { method: "DELETE" });
            await readResponse(response, "Could not delete the hackathon.");
            await loadHackathons();
        } catch (error) {
            setStatus(status, error?.message || "Could not delete the hackathon.", true);
        }
    }

    form.addEventListener("submit", async event => {
        event.preventDefault();
        if (submitting) return;

        const payload = {
            title: document.getElementById("title").value.trim(),
            description: document.getElementById("description").value.trim(),
            location: document.getElementById("location").value.trim(),
            team_size: Number(document.getElementById("teamSize").value),
            registration_deadline: document.getElementById("registrationDeadline").value,
            start_date: document.getElementById("startDate").value,
            end_date: document.getElementById("endDate").value
        };
        const validationError = validateHackathonForm(payload);
        if (validationError) {
            formStatus.textContent = validationError;
            formStatus.className = "form-status error";
            return;
        }

        const id = document.getElementById("hackathonId").value;
        submitting = true;
        saveButton.disabled = true;
        saveButton.textContent = id ? "Saving..." : "Creating...";
        formStatus.textContent = "";
        try {
            const response = await authorizedFetch(id ? `/hackathons/${encodeURIComponent(id)}` : "/hackathons", {
                method: id ? "PUT" : "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });
            await readResponse(response, id ? "Could not update the hackathon." : "Could not create the hackathon.");
            closeModal();
            await loadHackathons();
        } catch (error) {
            formStatus.textContent = error?.message || "Could not save the hackathon.";
            formStatus.className = "form-status error";
        } finally {
            submitting = false;
            saveButton.disabled = false;
            saveButton.textContent = id ? "Save Changes" : "Create Hackathon";
        }
    });

    await loadHackathons();
    const editId = new URLSearchParams(window.location.search).get("edit");
    if (editId) {
        try {
            const response = await authorizedFetch(`/hackathons/${encodeURIComponent(editId)}`);
            const current = await readResponse(response, "Could not load hackathon details.");
            await openExistingHackathon(current);
        } catch (error) {
            setStatus(status, error?.message || "Could not load hackathon details.", true);
        }
    }
}

if (document.getElementById("hackathonGrid")) {
    initializeOrganizerDashboard();
}
