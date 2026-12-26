"use strict";

/**
 * WebRTC connection between two people, used by audio and video calls.
 *
 * The receiver says "ready" until the offer arrives, and unanswered offers are repeated. So it does not
 * matter who opens the page first, and a reloaded page or a short network loss is repaired.
 */
window.ZenCallEngine = function ({
    socket, topic, idKey, callId, myUserId, isCaller, stream, wantsVideo, iceServers, onTrack, onState, onChannel
}) {
    const RETRY_MS = 2500;
    const MAX_ATTEMPTS = 4;
    const myPeerId = randomId();
    const unsubscribers = [];

    let pc = null;
    let offerId = null;
    let otherPeerId = null;
    let earlyIce = [];
    let attempts = 0;
    let closed = false;
    let retryTimer = null;
    let work = Promise.resolve();

    function randomId() {
        return Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, "0")).join("");
    }

    const send = (kind, data) => socket.publish(`/app/${kind}`, { [idKey]: callId, ...data });

    function listen(kind, handler) {
        unsubscribers.push(socket.subscribe(`${topic}/${kind}`, message => {
            if (closed || !message || message.senderId === myUserId) return;
            // Strictly one after the other: WebRTC steps must not overlap.
            work = work.then(() => closed ? undefined : handler(message))
                .catch(error => console.error(`Call ${kind} failed:`, error));
        }));
    }

    function newPeer(id) {
        pc?.close();
        offerId = id;
        const peer = new RTCPeerConnection({ iceServers });
        pc = peer;
        stream.getTracks().forEach(track => peer.addTrack(track, stream));
        if (isCaller && wantsVideo && stream.getVideoTracks().length === 0) {
            peer.addTransceiver("video", { direction: "recvonly" }); // no camera here, still see the other side
        }
        // Chat and files during the call travel directly between the two browsers.
        const channel = peer.createDataChannel("chat", { negotiated: true, id: 0 });
        channel.binaryType = "arraybuffer";
        onChannel?.(channel);
        peer.ontrack = event => onTrack(event.track);
        peer.onicecandidate = event => {
            if (event.candidate && peer === pc) {
                send("ice", {
                    offerId: id,
                    candidate: event.candidate.candidate,
                    sdpMid: event.candidate.sdpMid,
                    sdpMLineIndex: event.candidate.sdpMLineIndex
                });
            }
        };
        peer.onconnectionstatechange = () => {
            if (closed || peer !== pc) return;
            if (peer.connectionState === "connected") attempts = 0;
            if (peer.connectionState === "failed") {
                if (isCaller && attempts < MAX_ATTEMPTS) {
                    work = work.then(startOffer).catch(console.error);
                    onState("connecting");
                    return;
                }
                if (!isCaller) return; // the caller starts the next attempt
            }
            onState(peer.connectionState);
        };
        return peer;
    }

    async function startOffer() {
        if (closed) return;
        attempts++;
        const peer = newPeer(randomId());
        await peer.setLocalDescription(await peer.createOffer());
        send("offer", { offerId, sdp: peer.localDescription.sdp });
    }

    async function addEarlyIce() {
        const matching = earlyIce.filter(c => c.offerId === offerId);
        earlyIce = [];
        for (const c of matching) await addIce(c);
    }

    async function addIce(message) {
        try {
            await pc.addIceCandidate({
                candidate: message.candidate,
                sdpMid: message.sdpMid,
                sdpMLineIndex: message.sdpMLineIndex
            });
        } catch (error) {
            console.warn("ICE candidate ignored:", error);
        }
    }

    listen("ready", async message => {
        if (!isCaller) {
            send("ready", { peerId: myPeerId }); // the caller has just joined
            return;
        }
        if (message.peerId !== otherPeerId) {
            otherPeerId = message.peerId;
            attempts = 0;
            await startOffer();
        }
    });

    listen("offer", async message => {
        if (isCaller) return;
        if (message.offerId === offerId) {
            // Our answer was lost.
            if (pc.localDescription) send("answer", { offerId, sdp: pc.localDescription.sdp });
            return;
        }
        const peer = newPeer(message.offerId);
        await peer.setRemoteDescription({ type: "offer", sdp: message.sdp });
        await peer.setLocalDescription(await peer.createAnswer());
        send("answer", { offerId, sdp: peer.localDescription.sdp });
        await addEarlyIce();
    });

    listen("answer", async message => {
        if (!isCaller || message.offerId !== offerId || pc.signalingState !== "have-local-offer") return;
        await pc.setRemoteDescription({ type: "answer", sdp: message.sdp });
        await addEarlyIce();
    });

    listen("ice", async message => {
        if (message.offerId === offerId && pc?.remoteDescription) await addIce(message);
        else if (earlyIce.length < 200) earlyIce.push(message);
    });

    function retry() {
        if (closed) return;
        if (isCaller) {
            if (!pc) send("ready", { peerId: myPeerId });
            else if (pc.signalingState === "have-local-offer") {
                send("offer", { offerId, sdp: pc.localDescription.sdp });
            }
        } else if (!pc) {
            send("ready", { peerId: myPeerId });
        }
    }

    retry();
    retryTimer = setInterval(retry, RETRY_MS);

    return {
        async replaceTrack(track) {
            const sender = pc?.getSenders().find(item => item.track?.kind === track.kind);
            await sender?.replaceTrack(track);
        },
        close() {
            closed = true;
            clearInterval(retryTimer);
            unsubscribers.forEach(unsubscribe => unsubscribe());
            pc?.close();
            pc = null;
        }
    };
};
