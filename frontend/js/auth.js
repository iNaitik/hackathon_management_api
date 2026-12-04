import { BASE_URL } from "./config.js";

const TOKEN_KEY = "access_token";
const ROLE_KEY = "user_role";

export function getToken() {
    return localStorage.getItem(TOKEN_KEY);
}

export function getRole() {
    return localStorage.getItem(ROLE_KEY);
}

export function isTokenExpired(token = getToken()) {
    if (!token) return true;

    try {
        const payloadPart = token.split(".")[1];
        if (!payloadPart) return true;
        const payload = JSON.parse(atob(payloadPart.replace(/-/g, "+").replace(/_/g, "/")));
        return !payload.exp || payload.exp * 1000 <= Date.now();
    } catch {
        return true;
    }
}

export function isAuthenticated() {
    const token = getToken();
    if (isTokenExpired(token)) {
        clearSession();
        return false;
    }
    return true;
}

export function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(ROLE_KEY);
}

export function logout() {
    clearSession();
    window.location.href = "./login.html";
}

export function requireAuth(requiredRole = null) {
    if (!isAuthenticated()) {
        window.location.replace("./login.html");
        return false;
    }

    if (requiredRole && getRole() !== requiredRole) {
        window.location.replace(getRole() === "organizer"
            ? "./organizer-dashboard.html"
            : "./participant-dashboard.html");
        return false;
    }

    return true;
}

export async function authorizedFetch(path, options = {}) {
    const token = getToken();
    if (!token || isTokenExpired(token)) {
        clearSession();
        window.location.replace("./login.html");
        throw new Error("Session expired");
    }

    const headers = new Headers(options.headers || {});
    headers.set("Authorization", `Bearer ${token}`);

    const response = await fetch(`${BASE_URL}${path}`, { ...options, headers });
    if (response.status === 401) {
        clearSession();
        window.location.replace("./login.html");
    }
    return response;
}

export function getErrorDetail(data, status, fallback = "Request failed.") {
    if (data?.detail) {
        if (Array.isArray(data.detail)) {
            return data.detail.map(item => item.msg || String(item)).join(" ");
        }
        return String(data.detail);
    }
    if (status === 401) return "Your session has expired. Please log in again.";
    if (status === 403) return "You do not have permission to perform this action.";
    if (status === 404) return "The requested resource was not found.";
    if (status === 409) return "This action conflicts with existing data.";
    if (status === 422) return "Please check the submitted values.";
    return fallback;
}

export function setFormStatus(element, message, isError = true) {
    if (!element) return;
    element.textContent = message;
    element.classList.toggle("error", isError);
    element.classList.toggle("success", !isError);
}

export async function registerUser() {
    const form = document.getElementById("registerForm");
    const status = document.getElementById("registrationStatus");
    const button = form?.querySelector('button[type="submit"]');
    const name = document.getElementById("name")?.value.trim();
    const email = document.getElementById("email")?.value.trim();
    const password = document.getElementById("password")?.value;
    const role = document.querySelector('input[name="role"]:checked')?.value;

    if (button) {
        button.disabled = true;
        button.textContent = "Creating account...";
    }

    try {
        const normalizedName = (name || "").trim();
        const passwordLength = Array.from(password || "").length;
        const passwordBytes = new TextEncoder().encode(password || "").length;
        if (Array.from(normalizedName).length < 2 || Array.from(normalizedName).length > 100) {
            setFormStatus(status, "Name must contain between 2 and 100 characters.");
            return;
        }
        if (!(password || "").trim()) {
            setFormStatus(status, "Password cannot contain only spaces.");
            return;
        }
        if (passwordLength < 8) {
            setFormStatus(status, "Password must contain at least 8 characters.");
            return;
        }
        if (passwordBytes > 72) {
            setFormStatus(status, "Password cannot exceed 72 UTF-8 bytes.");
            return;
        }

        const response = await fetch(`${BASE_URL}/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name, email, password, role })
        });
        const data = await response.json().catch(() => ({}));

        if (response.status !== 201) {
            setFormStatus(status, getErrorDetail(data, response.status, "Registration failed."));
            return;
        }

        setFormStatus(status, "Registration successful. Redirecting to login...", false);
        window.setTimeout(() => { window.location.href = "./login.html"; }, 700);
    } catch {
        setFormStatus(status, "Could not connect to the server.");
    } finally {
        if (button) {
            button.disabled = false;
            button.textContent = "Register";
        }
    }
}

export async function loginUser() {
    const status = document.getElementById("loginStatus");
    const button = document.getElementById("loginButton");
    const email = document.getElementById("email")?.value.trim();
    const password = document.getElementById("password")?.value;
    const formData = new URLSearchParams({ username: email, password });

    if (button) {
        button.disabled = true;
        button.textContent = "Logging in...";
    }

    try {
        const response = await fetch(`${BASE_URL}/login`, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: formData
        });
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            setFormStatus(status, getErrorDetail(data, response.status, "Login failed."));
            return;
        }

        if (!data.access_token || !data.role) {
            setFormStatus(status, "The login response was invalid.");
            return;
        }

        localStorage.setItem(TOKEN_KEY, data.access_token);
        localStorage.setItem(ROLE_KEY, data.role);
        window.location.href = data.role === "organizer"
            ? "./organizer-dashboard.html"
            : "./participant-dashboard.html";
    } catch {
        setFormStatus(status, "Could not connect to the server.");
    } finally {
        if (button) {
            button.disabled = false;
            button.textContent = "Log in";
        }
    }
}