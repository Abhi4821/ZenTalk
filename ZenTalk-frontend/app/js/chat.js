import { me, messages, person, rememberPerson, hidden } from "./store.js";
import { toast } from "./ui.js";

/*
 * Sending and receiving messages with the chat service (port 8085).
 *
 * Everything is saved in the browser first and then goes to the service. Without a connection it waits and
 * goes out later. When the service is not running, a running call still carries messages directly, as before.
 */
const { request, audioUrl, audioSocketUrl, getToken } = window.ZENTALK;
const base = `${audioUrl.replace(/:8082$/, ":8085")}/api/v1/chat`;
const socket = window.ZenSocket(audioSocketUrl.replace(":8082/", ":8085/").replace("/ws/audio", "/ws/chat"));

const MAX_FILE = 25 * 1024 * 1024;
const CHUNK = 16 * 1024;
const channels = new Map(); // peer -> direct channel of a call
const typing = new Map(); // peer -> timer
const listeners = new Set();
export const onChat = listener => { listeners.add(listener); return () => listeners.delete(listener); };
const tell = (what, peer, data) => listeners.forEach(listener => listener(what, peer, data));

export const isLive = peer => channels.get(peer)?.channel.readyState === "open";
export const newId = () => crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, "0")).join("");

export const kindOf = file => file.type.startsWith("image/") ? "image" : file.type.startsWith("video/") ? "video" : file.type.startsWith("audio/") ? "audio" : "file";

/* ---------- What the user does. "stored" means: the service has this message. ---------- */
export async function send(peer, draft) {
    if (draft.file && draft.file.size > MAX_FILE) throw new Error("Files can be up to 25 MB.");
    if (draft.file && !draft.file.size) throw new Error("This file is empty.");
    const message = {
        id: newId(), peer, from: me.id, at: Date.now(), kind: draft.file ? (draft.voice ? "voice" : kindOf(draft.file)) : draft.place ? "place" : "text",
        text: draft.text || "", replyTo: draft.replyTo || null, place: draft.place || null,
        file: draft.file || null, name: draft.file?.name || "", size: draft.file?.size || 0, type: draft.file?.type || "", status: "waiting"
    };
    await messages.put(message);
    direct(peer, { t: "message", message });
    flush();
    return message;
}
export async function edit(message, text) {
    const now = await messages.get(message.id) || message;
    await messages.put({ ...now, text, edited: true });
    direct(message.peer, { t: "edit", id: message.id, text });
    if (now.stored) later("PUT", `/messages/${message.id}`, { text });
}
export async function removeForMe(message) {
    const now = await messages.get(message.id) || message;
    await messages.remove(message.id);
    if (now.stored || message.from !== me.id) later("DELETE", `/messages/${message.id}`);
}
export async function removeForAll(message) {
    const now = await messages.get(message.id) || message;
    await messages.put({ ...now, text: "", file: null, place: null, replyTo: null, reactions: {}, deleted: true });
    direct(message.peer, { t: "delete", id: message.id });
    if (now.stored) later("DELETE", `/messages/${message.id}?everyone=true`);
}
export async function react(message, emoji) {
    const now = await messages.get(message.id) || message, reactions = { ...now.reactions };
    if (reactions[me.id] === emoji) delete reactions[me.id]; else reactions[me.id] = emoji;
    await messages.put({ ...now, reactions });
    direct(message.peer, { t: "react", id: message.id, emoji: reactions[me.id] || "" });
    later("PUT", `/messages/${message.id}/reaction`, { emoji: reactions[me.id] || "" });
}
export async function markRead(peer) {
    const ids = [];
    for (const m of await messages.with(peer)) {
        if (m.from === me.id || m.read) continue;
        await messages.put({ ...m, read: true });
        direct(peer, { t: "status", id: m.id, status: "read" });
        ids.push(m.id);
    }
    for (let i = 0; i < ids.length; i += 500) later("POST", "/status", { status: "read", ids: ids.slice(i, i + 500) });
}
/* "Delete this chat" on the messages page also counts for the user's other browsers. */
const removeChatHere = messages.removeChat;
messages.removeChat = async peer => {
    await removeChatHere(peer);
    later("DELETE", `/with/${encodeURIComponent(peer)}`);
};
export const sayTyping = peer => { if (!socket.publish("/app/typing", { to: peer })) direct(peer, { t: "typing" }); };
export const isTyping = peer => typing.has(peer);
function showTyping(peer) {
    clearTimeout(typing.get(peer));
    typing.set(peer, setTimeout(() => stopTyping(peer), 2500));
    tell("typing", peer);
}
function stopTyping(peer) {
    if (!typing.has(peer)) return;
    clearTimeout(typing.get(peer));
    typing.delete(peer);
    tell("typing", peer);
}

