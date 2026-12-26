import { h, iconButton, face, toast, ask, clock, day, duration, talkTime, empty } from "./ui.js";
import { me, person, hidden, onStore, calls as history } from "./store.js";
import { lobbies, joinLobby, leaveLobby, refreshLobby } from "./services.js";
import { startCall } from "./calls.js";
import { cast, portrait } from "./characters.js";

const link = (href, ...content) => h("a", { href, class: "btn quiet" }, ...content);

/* ---------- Home ---------- */
export function homePage() {
    const count = { audio: h("span", {}), video: h("span", {}) };
    const recent = h("section", { class: "recent" });
    const first = (me.user.name || "").split(" ")[0];
    const tile = (kind, iconName, title, text) => h("a", { class: `call-tile ${kind}`, href: `#/${kind}`, "data-ink": "" },
        h("span", { class: "tile-icon", icon: iconName }), h("span", { class: "tile-text" }, h("strong", {}, title), h("span", {}, text)), count[kind]);
    const el = h("div", { class: "page home" },
        h("section", { class: "home-hero" }, h("zen-mark", { live: "" }), h("h1", {}, first ? `Hello ${first}, who do you want to talk to?` : "Who do you want to talk to?")),
        h("div", { class: "tiles" }, tile("audio", "phone", "Voice call", "Meet someone by voice"), tile("video", "video", "Video call", "Meet someone face to face")),
        h("section", {}, h("div", { class: "line" }, h("h2", {}, "Call an AI character"), h("a", { href: "#/ai" }, "See all")),
            h("div", { class: "cast-row" }, cast.map(c => h("a", { href: `#/ai/${c.id}`, class: "cast-chip", "data-ink": "", style: { "--glow": c.colour } }, portrait(c), h("strong", {}, c.name), h("span", { class: "soft" }, c.role))))),
        recent);
    const numbers = () => ["audio", "video"].forEach(kind => {
        const n = lobbies[kind].people.length;
        count[kind].className = "tile-count";
        count[kind].textContent = lobbies[kind].error ? "Offline" : n ? `${n} online` : "Be the first";
    });
    async function people() {
        const seen = new Set(), list = (await history.all()).filter(c => c.kind !== "ai" && !seen.has(c.peer) && seen.add(c.peer)).slice(0, 6);
        recent.replaceChildren(...list.length ? [h("div", { class: "line" }, h("h2", {}, "Talk again"), h("a", { href: "#/history" }, "History")),
            h("div", { class: "again-row" }, list.map(c => h("a", { href: `#/messages/${encodeURIComponent(c.peer)}`, class: "again", "data-ink": "" }, face(person(c.peer)), h("strong", {}, person(c.peer).name))))] : []);
    }
    const off = [lobbies.onChange(numbers), onStore(what => { if (what === "calls") people(); })];
    numbers();
    ["audio", "video"].forEach(refreshLobby);
    people();
    return { el, destroy: () => off.forEach(f => f()) };
}

/* ---------- Voice and video dashboards: the same page with another service ---------- */
export function lobbyPage(kind) {
    const video = kind === "video", lobby = lobbies[kind];
    const grid = h("div", { class: "cards" }), state = h("p", { class: "queue-state", role: "status" }), action = h("button", { type: "button", class: "btn quiet" });
    const search = h("input", { class: "input", type: "search", placeholder: "Find by name or place", "aria-label": "Find people" });
    const el = h("div", { class: "page lobby" },
        h("div", { class: "lobby-head" }, h("div", {}, h("h1", {}, video ? "Video call" : "Voice call"), state), search, action), grid);
    action.addEventListener("click", async () => { action.disabled = true; await (lobby.inQueue ? leaveLobby(kind) : joinLobby(kind)); action.disabled = false; });

    const card = p => h("article", { class: "sheet", tabindex: "0" },
        face(p, "sheet-photo"),
        h("div", { class: "sheet-info" }, h("h2", {}, p.name), h("p", {}, [p.place, p.seconds != null && talkTime(p.seconds)].filter(Boolean).join(", ") || "Ready to talk"),
            h("div", { class: "sheet-actions" },
                h("button", { type: "button", class: "btn", icon: video ? "video" : "phone", onClick: () => startCall(kind, p) }, "Call"),
                iconButton("message-circle", `Message ${p.name}`, () => { location.hash = `#/messages/${encodeURIComponent(p.userId)}`; }),
                iconButton("eye-off", `Hide ${p.name}`, () => { hidden.add(p.userId); toast(`${p.name} is hidden. You can undo this in Settings.`); }))));

    let shown = "";
    function draw(changed) {
        if (changed && changed !== kind) return;
        const word = search.value.trim().toLowerCase();
        const list = lobby.people.filter(p => !hidden.has(p.userId) && (!word || `${p.name} ${p.place}`.toLowerCase().includes(word)));
        state.classList.toggle("on", lobby.inQueue && !lobby.error);
        state.textContent = lobby.error || (lobby.inQueue ? `You are online. ${list.length ? `${list.length} ${list.length === 1 ? "person" : "people"} to call.` : "Waiting for others."}` : "You are paused. Nobody can call you here.");
        action.textContent = lobby.inQueue ? "Pause" : "Go online";
        const key = JSON.stringify([list, lobby.inQueue]);
        if (key === shown) return;
        shown = key;
        grid.replaceChildren(...list.length ? list.map(card) : [empty(video ? "video" : "phone", word ? "Nobody found" : "Nobody else is online yet",
            word ? "Try another name or place." : "New people appear here by themselves. Meanwhile you can call an AI character.", !word && link("#/ai", "Call an AI character"))]);
    }
    search.addEventListener("input", () => draw());
    const off = [lobbies.onChange(draw), onStore(what => { if (what === "hidden") draw(); })];
    draw();
    joinLobby(kind); // opening the page puts you in the queue
    return { el, destroy: () => off.forEach(f => f()) };
}

