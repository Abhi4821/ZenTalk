import { h, iconButton, setIcon, face, toast, duration } from "./ui.js";
import { me, person, rememberPerson, hidden, calls as history } from "./store.js";
import { services, lobbies, joinLobby, leaveLobby, refreshLobby } from "./services.js";
import { attach } from "./chat.js";
import { conversation } from "./messages.js";
import { ring, stopRing, beep } from "./sound.js";

/*
 * One call at a time, audio or video. The call lives outside the pages, so it goes on
 * while the user opens other parts of the app; then it is shown as a small window.
 */
let call = null;
const root = () => document.getElementById("call");
export const busy = () => Boolean(call);

const mediaError = (error, video) => ({
    NotAllowedError: `Please allow the microphone${video ? " and camera" : ""} for this site in the browser, then call again.`,
    NotFoundError: "No microphone was found on this device.",
    NotReadableError: "Another app is using the microphone or camera. Close it and call again."
}[error.name] || error.message);

async function openMedia(service) {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("Calls need a secure address (https) or localhost.");
    try {
        return await navigator.mediaDevices.getUserMedia(service.media);
    } catch (error) {
        if (!service.media.video || error.name === "NotAllowedError") throw error;
        toast("No camera found. You join with voice only.");
        return navigator.mediaDevices.getUserMedia({ audio: service.media.audio });
    }
}

/* ---------- Start ---------- */
export async function startCall(kind, user) {
    if (call) return toast("You are already in a call.");
    const service = services[kind];
    const mine = call = newCall(kind, user.userId, "outgoing");
    show();
    try {
        mine.stream = await openMedia(service); // ask first, before the other side rings
        if (call !== mine) return mine.stream.getTracks().forEach(t => t.stop());
        if (!lobbies[kind].inQueue) await joinLobby(kind);
        const request = await service.api.connect(user.userId);
        if (call !== mine) return service.api.cancel(request.requestId).catch(() => { });
        mine.requestId = request.requestId;
        status("Ringing");
        ring("out");
        watch();
    } catch (error) {
        if (call === mine) finish(mediaError(error, kind === "video"), "failed");
    }
}

function newCall(kind, peer, phase) {
    return {
        kind, service: services[kind], peer, phase, at: Date.now(), incoming: phase === "incoming", requestId: "", id: "",
        stream: null, engine: null, remote: new MediaStream(), since: 0, began: false, timers: [], missedPolls: 0, volume: 1
    };
}

export async function listen() {
    for (const kind of ["audio", "video"]) {
        const { socket, inbox, lobbyTopic } = services[kind];
        socket.subscribe(inbox, event => onEvent(kind, event));
        socket.subscribe(lobbyTopic, () => refreshLobby(kind));
        socket.onReconnect(() => { if (call?.kind === kind) check(); if (lobbies[kind].wanted && !call) joinLobby(kind); });
        socket.connect().catch(error => console.warn(kind, error));
    }
    // A reloaded page finds its running call again.
    for (const kind of ["audio", "video"]) {
        const current = await services[kind].api.current().catch(() => null);
        if (current && !call) {
            call = newCall(kind, current.callerId === me.id ? current.receiverId : current.callerId, "connecting");
            show();
            watch();
            begin(current[services[kind].idKey], current.callerId === me.id);
        }
    }
}

