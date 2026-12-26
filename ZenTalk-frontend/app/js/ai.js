import { h, iconButton, setIcon, toast, clock, duration } from "./ui.js";
import { me, calls as history } from "./store.js";
import { cast, portrait, Actor } from "./characters.js";
import { scene } from "./scenes.js";
import { Listener, speak, stopSpeaking } from "./speech.js";

const base = `${window.ZENTALK.aiUrl}/api`;
const query = (id, extra) => new URLSearchParams({ character: id, ...extra });
/* The AI service knows more characters than the page shows, so the ids are matched here. */
let known = null;
async function characters() {
    known ??= (await window.ZENTALK.request(`${base}/characters`));
    return known;
}
async function askAi(id, text, voice) {
    if (!(await characters()).some(c => c.id === id)) throw new Error("This character needs the updated AI service. Please replace CharacterService.java and restart it.");
    return window.ZENTALK.request(`${base}/chat?${query(id, { voice })}`, { method: "POST", headers: { "Content-Type": "text/plain;charset=UTF-8" }, body: text });
}
const greetings = {
    maya: "Hello! I'm Maya. Tell me, how was your day?", riya: "Hey! Riya here. So, what's new with you?",
    ramu: "Ram Ram! Main Ramu Kaka. Aao baitho, batao kaise ho?", dadi: "Jeete raho! Kaho beta, aaj kaunsi purani baat sunoge?", leo: "Hi, I'm Leo! I love travelling. Where are you from?"
};

/* ---------- All characters ---------- */
export function castPage() {
    return { el: h("div", { class: "page ai-page" }, h("h1", {}, "AI calls"), h("p", { class: "soft lead" }, "Choose someone and start talking. They listen, answer by voice and remember this conversation."),
        h("div", { class: "cast" }, cast.map(c => h("article", { class: "cast-card", style: { "--glow": c.colour } },
            h("a", { class: "cast-art", href: `#/ai/${c.id}`, "aria-label": `Call ${c.name}` }, h("span", { class: "cast-scene" }), portrait(c)),
            h("div", { class: "cast-info" }, h("h2", {}, c.name), h("p", { class: "soft" }, c.role), h("p", {}, c.says),
                h("div", { class: "sheet-actions" }, h("a", { class: "btn", href: `#/ai/${c.id}`, icon: "phone" }, `Call ${c.name}`), h("a", { class: "btn quiet", href: `#/chat/${c.id}`, icon: "message-square-text" }, "Write"))))))) };
}