/* ---------- To the service, one after the other ---------- */
const readKey = (name, empty) => { try { return JSON.parse(localStorage.getItem(`zentalk_chat_${name}:${me.id}`)) ?? empty; } catch { return empty; } };
const writeKey = (name, value) => localStorage.setItem(`zentalk_chat_${name}:${me.id}`, JSON.stringify(value));
let online = false, flushing = null, again = false, retryAt = 0;

function later(method, path, body) {
    writeKey("todo", [...readKey("todo", []), { method, path, body }].slice(-2000));
    flush();
}
const call = async (method, path, body) => (await request(base + path, {
    method, ...(body instanceof FormData ? { body } : body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {})
}))?.data;
/** The service said no for good; anything else (no network, too fast, restart) is tried again. */
const refused = error => error.status >= 400 && error.status < 500 && ![401, 408, 409, 429].includes(error.status) || error.status === 507;

function flush() {
    if (!online) return Promise.resolve(false);
    if (flushing) { again = true; return flushing; }
    // One browser tab at a time, or two tabs would take turns at the same list.
    flushing = (navigator.locks ? navigator.locks.request(`zentalk-chat:${me.id}`, work) : work()).then(() => true, error => { retryAt = Date.now() + 8000; console.warn("Chat waits:", error.message); return false; })
        .finally(() => { flushing = null; if (again) { again = false; flush(); } });
    return flushing;
}
async function work() {
    const waiting = (await messages.all()).filter(m => m.from === me.id && !m.stored && !m.refused && !m.deleted).sort((a, b) => a.at - b.at);
    for (const m of waiting) await upload(m.id);
    for (let todo = readKey("todo", []); todo.length; todo = readKey("todo", [])) {
        const { method, path, body } = todo[0];
        try { await call(method, path, body); } catch (error) { if (!refused(error)) throw error; }
        writeKey("todo", readKey("todo", []).slice(1));
    }
}
async function upload(id) {
    let m = await messages.get(id);
    if (!m || m.stored || m.deleted) return;
    try {
        if (m.file && !m.fileId) {
            const form = new FormData();
            form.append("file", m.file, m.name || "voice");
            const { id: fileId } = await call("POST", "/files", form);
            m = await messages.get(id);
            if (!m || m.deleted) return;
            await messages.put(m = { ...m, fileId });
        }
        const view = await call("POST", "/messages", { id, to: m.peer, at: m.at, kind: m.kind, text: m.text, replyTo: m.replyTo, place: m.place, fileId: m.fileId, edited: Boolean(m.edited) });
        const now = await messages.get(id);
        if (!now) return later("DELETE", `/messages/${id}`); // removed while it was on its way
        await messages.put({ ...now, stored: true, status: better(now.status, view.status) });
        if (now.deleted) later("DELETE", `/messages/${id}?everyone=true`);
        else if (now.text !== m.text) later("PUT", `/messages/${id}`, { text: now.text });
    } catch (error) {
        if (!refused(error)) throw error;
        const now = await messages.get(id);
        if (now) await messages.put({ ...now, refused: true });
        toast(`Message not sent: ${error.message}`);
    }
}
const STEPS = ["waiting", "sent", "delivered", "read"];
const better = (a, b) => STEPS[Math.max(STEPS.indexOf(a), STEPS.indexOf(b))] || "sent";