function onEvent(kind, event) {
    if (!event) return;
    const { idKey, api } = services[kind];
    if (event.eventType === "REQUEST_RECEIVED") {
        const known = person(event.senderId);
        rememberPerson({ ...known, name: event.senderName });
        if (hidden.has(event.senderId)) return void api.reject(event.requestId).catch(() => { });
        if (call) {
            api.reject(event.requestId).catch(() => { });
            history.add({ peer: event.senderId, kind, incoming: true, at: Date.now(), seconds: 0, result: "missed" });
            toast(`${event.senderName} called while you were in a call.`);
            return;
        }
        call = newCall(kind, event.senderId, "incoming");
        call.requestId = event.requestId;
        show();
        ring("in");
        watch();
        if (document.hidden && window.Notification?.permission === "granted") {
            new Notification(`${event.senderName} is calling`, { body: kind === "video" ? "Video call" : "Voice call", icon: window.ZENTALK.page("shared/icon.svg") }).onclick = () => window.focus();
        }
        return;
    }
    if (!call || call.kind !== kind) return;
    if (event.eventType === "CALL_STARTED" && event.requestId === call.requestId) begin(event[idKey], event.callerId === me.id);
    else if (event.eventType === "CALL_ENDED" && event[idKey] === call.id) finish(event.reason === "DISCONNECTED" ? "The other person left" : "Call ended", "answered");
    else if (!call.began && event.requestId === call.requestId) {
        const [text, result] = {
            REQUEST_REJECTED: ["Call declined", "declined"], REQUEST_CANCELLED: ["Call cancelled", "missed"], REQUEST_TIMED_OUT: ["No answer", "missed"]
        }[event.eventType] || [];
        if (text) finish(text, result);
    }
}

/** Compares with the server, in case an event was lost. */
function watch() {
    call.timers.push(setInterval(check, 4000));
}
async function check() {
    const mine = call;
    if (!mine || mine.checking || mine.phase === "ended") return;
    mine.checking = true;
    try {
        const { api, idKey } = mine.service;
        const current = await api.current();
        if (call !== mine || mine.phase === "ended") return;
        if (mine.began) {
            if (!current || current[idKey] !== mine.id) finish("Call ended", "answered");
        } else if (current && [current.callerId, current.receiverId].includes(mine.peer)) {
            begin(current[idKey], current.callerId === me.id);
        } else if (mine.requestId && !(await api.isPending(mine.requestId)) && ++mine.missedPolls > 1 && call === mine && !mine.began) {
            finish("No answer", "missed");
        }
    } catch (error) {
        console.warn("Call check:", error);
    } finally {
        mine.checking = false;
    }
}

/* ---------- Connect ---------- */
async function begin(id, isCaller) {
    const mine = call;
    if (!mine || mine.began || mine.phase === "ended") return;
    mine.began = true;
    mine.id = id;
    mine.phase = "connecting";
    stopRing();
    show();
    status("Connecting");
    for (const kind of ["audio", "video"]) if (kind !== mine.kind && lobbies[kind].inQueue) leaveLobby(kind, false);
    try {
        mine.stream ||= await openMedia(mine.service);
    } catch (error) {
        mine.service.api.end(id).catch(() => { });
        if (call === mine) finish(mediaError(error, mine.kind === "video"), "failed");
        return;
    }
    if (call !== mine || mine.phase === "ended") return mine.stream.getTracks().forEach(t => t.stop());
    const iceServers = await mine.service.api.iceServers().catch(() => [{ urls: "stun:stun.l.google.com:19302" }]);
    if (call !== mine || mine.phase === "ended") return;
    mine.view.media();
    navigator.wakeLock?.request("screen").then(lock => { mine.lock = lock; }).catch(() => { });
    mine.engine = window.ZenCallEngine({
        socket: mine.service.socket, topic: mine.service.callTopic(id), idKey: mine.service.idKey, callId: id, myUserId: me.id,
        isCaller, stream: mine.stream, wantsVideo: mine.kind === "video", iceServers,
        onChannel: channel => attach(mine.peer, channel),
        onTrack(track) {
            mine.remote.getTracks().filter(t => t.kind === track.kind).forEach(t => mine.remote.removeTrack(t));
            mine.remote.addTrack(track);
            mine.view.media();
        },
        onState(state) {
            if (call !== mine || mine.phase === "ended") return;
            if (state === "connected") {
                mine.phase = "connected";
                root().dataset.phase = "connected";
                if (!mine.since) {
                    mine.since = Date.now();
                    beep();
                    mine.service.api.connected(id).catch(console.warn);
                    const tick = () => { if (mine.phase === "connected") status(duration((Date.now() - mine.since) / 1000)); };
                    mine.timers.push(setInterval(tick, 1000));
                    tick();
                }
            } else if (state === "disconnected") {
                status("Weak network, trying again");
                mine.phase = "connecting";
            } else if (state === "failed") {
                status("Could not connect. Check the network and call again.");
            } else if (state === "connecting" && !mine.since) status("Connecting");
        }
    });
}

