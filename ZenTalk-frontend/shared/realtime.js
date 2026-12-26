"use strict";

/** STOMP connection that reconnects by itself and restores its subscriptions. Needs vendor/stomp.umd.min.js. */
window.ZenSocket = function (baseUrl) {
    const subscriptions = new Map();
    const reconnectListeners = new Set();
    let client = null;
    let connecting = null;
    let nextId = 1;

    function activateSubscription(item) {
        item.handle = client.subscribe(item.destination, message => {
            let body = message.body;
            try {
                body = JSON.parse(body);
            } catch { /* plain text stays text */ }
            item.callback(body);
        });
    }

    function connect() {
        if (client?.connected) return Promise.resolve();
        if (connecting) return connecting;

        connecting = new Promise((resolve, reject) => {
            const timer = setTimeout(
                () => reject(new Error("The live connection could not be opened.")), 10000);
            let first = true;

            client = new StompJs.Client({
                webSocketFactory: () => new WebSocket(
                    `${baseUrl}?token=${encodeURIComponent(window.ZENTALK.getToken())}`),
                reconnectDelay: 3000,
                heartbeatIncoming: 30000,
                heartbeatOutgoing: 0,
                onConnect: () => {
                    subscriptions.forEach(activateSubscription);
                    if (first) {
                        first = false;
                        clearTimeout(timer);
                        resolve();
                    } else {
                        reconnectListeners.forEach(listener => listener());
                    }
                }
            });
            client.activate();
        });
        connecting.catch(() => { }).finally(() => { connecting = null; });
        return connecting;
    }

    function subscribe(destination, callback) {
        const id = nextId++;
        const item = { destination, callback, handle: null };
        subscriptions.set(id, item);
        if (client?.connected) activateSubscription(item);
        return () => {
            subscriptions.delete(id);
            if (client?.connected) item.handle?.unsubscribe();
        };
    }

    /** Returns false while the connection is down; callers repeat important messages. */
    function publish(destination, body) {
        if (!client?.connected) return false;
        client.publish({ destination, body: JSON.stringify(body) });
        return true;
    }

    function disconnect() {
        subscriptions.clear();
        client?.deactivate();
        client = null;
    }

    return {
        connect, subscribe, publish, disconnect,
        isConnected: () => Boolean(client?.connected),
        onReconnect: listener => reconnectListeners.add(listener)
    };
};