/* ---------- From the service ---------- */
let inbox = Promise.resolve();
const inOrder = task => inbox = inbox.then(task).catch(error => { retryAt = Date.now() + 8000; needSync = true; console.warn("Chat:", error.message); });
let needSync = true;

async function sync() {
    needSync = false;
    if (!await flush()) throw new Error("not connected"); // own changes first, so nothing old comes back
    let { since, after } = readKey("place", { since: 0, after: "" });
    since = Math.max(0, since - 10000); // a little overlap, changes can be saved at the same moment
    after = "";
    for (let more = true, latest; more;) {
        const page = await call("GET", `/changes?${new URLSearchParams({ since, after })}`);
        for (const view of page.messages) latest = await apply(view) || latest;
        ({ since, after, more } = page);
        if (page.messages.length) writeKey("place", { since, after });
        if (!more && latest) announce(latest);
    }
}
const announce = m => tell("message", m.peer, { ...m, name: person(m.peer).name });

/** Merges one message of the service. Returns it when it is new for this user. */
async function apply(view) {
    const mine = view.from === me.id, peer = mine ? view.to : view.from;
    const old = await messages.get(view.id);
    if (view.hidden) { if (old) await messages.remove(view.id); return; }
    if (!old && (view.deleted || !mine && hidden.has(peer))) return;
    if (["name", "photo", "place"].some(k => (view.person[k] || "") !== (person(peer)[k] || ""))) rememberPerson(view.person);
    const next = {
        ...old, id: view.id, peer, from: view.from, at: old?.at ?? view.at, kind: view.kind, text: view.text, replyTo: view.replyTo || null, place: view.place || null,
        file: view.deleted ? null : old?.file || null, name: view.name, size: view.size, type: view.type,
        edited: view.edited, deleted: view.deleted, reactions: view.reactions, stored: true
    };
    if (mine) next.status = old ? better(old.status, view.status) : view.status; else next.read = Boolean(old?.read || view.status === "read");
    if (view.fileId && !next.file) {
        const file = await download(view);
        if (file) next.file = file; else Object.assign(next, { kind: "text", text: view.text || "This file is no longer available." });
    }
    if (old && Object.keys(next).every(k => k === "file" ? Boolean(old.file) === Boolean(next.file) : JSON.stringify(old[k]) === JSON.stringify(next[k]))) return;
    await messages.put(next);
    if (!mine && !old) {
        stopTyping(peer);
        if (view.status === "sent") later("POST", "/status", { status: "delivered", ids: [view.id] });
        if (!next.read) return next;
    }
}
async function download(view) {
    const response = await fetch(`${base}/files/${view.fileId}`, { headers: { Authorization: `Bearer ${getToken()}` } });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`File could not be loaded (${response.status})`);
    return new Blob([await response.arrayBuffer()], { type: view.type });
}

socket.subscribe("/user/queue/chat", packet => {
    if (packet?.t === "typing") { if (!hidden.has(packet.from)) showTyping(packet.from); return; }
    if (packet?.message) inOrder(async () => { const fresh = await apply(packet.message); if (fresh) announce(fresh); });
});
socket.onReconnect(() => { needSync = true; });

/* Watches the connection. After a break the browser asks for everything it missed. */
let started = false;
setInterval(() => {
    if (!me.id || !getToken()) return;
    if (!started) { started = true; socket.connect().catch(() => console.warn("The chat service is not running. Messages wait.")); }
    const up = socket.isConnected();
    if (up && !online) needSync = true;
    online = up;
    if (!online || Date.now() < retryAt) return;
    if (needSync) { needSync = false; inOrder(sync); } else if (retryAt) { retryAt = 0; flush(); }
}, 500);