function finish(text, result) {
    const mine = call;
    if (!mine || mine.phase === "ended") return;
    mine.phase = "ended";
    stopRing();
    mine.timers.forEach(clearInterval);
    cancelAnimationFrame(mine.frame);
    mine.engine?.close();
    mine.stream?.getTracks().forEach(track => track.stop());
    mine.lock?.release().catch(() => { });
    mine.audio?.close().catch(() => { });
    if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => { });
    const seconds = mine.since ? Math.round((Date.now() - mine.since) / 1000) : 0;
    history.add({
        peer: mine.peer, kind: mine.kind, incoming: mine.incoming, at: mine.at, seconds,
        result: seconds ? "answered" : result === "answered" ? "failed" : result
    }).catch(console.warn);
    root().dataset.phase = "ended";
    status(text);
    setTimeout(() => {
        if (call !== mine) return;
        call = null;
        root().replaceChildren();
        root().hidden = true;
        document.body.classList.remove("call-open");
        if (document.fullscreenElement) document.exitFullscreen().catch(() => { });
        for (const kind of ["audio", "video"]) if (lobbies[kind].wanted) joinLobby(kind);
    }, text.length > 24 ? 3200 : 1500);
}

function hangUp() {
    const { service, id, requestId, incoming, began } = call;
    if (began) { finish("Call ended", "answered"); service.api.end(id).catch(console.warn); return; }
    finish(incoming ? "Call declined" : "Call cancelled", incoming ? "declined" : "cancelled");
    if (requestId) (incoming ? service.api.reject(requestId) : service.api.cancel(requestId)).catch(console.warn);
}
async function accept() {
    const mine = call;
    stopRing();
    dispatchEvent(new Event("zentalk-call")); // an AI call pauses
    status("Connecting");
    root().dataset.phase = "connecting";
    try {
        const started = await mine.service.api.accept(mine.requestId);
        if (call === mine) begin(started[mine.service.idKey], false);
    } catch (error) {
        if (call === mine && !mine.began) finish(error.message, "missed");
    }
}

/* ---------- Screen ---------- */
function status(text) { root().querySelectorAll(".call-status").forEach(el => { el.textContent = text; }); }

export function minimise(small = true) {
    if (!call) return;
    root().dataset.size = small ? "mini" : "full";
    root().style.transform = "";
    document.body.classList.toggle("call-open", !small);
}

