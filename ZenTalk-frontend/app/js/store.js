/*
 * What this browser remembers for the logged-in user: people, calls and messages.
 * Messages move to the chat service later; see CHAT-SERVICE.md.
 */
export const me = {
    get id() { return window.ZENTALK.getUser().userId || ""; },
    get user() { return window.ZENTALK.getUser(); }
};

const listeners = new Set();
export const onStore = listener => { listeners.add(listener); return () => listeners.delete(listener); };
const changed = what => listeners.forEach(listener => listener(what));

/* ---------- People ---------- */
const peopleKey = () => `zentalk_people:${me.id}`;
let people = null;
function allPeople() {
    if (!people) {
        try { people = JSON.parse(localStorage.getItem(peopleKey()) || "{}"); } catch { people = {}; }
    }
    return people;
}
export const person = id => allPeople()[id] || { userId: id, name: id };
export function rememberPerson(p) {
    if (!p?.userId) return person("");
    const old = allPeople()[p.userId] || {};
    people[p.userId] = {
        userId: p.userId, name: p.name || old.name || p.userId,
        photo: p.photo ?? old.photo ?? "", place: p.place || old.place || ""
    };
    try { localStorage.setItem(peopleKey(), JSON.stringify(people)); } catch { /* list stays for this visit */ }
    return people[p.userId];
}

const hiddenKey = "audio_blocked_user_ids";
export const hidden = {
    list() { try { return JSON.parse(localStorage.getItem(hiddenKey) || "[]").map(String); } catch { return []; } },
    has: id => hidden.list().includes(String(id)),
    add(id) { localStorage.setItem(hiddenKey, JSON.stringify([...new Set([...hidden.list(), String(id)])])); changed("hidden"); },
    remove(id) { localStorage.setItem(hiddenKey, JSON.stringify(hidden.list().filter(x => x !== String(id)))); changed("hidden"); }
};

/* ---------- Database ---------- */
let opening = null;
function open() {
    opening ??= new Promise((resolve, reject) => {
        const request = indexedDB.open(`zentalk:${me.id}`, 1);
        request.onupgradeneeded = () => {
            const messages = request.result.createObjectStore("messages", { keyPath: "id" });
            messages.createIndex("peer", ["peer", "at"]);
            request.result.createObjectStore("calls", { keyPath: "id" }).createIndex("at", "at");
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
    return opening;
}
async function run(store, mode, action) {
    const db = await open();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(store, mode);
        const request = action(tx.objectStore(store));
        tx.oncomplete = () => resolve(request?.result);
        tx.onerror = tx.onabort = () => reject(tx.error || new Error("This browser could not save the data. Its storage may be full."));
    });
}

export const calls = {
    all: async () => (await run("calls", "readonly", s => s.getAll())).sort((a, b) => b.at - a.at),
    async add(call) { await run("calls", "readwrite", s => s.put({ id: crypto.randomUUID?.() || String(Math.random()), ...call })); changed("calls"); },
    async clear() { await run("calls", "readwrite", s => s.clear()); changed("calls"); }
};

export const messages = {
    get: id => run("messages", "readonly", s => s.get(id)),
    with: peer => run("messages", "readonly", s => s.index("peer").getAll(IDBKeyRange.bound([peer, 0], [peer, Infinity]))),
    all: () => run("messages", "readonly", s => s.getAll()),
    async put(message) { await run("messages", "readwrite", s => s.put(message)); changed("messages"); return message; },
    async remove(id) { await run("messages", "readwrite", s => s.delete(id)); changed("messages"); },
    async removeChat(peer) {
        const list = await messages.with(peer);
        await run("messages", "readwrite", s => { list.forEach(m => s.delete(m.id)); });
        changed("messages");
    }
};