/* ---------- The call: listen, think, speak, listen ... ---------- */
export function aiCallPage(id) {
    const c = cast.find(x => x.id === id) || cast[0], started = Date.now();
    const stage = h("div", { class: "ai-stage" }), holder = h("div", { class: "ai-figure" }), caption = h("p", { class: "ai-caption", role: "status", "aria-live": "polite" }), time = h("span", {}, "0:00");
    stage.innerHTML = scene(c.scene);
    stage.append(h("div", { class: "ai-vignette" }), holder);
    const state = h("span", { class: "ai-state" }, "Connecting");
    let turn = 0, listener = null, muted = false, over = false, current = "";

    const mic = iconButton("mic", "Mute", () => {
        muted = !muted;
        setIcon(mic, muted ? "mic-off" : "mic");
        mic.classList.toggle("off", muted);
        mic.title = muted ? "Unmute" : "Mute";
        mic.setAttribute("aria-label", mic.title);
        if (muted) { listener?.cancel(); if (current === "listen") show("idle", "Your microphone is off"); } else if (current === "idle") hear();
    }, { class: "round control" });
    const skip = h("button", { type: "button", class: "btn quiet", hidden: true, onClick: () => { if (current === "talk") { stopSpeaking(); hear(); } else if (current === "listen") listener?.finish(); } }, "");
    const input = h("input", { class: "input", placeholder: `Write to ${c.name}`, "aria-label": `Write to ${c.name}`, maxlength: "1000" });
    const write = h("form", { class: "ai-write", hidden: true, onSubmit: event => { event.preventDefault(); const text = input.value.trim(); if (text && current !== "think") { input.value = ""; answer(text); } } }, input, iconButton("send", "Send", null, { type: "submit", class: "round send" }));
    const keys = iconButton("keyboard", "Write instead", () => { write.hidden = !write.hidden; if (!write.hidden) input.focus(); }, { class: "round control" });

    const el = h("div", { class: "ai-call", "data-theme": "midnight", style: { "--glow": c.colour } }, stage,
        h("header", { class: "ai-top" }, iconButton("chevron-left", "Back", leave, { class: "round control" }), h("div", {}, h("strong", {}, c.name), h("span", {}, state, " ", time)), iconButton("maximize-2", "Full screen", () => document.fullscreenElement ? document.exitFullscreen() : el.requestFullscreen?.().catch(() => { }), { class: "round control" })),
        h("div", { class: "ai-bottom" }, caption, skip, write, h("div", { class: "controls" }, mic, keys, iconButton("phone-off", "End call", leave, { class: "round control end" }))));
    const actor = new Actor(holder, c.id);

    function show(mode, text, button) {
        current = mode;
        el.dataset.mode = mode;
        actor.set(mode);
        state.textContent = { idle: "Paused", listen: "Listening", think: "Thinking", talk: "Speaking" }[mode];
        if (text !== undefined) caption.textContent = text;
        skip.hidden = !button;
        skip.textContent = button || "";
    }
    async function say(text) {
        const mine = ++turn;
        show("talk", text, "Interrupt");
        await speak(text, c, { onStart: speed => { if (mine === turn) actor.talk(text, speed); }, onWord: index => actor.sync(index) });
        if (mine === turn && !over) hear();
    }
    async function hear() {
        const mine = ++turn;
        listener?.cancel();
        if (muted) return show("idle", "Your microphone is off");
        show("listen", "I'm listening", "I'm done speaking");
        try {
            listener = new Listener(level => holder.style.setProperty("--level", level.toFixed(2)));
            const text = await listener.start();
            if (mine !== turn || over || text === null) return;
            if (!text) { show("listen", "I did not hear anything. Please say it again."); setTimeout(() => { if (mine === turn && !over) hear(); }, 900); return; }
            answer(text);
        } catch (error) {
            if (mine !== turn || over) return;
            show("idle", error.message);
            write.hidden = false;
        }
    }
    async function answer(text) {
        const mine = ++turn;
        stopSpeaking();
        listener?.cancel();
        show("think", `You: ${text}`);
        try {
            const reply = await askAi(c.id, text, true);
            if (mine === turn && !over) say(reply);
        } catch (error) {
            if (mine === turn && !over) { show("idle", error.message); write.hidden = false; }
        }
    }
    function leave() { location.hash = "#/ai"; }
    const pause = () => { turn++; stopSpeaking(); if (!muted) mic.click(); show("idle", "Paused because you took a call. Turn the microphone on to go on."); };
    addEventListener("zentalk-call", pause);
    const timer = setInterval(() => { time.textContent = duration((Date.now() - started) / 1000); }, 1000);
    setTimeout(() => { if (!over) say(greetings[c.id]); }, 900);
    return {
        el, bare: true,
        destroy() {
            over = true;
            turn++;
            clearInterval(timer);
            removeEventListener("zentalk-call", pause);
            stopSpeaking();
            listener?.cancel();
            actor.stop();
            if (document.fullscreenElement) document.exitFullscreen().catch(() => { });
            history.add({ peer: c.id, kind: "ai", incoming: false, at: started, seconds: Math.round((Date.now() - started) / 1000), result: "answered" }).catch(() => { });
        }
    };
}