function show() {
    const mine = call, el = root(), who = person(mine.peer), video = mine.kind === "video";
    if (mine.view) { el.dataset.phase = mine.phase; return; }

    const remote = h("video", { class: "feed remote", autoplay: true, playsinline: "" });
    const local = h("video", { class: "feed local", autoplay: true, playsinline: "", muted: true });
    local.muted = true;
    const name = h("h1", { class: "call-name", "aria-label": who.name }, [...who.name].map(c => h("span", { "aria-hidden": "true" }, c === " " ? "\u00a0" : c)));

    const mic = iconButton("mic", "Mute", () => toggle("audio", mic, ["mic", "Mute"], ["mic-off", "Unmute"]), { class: "round control" });
    const camera = video && iconButton("video", "Turn camera off", () => {
        el.dataset.camera = toggle("video", camera, ["video", "Turn camera off"], ["video-off", "Turn camera on"]) ? "on" : "off";
    }, { class: "round control" });
    const flip = video && iconButton("refresh-cw", "Switch camera", switchCamera, { class: "round control only-touch" });
    const volume = iconButton("volume-2", "Volume: full", () => {
        const steps = [[1, "volume-2", "full"], [.6, "volume-1", "medium"], [.25, "volume-x", "low"]];
        const [level, name, label] = steps[(steps.findIndex(s => s[0] === mine.volume) + 1) % 3];
        mine.volume = remote.volume = level;
        setIcon(volume, name);
        volume.title = `Volume: ${label}`;
        volume.setAttribute("aria-label", volume.title);
        toast(`Volume: ${label}`);
    }, { class: "round control" });
    const chatButton = iconButton("message-square-text", "Messages", () => {
        if (el.dataset.chat === "open") { delete el.dataset.chat; panel.replaceChildren(); return; }
        el.dataset.chat = "open";
        panel.replaceChildren(conversation(mine.peer, { onClose: () => chatButton.click() }));
    }, { class: "round control" });
    const pip = video && document.pictureInPictureEnabled && iconButton("picture-in-picture-2", "Keep on top of other apps", () =>
        remote.requestPictureInPicture().catch(() => toast("Available when the other person's video is running.")), { class: "round control wide-only" });
    const end = iconButton("phone-off", "End call", hangUp, { class: "round control end" });
    const panel = h("aside", { class: "call-chat" });
    const swap = () => { if (video) el.dataset.big = el.dataset.big === "local" ? "remote" : "local"; };
    const fullScreen = () => document.fullscreenElement ? document.exitFullscreen() : el.requestFullscreen?.().catch(() => { });
    remote.addEventListener("click", () => { if (el.dataset.size === "mini") minimise(false); else if (el.dataset.big === "local") swap(); });
    local.addEventListener("click", () => { if (el.dataset.size === "mini") minimise(false); else if (el.dataset.big !== "local") swap(); });
    [remote, local].forEach(v => v.addEventListener("dblclick", fullScreen));

    el.replaceChildren(
        h("div", { class: "call-stage" },
            remote, local,
            h("div", { class: "call-person" }, h("div", { class: "rings" }, face(who, "face call-face")), name, h("p", { class: "call-status", role: "status" }, mine.incoming ? (video ? "Video call for you" : "Voice call for you") : "Calling")),
            h("header", { class: "call-top" },
                iconButton("minimize-2", "Make small and use the app", () => minimise(true), { class: "round control" }),
                h("div", { class: "call-title" }, face(who), h("div", {}, h("strong", {}, who.name), h("span", { class: "call-status" }))),
                video ? iconButton("maximize-2", "Full screen", fullScreen, { class: "round control" }) : h("zen-mark")),
            h("div", { class: "answer" },
                h("button", { type: "button", class: "answer-no", "data-ink": "", icon: "phone-off", onClick: hangUp }, h("span", {}, "Decline")),
                h("button", { type: "button", class: "answer-yes", "data-ink": "", icon: video ? "video" : "phone", onClick: accept }, h("span", {}, "Accept"))),
            h("div", { class: "controls" }, mic, camera, flip, volume, chatButton, pip, end)),
        panel,
        h("div", { class: "mini" }, face(who), h("button", { type: "button", class: "mini-text", "aria-label": "Open the call", onClick: () => minimise(false) }, h("strong", {}, who.name), h("span", { class: "call-status" })),
            iconButton("maximize-2", "Open the call", () => minimise(false)), iconButton("phone-off", "End call", hangUp, { class: "round end" })));
    Object.assign(el.dataset, { kind: mine.kind, phase: mine.phase, big: "remote", camera: "on", size: "full", theme: window.ZenTheme.callTheme() });
    delete el.dataset.chat;
    el.hidden = false;
    document.body.classList.add("call-open");
    end.focus({ preventScroll: true });

    mine.view = {
        media() {
            if (local.srcObject !== mine.stream) local.srcObject = mine.stream;
            if (remote.srcObject !== mine.remote) remote.srcObject = mine.remote;
            el.classList.toggle("has-video", mine.remote.getVideoTracks().length > 0);
            el.classList.toggle("no-camera", !mine.stream?.getVideoTracks().length);
            remote.play().catch(error => {
                if (error.name !== "NotAllowedError") return;
                toast("Tap the screen to hear the other person.");
                addEventListener("click", () => remote.play().catch(() => { }), { once: true });
            });
            if (mine.remote.getAudioTracks().length) follow(mine, name, el.querySelector(".rings"));
        }
    };

    function toggle(kind, button, on, off) {
        const tracks = mine.stream?.getTracks().filter(t => t.kind === kind) || [];
        const enabled = !tracks[0]?.enabled;
        tracks.forEach(t => { t.enabled = enabled; });
        const [iconName, label] = enabled ? on : off;
        setIcon(button, iconName);
        button.title = label;
        button.setAttribute("aria-label", label);
        button.classList.toggle("off", !enabled);
        return enabled;
    }
    async function switchCamera() {
        const old = mine.stream?.getVideoTracks()[0];
        if (!old) return;
        const facingMode = mine.back ? "user" : "environment";
        try {
            old.stop();
            const track = (await navigator.mediaDevices.getUserMedia({ video: { ...mine.service.media.video, facingMode } })).getVideoTracks()[0];
            mine.back = !mine.back;
            el.classList.toggle("back-camera", mine.back);
            track.enabled = old.enabled;
            mine.stream.removeTrack(old);
            mine.stream.addTrack(track);
            await mine.engine?.replaceTrack(track);
        } catch { toast("The other camera could not be opened."); }
    }
}