/* ---------- Directly to the other browser during a call, only while the service cannot be reached ---------- */
function direct(peer, packet) {
    const link = channels.get(peer);
    if (online || !link || link.channel.readyState !== "open") return;
    link.queue = link.queue.then(() => transmit(link.channel, packet)).catch(error => console.warn("Message not sent:", error));
}
async function transmit(channel, packet) {
    if (packet.t !== "message") return channel.send(JSON.stringify(packet));
    const { file, peer, status, read, stored, fileId, refused, ...plain } = packet.message;
    channel.send(JSON.stringify({ t: "message", message: plain }));
    if (file) {
        const bytes = await file.arrayBuffer();
        for (let i = 0; i < bytes.byteLength; i += CHUNK) {
            while (channel.bufferedAmount > 1024 * 1024) await new Promise(r => setTimeout(r, 40));
            if (channel.readyState !== "open") throw new Error("The call ended");
            channel.send(bytes.slice(i, i + CHUNK));
        }
    }
    const saved = await messages.get(packet.message.id);
    if (saved?.status === "waiting") await messages.put({ ...saved, status: "sent" });
}

/** Called for every new direct channel of a call. */
export function attach(peer, channel) {
    const link = { channel, queue: Promise.resolve(), incoming: null, inbox: Promise.resolve() };
    channels.set(peer, link);
    channel.onopen = async () => {
        tell("live", peer);
        for (const m of await messages.with(peer)) {
            if (m.from === me.id && m.status === "waiting" && !m.deleted) direct(peer, { t: "message", message: m });
        }
    };
    channel.onclose = () => { if (channels.get(peer) === link) channels.delete(peer); tell("live", peer); };
    channel.onmessage = event => {
        link.inbox = link.inbox.then(() => receive(peer, link, event.data)).catch(error => console.warn("Message ignored:", error));
    };
}

/* Everything here comes from the other browser, so nothing is trusted. */
const text = (value, max) => String(value ?? "").slice(0, max);

async function receive(peer, link, data) {
    if (typeof data !== "string") {
        const file = link.incoming;
        if (!file) return;
        file.parts.push(data);
        file.got += data.byteLength;
        if (file.got > file.message.size) { link.incoming = null; return; }
        if (file.got === file.message.size) { link.incoming = null; await arrive(peer, { ...file.message, file: new Blob(file.parts, { type: file.message.type }) }); }
        return;
    }
    const packet = JSON.parse(data);
    if (packet.t === "typing") return showTyping(peer);
    if (packet.t === "message") {
        const m = packet.message || {};
        const kind = ["text", "image", "video", "audio", "voice", "file", "place"].includes(m.kind) ? m.kind : "text";
        const message = {
            id: text(m.id, 64), peer, from: peer, at: Date.now(), kind, text: text(m.text, 8000), replyTo: m.replyTo ? text(m.replyTo, 64) : null,
            place: m.place ? { lat: Number(m.place.lat), lng: Number(m.place.lng) } : null,
            name: text(m.name, 200).replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_"), size: Number(m.size) || 0, type: text(m.type, 100), edited: Boolean(m.edited), read: false
        };
        if (!message.id || message.size > MAX_FILE || await messages.get(message.id)) return;
        if (!["text", "place"].includes(kind) && message.size > 0) link.incoming = { message, parts: [], got: 0 };
        else await arrive(peer, message);
        return;
    }
    const old = await messages.get(text(packet.id, 64));
    if (!old || old.peer !== peer) return;
    if (packet.t === "status" && old.from === me.id && ["delivered", "read"].includes(packet.status) && old.status !== "read") {
        await messages.put({ ...old, status: packet.status });
    } else if (packet.t === "edit" && old.from === peer && !old.deleted) {
        await messages.put({ ...old, text: text(packet.text, 8000), edited: true });
    } else if (packet.t === "delete" && old.from === peer) {
        await messages.put({ ...old, text: "", file: null, place: null, replyTo: null, reactions: {}, deleted: true });
    } else if (packet.t === "react") {
        const reactions = { ...old.reactions };
        if (packet.emoji) reactions[peer] = text(packet.emoji, 8); else delete reactions[peer];
        await messages.put({ ...old, reactions });
    }
}
async function arrive(peer, message) {
    stopTyping(peer);
    await messages.put(message);
    direct(peer, { t: "status", id: message.id, status: "delivered" });
    announce(message);
}
