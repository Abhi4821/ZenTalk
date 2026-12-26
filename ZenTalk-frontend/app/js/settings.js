import { h, face, toast, ask, talkTime } from "./ui.js";
import { me, hidden, person } from "./store.js";
import { ProfileAPI, AccountAPI, AuthAPI } from "../../auth-frontend/assets/js/api.js";
import { loadCountries, loadStates, loadCities } from "../../auth-frontend/assets/js/location.js";

const colours = { maroon: "Maroon", white: "White", midnight: "Midnight blue" };
const field = (label, input) => { input.id ||= `f-${label.toLowerCase().replace(/\W+/g, "-")}`; return h("div", { class: "field" }, h("label", { for: input.id }, label), input); };
const block = (title, text, ...content) => h("section", { class: "block" }, h("div", { class: "block-title" }, h("h2", {}, title), text && h("p", { class: "soft" }, text)), h("div", { class: "block-body" }, ...content));

export function settingsPage() {
    const el = h("div", { class: "page settings" });
    function draw() {
        const look = window.ZenTheme.look();
        const pair = (id, name) => h("button", { type: "button", class: "pair-choice", "data-ink": "", "aria-pressed": String(look.pair === id), onClick: () => window.ZenTheme.set({ pair: id }) },
            h("span", { class: "swatches" }, h("i", { "data-theme": "maroon" }, "Z"), h("i", { "data-theme": id }, "Z")), h("strong", {}, `Maroon and ${name}`));
        const callColour = (id, name) => h("button", { type: "button", "data-ink": "", "aria-pressed": String(look.call === id), onClick: () => window.ZenTheme.set({ call: id }) }, id !== "app" && h("i", { class: "dot", "data-theme": id }), name);
        const sound = localStorage.getItem("zentalk_sound") !== "off", list = hidden.list();
        const notify = window.Notification;
        el.replaceChildren(h("h1", {}, "Settings"),
            block("App colours", "Choose two colours. The button at the top of the app switches between them.", h("div", { class: "pairs" }, pair("white", "white"), pair("midnight", "midnight blue"))),
            block("Call screen colour", "Used for voice and video calls.", h("div", { class: "tabs" }, callColour("app", "Same as app"), Object.entries(colours).map(([id, name]) => callColour(id, name)))),
            block("Calls", "", h("label", { class: "switch" }, h("input", { type: "checkbox", checked: sound, onChange: event => localStorage.setItem("zentalk_sound", event.target.checked ? "on" : "off") }), h("span", {}, "Ringing sound")),
                notify && h("label", { class: "switch" }, h("input", { type: "checkbox", checked: notify.permission === "granted", disabled: notify.permission !== "default", onChange: async () => { if (await notify.requestPermission() !== "granted") toast("Notifications stay off. You can allow them in the browser."); draw(); } }),
                    h("span", {}, notify.permission === "denied" ? "Call notifications are blocked in the browser" : "Notify me about calls when ZenTalk is in the background"))),
            block("Hidden people", "They do not appear in your lists and cannot call you on this browser.", list.length ? list.map(id => h("div", { class: "hidden-row" }, face(person(id)), h("strong", {}, person(id).name),
                h("button", { type: "button", class: "btn quiet", onClick: () => { hidden.remove(id); draw(); } }, "Show again"))) : h("p", { class: "soft" }, "Nobody is hidden.")));
    }
    const off = window.ZenTheme.onChange(draw);
    draw();
    return { el, destroy: off };
}