/** The letters of the name and the rings follow the real voice of the other person. */
function follow(mine, name, rings) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const track = mine.remote.getAudioTracks()[0];
    if (mine.followed === track) return;
    mine.followed = track;
    cancelAnimationFrame(mine.frame);
    mine.audio ||= new AudioContext();
    mine.audio.resume().catch(() => { });
    const analyser = mine.audio.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = .75;
    mine.audio.createMediaStreamSource(new MediaStream([track])).connect(analyser);
    const bins = new Uint8Array(analyser.frequencyBinCount), letters = [...name.children];
    const draw = () => {
        mine.frame = requestAnimationFrame(draw);
        if (document.hidden) return;
        analyser.getByteFrequencyData(bins);
        let total = 0;
        letters.forEach((letter, i) => {
            const level = bins[3 + Math.floor(i * 40 / letters.length)] / 255;
            total += level;
            letter.style.fontVariationSettings = `"wdth" ${Math.round(88 + level * 37)}`;
        });
        rings.style.setProperty("--level", (total / letters.length).toFixed(3));
    };
    draw();
}

/* ---------- The small window can be dragged ---------- */
addEventListener("pointerdown", event => {
    const el = root();
    if (el?.dataset.size !== "mini" || !el.contains(event.target) || event.target.closest(".round")) return;
    const box = el.getBoundingClientRect(), old = new DOMMatrix(getComputedStyle(el).transform), x = event.clientX, y = event.clientY;
    let moved = false;
    const move = e => {
        const dx = Math.min(innerWidth - box.right - 8, Math.max(8 - box.left, e.clientX - x)), dy = Math.min(innerHeight - box.bottom - 8, Math.max(8 - box.top, e.clientY - y));
        if (!moved && Math.hypot(dx, dy) < 6) return;
        moved = true;
        el.style.transform = `translate(${old.e + dx}px, ${old.f + dy}px)`;
    };
    const up = () => {
        removeEventListener("pointermove", move);
        if (!moved) return;
        const swallow = e => { e.stopPropagation(); e.preventDefault(); }; // the end of a drag is not a click
        addEventListener("click", swallow, { once: true, capture: true });
        setTimeout(() => removeEventListener("click", swallow, true), 60);
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up, { once: true });
});
addEventListener("beforeunload", event => { if (call?.began && call.phase !== "ended") event.preventDefault(); });
