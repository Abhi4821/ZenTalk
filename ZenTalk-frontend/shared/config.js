"use strict";

/*
 * One place for all service addresses.
 *
 * Laptop: pages opened from a local web server (port 5501, 5500, ...) talk to the services on
 *         ports 8081 to 8084 and 8001 of the same computer.
 * Docker / cloud: nginx serves the pages and the services under one address, so nothing changes here.
 * Pages on another host than the backend (for example Vercel): put the backend address in API_ORIGIN.
 */
window.ZENTALK = (() => {
    const API_ORIGIN = ""; // example: "https://api.example.com"

    const DEV_PORTS = ["5500", "5501", "3000", "5173"];
    const onDevServer = DEV_PORTS.includes(location.port) || location.protocol === "file:";
    const host = location.hostname || "localhost";

    const service = port => API_ORIGIN || (onDevServer ? `http://${host}:${port}` : location.origin);
    const socket = url => url.replace(/^http/, "ws");

    const authUrl = service(8081);
    const audioUrl = service(8082);
    const videoUrl = service(8083);
    const aiUrl = service(8084);
    const voiceUrl = service(8001);

    // Folder that contains auth-frontend, app and shared
    const root = new URL("../", document.currentScript.src).href;
    const page = path => new URL(path, root).href;

    const TOKEN_KEY = "zentalk_token";
    const USER_KEY = "zentalk_user";
    const getToken = () => localStorage.getItem(TOKEN_KEY) || "";

    function getUser() {
        try {
            return JSON.parse(localStorage.getItem(USER_KEY) || "{}") || {};
        } catch {
            return {};
        }
    }

    function logoutLocally() {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
        window.top.location.replace(page("auth-frontend/login.html"));
    }

    function requireLogin() {
        if (getToken()) return true;
        logoutLocally();
        return false;
    }

    /** fetch with the login token. Throws an Error with a readable message and the HTTP status. */
    async function request(url, options = {}) {
        let response;
        try {
            response = await fetch(url, {
                ...options,
                headers: { ...options.headers, Authorization: `Bearer ${getToken()}` }
            });
        } catch {
            throw new Error("The server cannot be reached. Please check that it is running.");
        }
        const type = response.headers.get("content-type") || "";
        const body = type.includes("json")
            ? await response.json().catch(() => ({}))
            : await response.text();
        if (response.ok) return body;
        if (response.status === 401) logoutLocally();
        const error = new Error(body?.message || body?.detail || `Request failed (${response.status})`);
        error.status = response.status;
        throw error;
    }

    /** Full address of a profile photo. */
    function photo(url) {
        const path = String(url ?? "").trim();
        return /^https?:\/\//i.test(path) ? path : authUrl + path;
    }

    return Object.freeze({
        authUrl, audioUrl, videoUrl, aiUrl, voiceUrl,
        audioSocketUrl: `${socket(audioUrl)}/ws/audio`,
        videoSocketUrl: `${socket(videoUrl)}/ws/video`,
        page, photo, getToken, getUser, requireLogin, logoutLocally, request
    });
})();