/* ---------- History ---------- */
export function historyPage() {
    const list = h("div", { class: "history-list" }), search = h("input", { class: "input", type: "search", placeholder: "Find a person", "aria-label": "Find a person" });
    const filters = [["all", "All"], ["audio", "Voice"], ["video", "Video"], ["ai", "AI"], ["missed", "Missed"]];
    let filter = "all";
    const tabs = h("div", { class: "tabs", role: "group", "aria-label": "Filter" }, filters.map(([id, label]) => h("button", { type: "button", "data-ink": "", "aria-pressed": String(id === filter), onClick: event => {
        filter = id;
        [...tabs.children].forEach(b => b.setAttribute("aria-pressed", String(b === event.currentTarget)));
        draw();
    } }, label)));
    const el = h("div", { class: "page history" }, h("div", { class: "line" }, h("h1", {}, "History"),
        h("button", { type: "button", class: "btn quiet", icon: "trash-2", onClick: async () => { if (await ask("Clear the call history?", "Your messages stay.", [{ label: "Clear history", value: "yes", bad: true }])) history.clear(); } }, "Clear")),
        h("div", { class: "history-tools" }, tabs, search), list);
    const words = { answered: "", missed: "Missed", declined: "Declined", cancelled: "Cancelled", failed: "Not connected" };
    async function draw() {
        const word = search.value.trim().toLowerCase();
        const rows = [];
        let lastDay = "";
        for (const c of await history.all()) {
            const ai = c.kind === "ai", character = ai && cast.find(x => x.id === c.peer), who = ai ? { userId: c.peer, name: character?.name || c.peer } : person(c.peer);
            const missed = c.incoming && ["missed", "failed"].includes(c.result);
            if (filter === "missed" ? !missed : filter !== "all" && c.kind !== filter) continue;
            if (word && !who.name.toLowerCase().includes(word)) continue;
            if (day(c.at) !== lastDay) rows.push(h("h2", { class: "day-title" }, lastDay = day(c.at)));
            const type = ai ? "AI call" : c.kind === "video" ? "Video call" : "Voice call";
            rows.push(h("div", { class: "history-row" },
                h("a", { class: "history-main", "data-ink": "", href: ai ? `#/chat/${c.peer}` : `#/messages/${encodeURIComponent(c.peer)}`, "aria-label": `Chat with ${who.name}` },
                    ai && character ? portrait(character) : face(who),
                    h("span", { class: "chat-text" }, h("strong", {}, who.name),
                        h("span", { class: missed ? "bad" : "", icon: missed ? "phone-missed" : c.incoming ? "phone-incoming" : "phone-outgoing" }, [type, words[c.result], c.seconds ? duration(c.seconds) : ""].filter(Boolean).join(", "))),
                    h("time", { class: "soft" }, clock(c.at))),
                ai ? iconButton("phone", `Call ${who.name}`, () => { location.hash = `#/ai/${c.peer}`; })
                    : [iconButton("phone", `Voice call to ${who.name}`, () => startCall("audio", who)), iconButton("video", `Video call to ${who.name}`, () => startCall("video", who))]));
        }
        list.replaceChildren(...rows.length ? rows : [empty("history", "No calls here yet", "People you talk to appear here, so you can write or call again.", link("#/audio", "Start a voice call"))]);
    }
    search.addEventListener("input", draw);
    const off = onStore(what => { if (what === "calls") draw(); });
    draw();
    return { el, destroy: off };
}
