import { me, rememberPerson } from "./store.js";

const { request, audioUrl, videoUrl, audioSocketUrl, videoSocketUrl } = window.ZENTALK;

/** The audio and the video service speak the same language with a few different names. */
function service(kind, base, socketUrl, idKey, topic, media) {
    const call = async (method, path, body) => (await request(base + path, {
        method, ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {})
    }))?.data ?? null;
    const socket = window.ZenSocket(socketUrl);
    const id = value => encodeURIComponent(value);

    return {
        kind, idKey, socket, media, callTopic: callId => `${topic}/${callId}`,
        lobbyTopic: `/topic/${kind}/events`, inbox: `/user/queue/${kind}-events`,
        api: {
            enter: () => call("POST", "/rooms/enter").catch(e => { if (e.status !== 409) throw e; }),
            exit: () => call("POST", "/rooms/exit").catch(e => { if (e.status !== 404) throw e; }),
            /** Everybody in the queue, also the user itself. */
            async people() {
                return ((await call("GET", "/rooms/snapshot"))?.users || []).map(u => ({
                    ...rememberPerson({
                        userId: u.userId, name: u.fullName || u.username,
                        photo: u.profilePhoto || u.profileImage || "", place: [u.state, u.country].filter(Boolean).join(", ")
                    }),
                    seconds: u.communicationSeconds
                }));
            },
            connect: targetUserId => call("POST", "/rooms/connect", { targetUserId }),
            accept: r => call("POST", `/rooms/accept/${id(r)}`),
            reject: r => call("POST", `/rooms/reject/${id(r)}`),
            cancel: r => call("POST", `/rooms/cancel/${id(r)}`),
            isPending: async r => Boolean((await call("GET", `/rooms/requests/${id(r)}`))?.pending),
            current: () => call("GET", "/call/current"),
            connected: c => call("POST", "/call/connected", { [idKey]: c }),
            end: c => call("POST", "/call/end", { [idKey]: c, reason: "USER_ENDED" }),
            iceServers: () => call("GET", "/call/ice-servers")
        }
    };
}

const voice = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
export const services = {
    audio: service("audio", `${audioUrl}/api/v1`, audioSocketUrl, "roomId", "/topic/call", { audio: voice }),
    video: service("video", `${videoUrl}/api/v1/video`, videoSocketUrl, "sessionId", "/topic/video/call",
        { audio: voice, video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" } })
};

/* ---------- Waiting rooms: stay in the queue while moving around in the app ---------- */
const listeners = new Set();
export const lobbies = {
    audio: { people: [], inQueue: false, wanted: false, error: "" },
    video: { people: [], inQueue: false, wanted: false, error: "" },
    onChange(listener) { listeners.add(listener); return () => listeners.delete(listener); }
};
const tell = kind => listeners.forEach(listener => listener(kind));

export async function refreshLobby(kind) {
    const lobby = lobbies[kind];
    try {
        const all = await services[kind].api.people();
        lobby.inQueue = all.some(p => p.userId === me.id);
        lobby.people = all.filter(p => p.userId !== me.id);
        lobby.error = "";
    } catch (error) {
        lobby.error = error.message;
    }
    tell(kind);
}
export async function joinLobby(kind) {
    lobbies[kind].wanted = true;
    try {
        await services[kind].api.enter();
        await refreshLobby(kind);
    } catch (error) {
        lobbies[kind].error = error.message;
        tell(kind);
    }
}
export async function leaveLobby(kind, forGood = true) {
    if (forGood) lobbies[kind].wanted = false;
    await services[kind].api.exit().catch(() => { });
    await refreshLobby(kind);
}