export function profilePage({ onSaved }) {
    const el = h("div", { class: "page profile" }, h("h1", {}, "Profile"), h("p", { class: "soft" }, "Loading"));
    const fill = profile => { localStorage.setItem("zentalk_user", JSON.stringify(profile)); onSaved(); draw(profile); };
    const guard = async (button, work) => { button.disabled = true; try { await work(); } catch (error) { toast(error.message); } finally { button.disabled = false; } };

    function draw(p) {
        const name = h("input", { class: "input", maxlength: "100", value: p.name }), gender = h("select", { class: "input" }, [["MALE", "Male"], ["FEMALE", "Female"], ["TRANS", "Transgender"], ["OTHER", "Other"]].map(([v, t]) => h("option", { value: v, selected: v === p.gender }, t)));
        name.value = p.name;
        const country = h("select", { class: "input" }), state = h("select", { class: "input" }), city = h("select", { class: "input" });
        (async () => {
            await loadCountries(country); country.value = p.country?.id ?? "";
            if (country.value) await loadStates(country.value, state); state.value = p.state?.id ?? "";
            if (state.value) await loadCities(state.value, city); city.value = p.city?.id ?? "";
        })().catch(error => toast(error.message));
        country.onchange = () => { state.replaceChildren(); city.replaceChildren(); if (country.value) loadStates(country.value, state).catch(e => toast(e.message)); };
        state.onchange = () => { city.replaceChildren(); if (state.value) loadCities(state.value, city).catch(e => toast(e.message)); };

        const file = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp", hidden: true });
        const photoButton = h("button", { type: "button", class: "btn", icon: "camera", onClick: () => file.click() }, p.profilePhotoUrl ? "Change photo" : "Add a photo");
        file.onchange = () => file.files[0] && guard(photoButton, async () => { fill(await ProfileAPI.photo(file.files[0])); toast("Photo saved"); });
        const saveButton = h("button", { type: "submit", class: "btn" }, "Save changes");
        const form = h("form", { class: "profile-form", onSubmit: event => {
            event.preventDefault();
            if (!name.value.trim() || !country.value || !state.value || !city.value) return toast("Please fill in name, country, state and city.");
            guard(saveButton, async () => { fill(await ProfileAPI.update({ name: name.value.trim(), gender: gender.value, countryId: +country.value, stateId: +state.value, cityId: +city.value })); toast("Changes saved"); });
        } }, field("Full name", name), field("Gender", gender), field("Country", country), field("State", state), field("City", city), saveButton);

        const code = h("input", { class: "input", inputmode: "numeric", maxlength: "6", autocomplete: "one-time-code" }), confirm = h("div", { class: "delete-step", hidden: true }, field("Code from your email", code),
            h("button", { type: "button", class: "btn bad", onClick: event => guard(event.currentTarget, async () => {
                if (!/^\d{6}$/.test(code.value)) return toast("Please enter the 6-digit code.");
                if (!await ask("Delete your account?", "Your profile and call records are removed for good.", [{ label: "Delete account", value: "yes", bad: true }])) return;
                await AccountAPI.verifyDeleteOtp(p.email, code.value);
                await AccountAPI.delete();
                window.ZENTALK.logoutLocally();
            }) }, "Delete account"));

        el.replaceChildren(
            h("section", { class: "profile-top" }, face({ userId: p.userId, name: p.name, photo: p.profilePhotoUrl }, "face profile-face"),
                h("div", {}, h("h1", {}, p.name), h("p", { class: "soft" }, p.email), h("p", {}, talkTime(p.communicationSeconds)), photoButton, file)),
            block("Your details", "Other people see your name, photo, state and country.", form),
            block("Log out", "Your chats stay in this browser.", h("button", { type: "button", class: "btn quiet", icon: "log-out", onClick: logout }, "Log out")),
            block("Delete account", "We send a code to your email first.", h("button", { type: "button", class: "btn bad", onClick: event => guard(event.currentTarget, async () => { await AccountAPI.sendDeleteOtp(); confirm.hidden = false; code.focus(); toast("Code sent. Please check your email."); }) }, "Send code"), confirm));
    }
    ProfileAPI.get().then(fill).catch(error => el.replaceChildren(h("h1", {}, "Profile"), h("p", {}, error.message), h("button", { type: "button", class: "btn", onClick: () => location.reload() }, "Try again")));
    return { el };
}

export async function logout() {
    await AuthAPI.logout().catch(() => { });
    window.ZENTALK.logoutLocally();
}
