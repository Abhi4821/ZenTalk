import { h, iconButton, face, toast, ask, menu, clock, day, fileSize, empty } from "./ui.js";

import { me, messages, person, onStore } from "./store.js";
import * as chat from "./chat.js";
import { startCall } from "./calls.js";

const EMOJI = "😀 😂 😊 😍 🥰 😎 🤔 😮 😢 😡 👍 👎 👏 🙏 💪 🤝 👋 ❤️ 🔥 🎉 ✨ 💯 🌹 🎂 ☕ 🎵 ⚽ 🚀 ✅ ❌".split(" ");
const REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];
const names = { image: "Photo", video: "Video", audio: "Audio", voice: "Voice message", file: "Document", place: "Location" };
const preview = m => m.deleted ? "Message deleted" : m.text || m.name && m.kind === "file" && m.name || names[m.kind] || "";

const urls = new Map(); // one object URL per file message
const fileUrl = m => { if (!urls.has(m.id)) urls.set(m.id, URL.createObjectURL(m.file)); return urls.get(m.id); };

function save(m) {
    const link = h("a", { href: fileUrl(m), download: m.name || `zentalk-${m.kind}` });
    link.click();
}
function viewer(m) {
    const dialog = h("dialog", { class: "viewer", onClose: () => dialog.remove() },
        m.kind === "image" ? h("img", { src: fileUrl(m), alt: m.text || "Photo" }) : h("video", { src: fileUrl(m), controls: true, autoplay: true }),
        h("div", { class: "viewer-tools" }, iconButton("download", "Save", () => save(m)), iconButton("x", "Close", () => dialog.close())));
    dialog.addEventListener("click", event => { if (event.target === dialog) dialog.close(); });
    document.body.append(dialog);
    dialog.showModal();
}

