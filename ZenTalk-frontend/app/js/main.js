import { h, iconButton, setIcon, face, toast } from "./ui.js";
import { me, onStore, person } from "./store.js";
import { listen, minimise, busy } from "./calls.js";
import { onChat } from "./chat.js";
import { messagesPage, unread } from "./messages.js";
import { homePage, lobbyPage, historyPage } from "./pages.js";
import { castPage, aiCallPage, aiChatPage } from "./ai.js";
import { settingsPage, profilePage, logout } from "./settings.js";
import { pop } from "./sound.js";
import { ProfileAPI } from "../../auth-frontend/assets/js/api.js";

const routes = {
    home: ["Home", () => homePage()], audio: ["Voice call", () => lobbyPage("audio")], video: ["Video call", () => lobbyPage("video")],
    ai: ["AI calls", id => id ? aiCallPage(id) : castPage()], chat: ["AI chat", id => aiChatPage(id)],
    messages: ["Messages", id => messagesPage(id)], history: ["History", () => historyPage()], settings: ["Settings", () => settingsPage()], profile: ["Profile", () => profilePage({ onSaved: drawMe })]
};
const groups = [
    ["", [["home", "house", "Home"]]],
    ["People", [["audio", "phone", "Voice call"], ["video", "video", "Video call"], ["messages", "message-circle", "Messages"], ["history", "history", "History"]]],
    ["AI", [["ai", "sparkles", "AI calls"], ["chat", "bot", "AI chat"]]]
];
const main = document.getElementById("page"), side = document.getElementById("side"), top = document.getElementById("top"), tabs = document.getElementById("tabs");

const item = ([id, iconName, label]) => h("a", { href: `#/${id}`, "data-nav": id, "data-ink": "", title: label, icon: iconName }, h("span", {}, label), id === "messages" && h("b", { class: "count", hidden: true }));
const profileLink = h("a", { href: "#/profile", class: "me", "data-nav": "profile", "data-ink": "" });
const fold = iconButton("panel-left-close", "Make the menu small", () => {
    const small = document.body.classList.toggle("side-small");
    localStorage.setItem("zentalk_side", small ? "small" : "");
    label();
});
const label = () => { const small = document.body.classList.contains("side-small"); setIcon(fold, small ? "panel-left-open" : "panel-left-close"); fold.title = small ? "Make the menu wide" : "Make the menu small"; fold.setAttribute("aria-label", fold.title); };
const themeButton = h("button", { type: "button", class: "theme-toggle", "data-ink": "", onClick: () => window.ZenTheme.toggle() }, h("i"), h("i"));

side.append(
    h("div", { class: "side-top" }, h("a", { href: "#/home", class: "logo", "aria-label": "ZenTalk home" }, h("span", { class: "logo-badge" }, "Z"), h("zen-mark")), fold),
    h("nav", { "aria-label": "Main" }, groups.map(([title, items]) => h("div", { class: "group" }, title && h("h2", {}, title), items.map(item)))),
    h("div", { class: "side-end" }, item(["settings", "settings", "Settings"]), h("button", { type: "button", "data-ink": "", title: "Log out", icon: "log-out", onClick: () => logout() }, h("span", {}, "Log out")), profileLink));
top.append(iconButton("menu", "Open the menu", () => document.body.classList.add("side-open"), { class: "round only-narrow" }), h("zen-mark", { class: "only-narrow" }), h("span", { class: "grow" }), themeButton, h("a", { href: "#/profile", class: "top-me", "aria-label": "Your profile" }));
tabs.append(...[["home", "house", "Home"], ["audio", "phone", "Voice"], ["video", "video", "Video"], ["ai", "sparkles", "AI"], ["messages", "message-circle", "Messages"]].map(item));
document.getElementById("side-cover").addEventListener("click", () => document.body.classList.remove("side-open"));
addEventListener("keydown", event => { if (event.key === "Escape") document.body.classList.remove("side-open"); });

function drawMe() {
    const user = me.user, who = { userId: user.userId, name: user.name || "You", photo: user.profilePhotoUrl };
    profileLink.replaceChildren(face(who), h("span", {}, h("strong", {}, who.name), h("small", {}, "View profile")));
    top.querySelector(".top-me").replaceChildren(face(who));
}
function drawTheme() {
    const { pair, side: active } = window.ZenTheme.look();
    const [a, b] = themeButton.children;
    a.dataset.theme = "maroon";
    b.dataset.theme = pair;
    themeButton.dataset.on = active === "maroon" ? "a" : "b";
    themeButton.title = `Switch to ${active === "maroon" ? (pair === "white" ? "white" : "midnight blue") : "maroon"}`;
    themeButton.setAttribute("aria-label", themeButton.title);
    document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.body).getPropertyValue("--bg");
}
async function drawCount() {
    const total = Object.values(await unread()).reduce((a, b) => a + b, 0);
    document.querySelectorAll('[data-nav="messages"] .count').forEach(b => { b.hidden = !total; b.textContent = total; });
}

let page = null;
function go() {
    const [name, id] = location.hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent);
    const [title, open] = routes[name] || routes.home, key = routes[name] ? name : "home";
    if (key === "ai" && id && busy()) { toast("Finish your call first, then call an AI character."); location.hash = "#/ai"; return; }
    page?.destroy?.();
    page = open(id);
    document.title = `${title} | ZenTalk`;
    document.body.classList.toggle("bare", Boolean(page.bare));
    document.body.classList.remove("side-open");
    main.classList.toggle("flush", Boolean(page.flush));
    main.replaceChildren(page.el);
    main.scrollTop = 0;
    document.querySelectorAll("[data-nav]").forEach(a => a.dataset.nav === key ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
    if (busy()) minimise(true);
}

function start() {
    if (!window.ZENTALK.requireLogin()) return;
    document.body.classList.toggle("side-small", localStorage.getItem("zentalk_side") === "small");
    label();
    drawMe();
    drawTheme();
    window.ZenTheme.onChange(drawTheme);
    ["audio_current_call", "zentalk_theme", "aiTheme"].forEach(k => localStorage.removeItem(k));
    addEventListener("hashchange", go);
    addEventListener("pagehide", () => page?.destroy?.());
    onStore(what => { if (what === "messages") drawCount(); });
    onChat((what, peer, message) => {
        if (what !== "message") return;
        const open = document.querySelector(".conversation .talk")?.getAttribute("aria-label") === `Messages with ${person(peer).name}`;
        if (!open || document.hidden) { pop(); toast(`${message.name}: ${message.text || "sent you a file"}`); }
    });
    go();
    drawCount();
    listen();
}
/* The user id is needed for everything that is stored, so make sure it is known. */
if (me.id) {
    start();
    ProfileAPI.get().then(p => { localStorage.setItem("zentalk_user", JSON.stringify(p)); drawMe(); }).catch(error => { if (error.status === 401 || error.status === 404) window.ZENTALK.logoutLocally(); else toast(error.message); });
} else if (window.ZENTALK.requireLogin()) {
    ProfileAPI.get().then(p => { localStorage.setItem("zentalk_user", JSON.stringify(p)); start(); }).catch(() => window.ZENTALK.logoutLocally());
}
