import { icon } from "./icons.js";

/** Small element builder. Text is always set as text, never as HTML. */
export function h(tag, props = {}, ...children) {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(props || {})) {
        if (value == null || value === false) continue;
        if (key.startsWith("on")) el.addEventListener(key.slice(2).toLowerCase(), value);
        else if (key === "class") el.className = value;
        else if (key === "style" && typeof value === "object") {
            for (const [name, v] of Object.entries(value)) el.style.setProperty(name, v);
        } else if (key === "icon") el.insertAdjacentHTML("afterbegin", icon(value));
        else if (key in el && !["list", "form", "role"].includes(key) && typeof value !== "string") el[key] = value;
        else el.setAttribute(key, value === true ? "" : value);
    }
    el.append(...children.flat(3).filter(child => child != null && child !== false));
    return el;
}

export const iconButton = (name, label, onClick, props = {}) =>
    h("button", { type: "button", class: "round", "aria-label": label, title: label, "data-ink": "", icon: name, onClick, ...props });

export const setIcon = (el, name) => { el.querySelector(".icon")?.remove(); el.insertAdjacentHTML("afterbegin", icon(name)); };

let toastTimer;
export function toast(text) {
    const box = document.getElementById("toast");
    box.textContent = text;
    box.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => box.classList.remove("show"), 4200);
}

/** choices: [{label, value, bad}]. Resolves with the chosen value, or null. */
export function ask(title, text, choices) {
    return new Promise(resolve => {
        const dialog = h("dialog", { class: "ask", onClose: () => { resolve(dialog.returnValue || null); dialog.remove(); } },
            h("h2", {}, title), text && h("p", { class: "soft" }, text),
            h("div", { class: "ask-choices" },
                choices.map(c => h("button", { type: "button", class: `btn ${c.bad ? "bad" : c.main ? "" : "quiet"}`, onClick: () => dialog.close(c.value) }, c.label)),
                h("button", { type: "button", class: "btn quiet", onClick: () => dialog.close("") }, "Cancel")));
        dialog.addEventListener("click", event => { if (event.target === dialog) dialog.close(""); });
        document.body.append(dialog);
        dialog.showModal();
    });
}

/** Menu next to a button. items: [{icon, label, run, bad}] */
export function menu(anchor, items) {
    document.querySelector(".menu")?.remove();
    const box = h("div", { class: "menu", role: "menu" }, items.filter(Boolean).map(item =>
        h("button", { type: "button", role: "menuitem", class: item.bad ? "bad" : "", icon: item.icon, onClick: () => { close(); item.run(); } }, item.label)));
    const close = () => { box.remove(); removeEventListener("pointerdown", outside, true); removeEventListener("keydown", key, true); };
    const outside = event => { if (!box.contains(event.target)) close(); };
    const key = event => { if (event.key === "Escape") { event.stopPropagation(); close(); anchor.focus?.(); } };
    document.body.append(box);
    const a = anchor.getBoundingClientRect(), b = box.getBoundingClientRect();
    box.style.left = `${Math.max(8, Math.min(a.right - b.width, innerWidth - b.width - 8))}px`;
    box.style.top = `${a.bottom + b.height + 10 < innerHeight ? a.bottom + 6 : Math.max(8, a.top - b.height - 6)}px`;
    addEventListener("pointerdown", outside, true);
    addEventListener("keydown", key, true);
    box.querySelector("button")?.focus();
}

const hue = id => [...String(id)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 7);

/** Photo, or the first letter on a colour that always belongs to the same person. */
export function face(person, className = "face") {
    const name = person?.name || "?";
    const el = h("span", { class: className, style: { "--hue": hue(person?.userId || name) } },
        h("span", { class: "initial", "aria-hidden": "true" }, [...name][0]?.toUpperCase() || "?"));
    if (person?.photo) {
        const img = h("img", { alt: "", loading: "lazy", draggable: "false" });
        img.onerror = () => img.remove();
        img.src = window.ZENTALK.photo(person.photo);
        el.append(img);
    }
    return el;
}

export const clock = time => new Date(time).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

export function day(time) {
    const date = new Date(time), now = new Date();
    const days = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(date).setHours(0, 0, 0, 0)) / 864e5);
    if (days === 0) return "Today";
    if (days === 1) return "Yesterday";
    if (days < 7) return date.toLocaleDateString([], { weekday: "long" });
    return date.toLocaleDateString([], { day: "numeric", month: "short", year: date.getFullYear() === now.getFullYear() ? undefined : "numeric" });
}

export function duration(seconds) {
    const s = Math.max(0, Math.floor(seconds)), two = n => String(n).padStart(2, "0");
    return (s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}` : `${Math.floor(s / 60)}`) + `:${two(s % 60)}`;
}

export const talkTime = seconds => {
    const m = Math.floor((seconds || 0) / 60);
    return m < 1 ? "New here" : m < 60 ? `${m} min talked` : `${Math.floor(m / 60)} h ${m % 60} min talked`;
};

export const fileSize = bytes => bytes < 1024 ? `${bytes} B` : bytes < 1048576 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1048576).toFixed(1)} MB`;

export const empty = (iconName, title, text, action) =>
    h("div", { class: "empty" }, h("span", { class: "empty-icon", icon: iconName }), h("h2", {}, title), h("p", { class: "soft" }, text), action);