/** Text with working links; everything else stays plain text. */
function rich(text) {
    return text.split(/(https?:\/\/[^\s<>"']+)/g).map((part, i) => i % 2 ? h("a", { href: part, target: "_blank", rel: "noopener noreferrer" }, part) : part);
}

function body(m) {
    if (m.deleted) return h("p", { class: "gone", icon: "ban" }, m.from === me.id ? "You deleted this message" : "This message was deleted");
    const parts = [];
    if (m.kind === "image") parts.push(h("button", { type: "button", class: "media", "aria-label": "Open photo", onClick: () => viewer(m) }, h("img", { src: fileUrl(m), alt: "" })));
    if (m.kind === "video") parts.push(h("button", { type: "button", class: "media film", "aria-label": "Open video", icon: "play", onClick: () => viewer(m) }, h("video", { src: `${fileUrl(m)}#t=0.1`, preload: "metadata", muted: true })));
    if (m.kind === "audio" || m.kind === "voice") parts.push(h("audio", { src: fileUrl(m), controls: true, preload: "metadata" }));
    if (m.kind === "file") parts.push(h("button", { type: "button", class: "document", onClick: () => save(m) }, h("span", { icon: "file-text" }), h("span", {}, h("strong", {}, m.name), h("small", {}, fileSize(m.size))), h("span", { icon: "download" })));
    if (m.kind === "place" && m.place) {
        parts.push(h("a", { class: "document", href: `https://www.openstreetmap.org/?mlat=${m.place.lat}&mlon=${m.place.lng}#map=16/${m.place.lat}/${m.place.lng}`, target: "_blank", rel: "noopener noreferrer" },
            h("span", { icon: "map-pin" }), h("span", {}, h("strong", {}, "Shared location"), h("small", {}, "Open the map"))));
    }
    if (m.text) parts.push(h("p", { class: "words" }, rich(m.text)));
    return parts;
}

const ticks = { waiting: ["clock-3", "Waiting to be sent"], sent: ["check", "Sent"], delivered: ["check-check", "Delivered"], read: ["check-check", "Read"] };

/** The chat with one person; used on the messages page and inside a call. */
export function conversation(peer, { onClose, onBack } = {}) {
    const who = person(peer), scroll = h("div", { class: "talk", tabindex: "0", role: "log", "aria-label": `Messages with ${who.name}` });
    const notice = h("p", { class: "talk-note" }), state = h("span", { class: "soft" });
    let list = [], replyTo = null, editing = null, recorder = null, lastTyping = 0;

    const input = h("textarea", { rows: 1, class: "input", placeholder: "Message", "aria-label": `Message to ${who.name}`, maxlength: "8000" });
    const context = h("div", { class: "context", hidden: true });
    const picker = h("input", { type: "file", multiple: true, hidden: true });
    const emoji = h("div", { class: "emoji", hidden: true }, EMOJI.map(e => h("button", { type: "button", onClick: () => { input.setRangeText(e, input.selectionStart, input.selectionEnd, "end"); input.focus(); size(); } }, e)));
    const sendButton = iconButton("send", "Send", submit, { class: "round send" });
    const micButton = iconButton("mic", "Record a voice message", record);
    const size = () => { input.style.height = "auto"; input.style.height = `${Math.min(140, input.scrollHeight + 3)}px`; sendButton.hidden = !input.value.trim() && !editing; micButton.hidden = !sendButton.hidden; };

    const pick = (accept, capture) => { picker.accept = accept; if (capture) picker.setAttribute("capture", "environment"); else picker.removeAttribute("capture"); picker.value = ""; picker.click(); };
    const attachButton = iconButton("paperclip", "Attach", () => menu(attachButton, [
        { icon: "image", label: "Photo or video", run: () => pick("image/*,video/*") },
        { icon: "camera", label: "Camera", run: () => pick("image/*", true) },
        { icon: "file-text", label: "Document", run: () => pick("") },
        { icon: "music", label: "Audio", run: () => pick("audio/*") },
        { icon: "map-pin", label: "My location", run: sendPlace }]));

    const el = h("section", { class: "conversation" },
        h("header", { class: "talk-head" },
            onBack && iconButton("chevron-left", "Back to chats", onBack, { class: "round only-narrow" }),
            face(who), h("div", { class: "talk-who" }, h("strong", {}, who.name), state),
            !onClose && iconButton("phone", "Voice call", () => startCall("audio", who)), !onClose && iconButton("video", "Video call", () => startCall("video", who)),
            !onClose && iconButton("ellipsis-vertical", "More", event => menu(event.currentTarget, [{ icon: "trash-2", label: "Delete this chat", bad: true, run: clearChat }])),
            onClose && iconButton("x", "Close messages", onClose)),
        scroll, notice,
        h("form", { class: "composer", onSubmit: event => { event.preventDefault(); submit(); } }, context, emoji,
            h("div", { class: "composer-row" }, iconButton("smile", "Emoji", () => { emoji.hidden = !emoji.hidden; }), attachButton, input, sendButton, micButton), picker));

    function live() {
        const on = chat.isLive(peer);
        state.textContent = chat.isTyping(peer) ? "typing..." : on ? "On a call with you" : who.place || "";
        notice.textContent = on ? "" : "Not delivered yet: new messages are kept here and go out during your next call. Direct delivery starts with the chat service.";
        notice.hidden = on || !list.some(m => m.from === me.id && m.status === "waiting" && !m.deleted);
    }

    async function draw() {
        const atEnd = scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 90 || !list.length;
        list = await messages.with(peer);
        const byId = new Map(list.map(m => [m.id, m]));
        let lastDay = "";
        const rows = [];
        for (const m of list) {
            const label = day(m.at);
            if (label !== lastDay) rows.push(h("p", { class: "day" }, label));
            lastDay = label;
            const mine = m.from === me.id, quoted = m.replyTo && byId.get(m.replyTo), reactions = Object.values(m.reactions || {});
            const [tick, tickLabel] = ticks[m.status] || [];
            rows.push(h("article", { class: `msg ${mine ? "mine" : ""} ${m.kind}`, id: `m-${m.id}` },
                h("div", { class: "bubble" },
                    m.replyTo && !m.deleted && h("button", { type: "button", class: "quote", onClick: () => jump(m.replyTo) }, h("strong", {}, quoted ? quoted.from === me.id ? "You" : who.name : ""), h("span", {}, quoted ? preview(quoted) : "Message not found")),
                    body(m),
                    h("footer", {}, m.edited && !m.deleted && h("span", {}, "Edited"), h("time", {}, clock(m.at)), mine && !m.deleted && h("span", { class: `tick ${m.status}`, title: tickLabel, "aria-label": tickLabel, icon: tick }))),
                !m.deleted && reactions.length > 0 && h("span", { class: "reacted" }, reactions.join(" ")),
                iconButton("chevron-down", "Message options", event => options(m, event.currentTarget), { class: "round more" })));
        }
        if (!rows.length) rows.push(h("div", { class: "talk-empty" }, face(who, "face big"), h("p", {}, `Say hello to ${who.name}.`)));
        scroll.replaceChildren(...rows);
        if (atEnd) scroll.scrollTop = scroll.scrollHeight;
        live();
    }
    function jump(id) {
        const target = scroll.querySelector(`#m-${CSS.escape(id)}`);
        target?.scrollIntoView({ block: "center", behavior: "smooth" });
        target?.classList.add("found");
        setTimeout(() => target?.classList.remove("found"), 1400);
    }

    function options(m, anchor) {
        const mine = m.from === me.id;
        if (m.deleted) return menu(anchor, [{ icon: "trash-2", label: "Delete for me", bad: true, run: () => chat.removeForMe(m) }]);
        menu(anchor, [
            { icon: "reply", label: "Reply", run: () => { replyTo = m; editing = null; showContext(); } },
            { icon: "smile", label: "React", run: () => menu(anchor, REACTIONS.map(e => ({ label: e, run: () => chat.react(m, e) }))) },
            m.text && { icon: "copy", label: "Copy text", run: () => navigator.clipboard.writeText(m.text).then(() => toast("Copied")).catch(() => toast("Could not copy")) },
            m.file && { icon: "download", label: "Save", run: () => save(m) },
            mine && m.kind === "text" && { icon: "pencil", label: "Edit", run: () => { editing = m; replyTo = null; input.value = m.text; showContext(); size(); } },
            { icon: "trash-2", label: "Delete", bad: true, run: async () => {
                const choice = await ask("Delete message?", "", [mine && { label: "Delete for everyone", value: "all", bad: true }, { label: "Delete for me", value: "me", bad: true }].filter(Boolean));
                if (choice === "all") chat.removeForAll(m); else if (choice === "me") chat.removeForMe(m);
            } }]);
    }
    function showContext() {
        const m = editing || replyTo;
        context.hidden = !m;
        if (m) context.replaceChildren(h("div", {}, h("strong", {}, editing ? "Edit message" : `Reply to ${m.from === me.id ? "yourself" : who.name}`), h("span", {}, preview(m))),
            iconButton("x", "Cancel", () => { if (editing) input.value = ""; editing = replyTo = null; showContext(); size(); }));
        input.focus();
    }

    async function post(draft) {
        try {
            await chat.send(peer, { ...draft, replyTo: replyTo?.id });
            replyTo = null;
            showContext();
            scroll.scrollTop = scroll.scrollHeight;
        } catch (error) { toast(error.message); }
    }
    async function submit() {
        const text = input.value.trim();
        if (!text) return;
        input.value = "";
        emoji.hidden = true;
        if (editing) { const m = editing; editing = null; showContext(); await chat.edit(m, text); } else await post({ text });
        size();
    }
    async function files(chosen) { for (const file of chosen) await post({ file }); }
    function sendPlace() {
        if (!navigator.geolocation) return toast("This browser cannot share the location.");
        navigator.geolocation.getCurrentPosition(p => post({ place: { lat: +p.coords.latitude.toFixed(5), lng: +p.coords.longitude.toFixed(5) } }), () => toast("Please allow the location in the browser."), { timeout: 10000 });
    }
    async function record() {
        if (recorder) return recorder.stop();
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true }), parts = [];
            recorder = new MediaRecorder(stream);
            recorder.ondataavailable = event => parts.push(event.data);
            recorder.onstop = () => {
                stream.getTracks().forEach(t => t.stop());
                const type = (recorder.mimeType || "audio/webm").split(";")[0];
                recorder = null;
                micButton.classList.remove("recording");
                micButton.title = "Record a voice message";
                input.placeholder = "Message";
                if (el.isConnected && parts.length) post({ voice: true, file: new File(parts, `voice.${type.includes("mp4") ? "m4a" : "webm"}`, { type }) });
            };
            recorder.start();
            micButton.classList.add("recording");
            micButton.title = "Stop and send";
            input.placeholder = "Recording. Press the microphone to send.";
        } catch { toast("Please allow the microphone in the browser."); }
    }
    async function clearChat() {
        if (await ask(`Delete the chat with ${who.name}?`, "All messages and files of this chat are removed from this browser.", [{ label: "Delete chat", value: "yes", bad: true }])) {
            await messages.removeChat(peer);
            onBack?.();
        }
    }

    picker.addEventListener("change", () => files([...picker.files]));
    input.addEventListener("input", () => { size(); if (Date.now() - lastTyping > 1500) { lastTyping = Date.now(); chat.sayTyping(peer); } });
    input.addEventListener("keydown", event => { if (event.key === "Enter" && !event.shiftKey && !event.isComposing && !matchMedia("(pointer: coarse)").matches) { event.preventDefault(); submit(); } });
    input.addEventListener("paste", event => { if (event.clipboardData.files.length) { event.preventDefault(); files([...event.clipboardData.files]); } });
    el.addEventListener("dragover", event => { event.preventDefault(); el.classList.add("drop"); });
    el.addEventListener("dragleave", event => { if (!el.contains(event.relatedTarget)) el.classList.remove("drop"); });
    el.addEventListener("drop", event => { event.preventDefault(); el.classList.remove("drop"); files([...event.dataTransfer.files]); });

    let pending = false;
    const refresh = () => {
        if (pending) return;
        pending = true;
        setTimeout(async () => {
            pending = false;
            if (!el.isConnected) return stop();
            await draw();
            if (!document.hidden) chat.markRead(peer);
        }, 30);
    };
    const offStore = onStore(what => { if (what === "messages") refresh(); }), offChat = chat.onChat((what, id) => { if (id === peer && what !== "message") live(); });
    const stop = () => { offStore(); offChat(); };
    size();
    refresh();
    return el;
}

