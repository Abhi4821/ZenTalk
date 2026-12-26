"use strict";

/*
 * Colours. Settings chooses the pair (maroon + white, or maroon + midnight);
 * the button on the top bar switches between the two colours of that pair.
 */
window.ZenTheme = (() => {
    const KEY = "zentalk_look";
    const listeners = new Set();
    let look = { pair: "white", side: "pair", call: "app" };
    const read = () => {
        try { look = { ...look, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { /* defaults */ }
    };
    const current = () => (look.side === "maroon" ? "maroon" : look.pair);
    function apply() {
        document.documentElement.dataset.theme = current();
        listeners.forEach(listener => listener(current(), look));
    }
    function set(change) {
        look = { ...look, ...change };
        try { localStorage.setItem(KEY, JSON.stringify(look)); } catch { /* only for this visit */ }
        apply();
    }
    read();
    apply();
    addEventListener("storage", event => { if (event.key === KEY) { read(); apply(); } });

    // Ink effect for everything that can be pressed.
    addEventListener("pointerdown", event => {
        const target = event.target.closest?.(".btn, [data-ink]");
        if (!target || target.disabled) return;
        const box = target.getBoundingClientRect();
        const size = 2.2 * Math.max(box.width, box.height);
        const drop = document.createElement("span");
        drop.className = "ink-drop";
        drop.style.cssText = `width:${size}px;height:${size}px;left:${event.clientX - box.left - size / 2}px;top:${event.clientY - box.top - size / 2}px`;
        drop.addEventListener("animationend", () => drop.remove());
        target.append(drop);
    });

    customElements.define("zen-mark", class extends HTMLElement {
        connectedCallback() {
            if (this.childElementCount) return;
            this.setAttribute("role", "img");
            this.setAttribute("aria-label", "ZenTalk");
            [..."ZenTalk"].forEach((letter, i) => {
                const span = document.createElement("span");
                span.textContent = letter;
                span.style.setProperty("--i", i);
                if (i < 3) span.className = "z";
                this.append(span);
            });
        }
    });

    return {
        current, set, look: () => ({ ...look }),
        toggle: () => set({ side: look.side === "maroon" ? "pair" : "maroon" }),
        callTheme: () => (look.call === "app" ? current() : look.call),
        onChange: listener => { listeners.add(listener); return () => listeners.delete(listener); }
    };
})();