/* ---------- Written chat ---------- */
export function aiChatPage(id) {
    const c = cast.find(x => x.id === id) || cast[0], key = `aiChat:${me.id}:${c.id}`;
    const read = () => { try { return JSON.parse(localStorage.getItem(key) || "[]"); } catch { return []; } };
    const log = h("div", { class: "talk", role: "log", tabindex: "0", "aria-label": `Chat with ${c.name}` });
    const input = h("textarea", { class: "input", rows: 1, maxlength: "8000", placeholder: `Write to ${c.name}`, "aria-label": `Write to ${c.name}` }), sendButton = iconButton("send", "Send", null, { type: "submit", class: "round send" });
    let waiting = false, open = true;
    const bubble = (role, text, time) => h("article", { class: `msg ${role === "user" ? "mine" : ""}` }, h("div", { class: "bubble" }, h("p", { class: "words" }, text), h("footer", {}, h("time", {}, clock(time)))));
    function draw() {
        const list = read();
        log.replaceChildren(...list.length ? list.map(m => bubble(m.role, m.text, m.time || Date.now())) : [h("div", { class: "talk-empty" }, portrait(c), h("p", {}, greetings[c.id]))]);
        if (waiting) log.append(h("article", { class: "msg" }, h("div", { class: "bubble typing", "aria-label": `${c.name} is writing` }, h("i"), h("i"), h("i"))));
        log.scrollTop = log.scrollHeight;
    }
    async function send() {
        const text = input.value.trim();
        if (!text || waiting) return;
        const before = read(), put = list => { try { localStorage.setItem(key, JSON.stringify(list.slice(-80))); } catch { /* shown for now */ } };
        put([...before, { role: "user", text, time: Date.now() }]);
        input.value = "";
        input.style.height = "";
        waiting = true;
        draw();
        try {
            const reply = await askAi(c.id, text, false);
            put([...read(), { role: "assistant", text: reply, time: Date.now() }]);
        } catch (error) {
            put(before);
            if (open) input.value = text; // nothing the user wrote gets lost
            toast(error.message);
        }
        waiting = false;
        if (open) { draw(); input.focus(); }
    }
    input.addEventListener("input", () => { input.style.height = "auto"; input.style.height = `${Math.min(140, input.scrollHeight + 3)}px`; });
    input.addEventListener("keydown", event => { if (event.key === "Enter" && !event.shiftKey && !event.isComposing && !matchMedia("(pointer: coarse)").matches) { event.preventDefault(); send(); } });
    const el = h("div", { class: `messages ${id ? "has-chat" : ""}` },
        h("aside", { class: "chats" }, h("h1", {}, "AI chat"), h("div", { class: "chat-list" }, cast.map(x => h("a", { class: "chat-row", "data-ink": "", href: `#/chat/${x.id}`, "aria-current": x.id === c.id ? "page" : null }, portrait(x), h("span", { class: "chat-text" }, h("strong", {}, x.name), h("span", {}, x.role)))))),
        h("section", { class: "conversation" }, h("header", { class: "talk-head" }, iconButton("chevron-left", "Back", () => { location.hash = "#/chat"; }, { class: "round only-narrow" }), portrait(c), h("div", { class: "talk-who" }, h("strong", {}, c.name), h("span", { class: "soft" }, c.role)),
            h("a", { class: "round", href: `#/ai/${c.id}`, title: `Call ${c.name}`, "aria-label": `Call ${c.name}`, "data-ink": "", icon: "phone" }),
            iconButton("trash-2", "New chat", async () => { try { await window.ZENTALK.request(`${base}/chat?${query(c.id)}`, { method: "DELETE" }); localStorage.removeItem(key); draw(); } catch (error) { toast(error.message); } })),
            log, h("form", { class: "composer", onSubmit: event => { event.preventDefault(); send(); } }, h("div", { class: "composer-row" }, input, sendButton), h("p", { class: "talk-note" }, "AI can make mistakes. Check important information."))));
    draw();
    return { el, flush: true, destroy: () => { open = false; } };
}