export async function unread() {
    const counts = {};
    for (const m of await messages.all()) if (m.from !== me.id && !m.read) counts[m.peer] = (counts[m.peer] || 0) + 1;
    return counts;
}

export function messagesPage(peer) {
    const list = h("div", { class: "chat-list" }), search = h("input", { class: "input", type: "search", placeholder: "Search people and messages", "aria-label": "Search" });
    const el = h("div", { class: `messages ${peer ? "has-chat" : ""}` },
        h("aside", { class: "chats" }, h("h1", {}, "Messages"), search, list),
        peer ? conversation(peer, { onBack: () => { location.hash = "#/messages"; } })
            : h("div", { class: "no-chat" }, empty("message-circle", "Your messages", "Choose a chat, or start one from History or a person's card.")));
    async function draw() {
        const all = await messages.all(), last = new Map(), word = search.value.trim().toLowerCase(), counts = await unread();
        for (const m of all.sort((a, b) => a.at - b.at)) if (!word || person(m.peer).name.toLowerCase().includes(word) || (m.text || "").toLowerCase().includes(word)) last.set(m.peer, m);
        if (peer && !last.has(peer) && !word) last.set(peer, { peer, at: Date.now(), text: "New chat", from: "" });
        const rows = [...last.values()].sort((a, b) => b.at - a.at).map(m => {
            const who = person(m.peer);
            return h("a", { class: "chat-row", href: `#/messages/${encodeURIComponent(m.peer)}`, "aria-current": m.peer === peer ? "page" : null, "data-ink": "" }, face(who),
                h("span", { class: "chat-text" }, h("strong", {}, who.name), h("span", {}, m.from === me.id ? "You: " : "", preview(m))),
                h("span", { class: "chat-side" }, h("time", {}, day(m.at) === "Today" ? clock(m.at) : day(m.at)), counts[m.peer] ? h("b", { class: "count" }, counts[m.peer]) : ""));
        });
        list.replaceChildren(...rows.length ? rows : [h("p", { class: "soft pad" }, word ? "Nothing found." : "No chats yet.")]);
    }
    search.addEventListener("input", draw);
    const off = onStore(what => { if (what === "messages") draw(); });
    draw();
    return { el, destroy: off, flush: true };
}
