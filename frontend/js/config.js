const isLocal = ["localhost", "127.0.0.1"].includes(
    window.location.hostname
);

// This is the base URL for the API. 
// If the app is running locally, it will use the local server URL; 
// otherwise, it will use the production API endpoint.
export const BASE_URL = isLocal 
    ? "http://localhost:8000"
    : "/api";