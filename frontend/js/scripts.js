import { registerUser, loginUser, getRole, isAuthenticated, logout, requireAuth } from "./auth.js";
import { getHackathons, getHackathonDetails } from "./hackathon.js";
import { initializeTeamPage } from "./team.js";
import { initializeSubmissionPage } from "./submission.js";
import { initializeParticipantDashboard } from "./participant-dashboard.js";

const currentPage = window.location.pathname.split("/").pop() || "index.html";

if (currentPage === "participant-dashboard.html") {
    requireAuth("participant");
}

const authContainer = document.querySelector(".nav-buttons");
if (authContainer) {
    if (isAuthenticated()) {
        authContainer.replaceChildren();
        const dashboard = document.createElement("a");
        dashboard.className = "secondary-button";
        dashboard.textContent = getRole() === "organizer" ? "Dashboard" : "My Hackathons";
        dashboard.href = getRole() === "organizer"
            ? "./organizer-dashboard.html"
            : "./participant-dashboard.html";

        const logoutButton = document.createElement("button");
        logoutButton.type = "button";
        logoutButton.className = "login-button logout-button";
        logoutButton.textContent = "Logout";
        logoutButton.addEventListener("click", logout);
        authContainer.append(dashboard, logoutButton);
    }
}

document.querySelectorAll("[data-dashboard-link]").forEach(link => {
    if (!isAuthenticated()) {
        link.href = "./login.html";
        link.textContent = "My Hackathons";
        return;
    }

    if (getRole() === "organizer") {
        link.href = "./organizer-dashboard.html";
        link.textContent = "Organizer Dashboard";
    } else {
        link.href = "./participant-dashboard.html";
        link.textContent = "My Hackathons";
    }
});

const registerForm = document.getElementById("registerForm");
if (registerForm) {
    registerForm.addEventListener("submit", async function(event) {
        event.preventDefault();
        await registerUser();
    });
}

const loginForm = document.getElementById("loginForm");
if (loginForm) {
    loginForm.addEventListener("submit", async function(event) {
        event.preventDefault();
        await loginUser();
    });
}


// Hackathon listing page
if (document.getElementById("hackathonList")) {
    getHackathons();
}

// Hackathon details page
if (document.getElementById("hackathonTitle")) {
    getHackathonDetails();
}

if (document.getElementById("teamContent")) {
    initializeTeamPage();
}

if (document.getElementById("submissionContent")) {
    initializeSubmissionPage();
}

if (document.getElementById("registeredHackathons")) {
    initializeParticipantDashboard();
}
