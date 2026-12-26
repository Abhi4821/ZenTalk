/*
 * The five AI characters: drawn as SVG, with joints for head, arms, eyes and mouth.
 * Coordinates: 600 x 1200, feet at 1165, head centre at 300,170. Everything is original artwork.
 */
export const cast = [
    { id: "maya", name: "Maya", role: "English teacher", colour: "#1f7a6b", female: true, scene: "library", says: "Improve your English with me." },
    { id: "riya", name: "Riya", role: "Modern city girl", colour: "#c23b74", female: true, scene: "city", says: "Let's chat about your day." },
    { id: "ramu", name: "Ramu Kaka", role: "Old farmer", colour: "#b5761c", female: false, scene: "field", says: "Stories of soil, seasons and hard work." },
    { id: "dadi", name: "Dadi", role: "Grandmother from old times", colour: "#8a4a2b", female: true, scene: "courtyard", says: "Come, listen to an old story." },
    { id: "leo", name: "Leo", role: "Traveller from abroad", colour: "#2d6ea8", female: false, scene: "train", says: "Tell me about your country." }
];
let serial = 0;

const shade = (hex, k) => "#" + [1, 3, 5].map(i => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k))).toString(16).padStart(2, "0")).join("");

/* ---------- Looks ---------- */
const looks = {
    maya: { skin: "#c98d63", hair: "#231512", iris: "#4a2a17", lip: "#b2484d", sleeve: "#1f6f63", shoulder: 88, cuff: "#f6efe4", brow: 3.4, lash: true },
    riya: { skin: "#d9a077", hair: "#1c1420", iris: "#5b3418", lip: "#c4475f", sleeve: "#f0b64a", shoulder: 90, cuff: "#d99a2b", brow: 3.6, lash: true, wideSleeve: 7 },
    ramu: { skin: "#8d5a38", hair: "#eee9e2", iris: "#2f1c10", lip: "#7a4334", sleeve: "#f3ecdd", shoulder: 98, brow: 6, old: true, wideSleeve: 6 },
    dadi: { skin: "#c1885f", hair: "#e6e3e0", iris: "#3a2415", lip: "#a4524c", sleeve: "#8c2f39", shoulder: 88, brow: 3.4, old: true, short: true },
    leo: { skin: "#f0c3a0", hair: "#9a6233", iris: "#3f7d6a", lip: "#c07265", sleeve: "#3c5f86", shoulder: 108, brow: 5.2, stubble: true, wideSleeve: 5 }
};

/* ---------- Clothes and hair: [behind the body, legs, body, over the head] ---------- */
const wear = {
    maya: k => ({
        behind: `<path d="M222 150C214 60 386 60 378 150c8 60 30 110 20 200-10 60-52 66-98 66s-88-6-98-66c-10-90 12-140 20-200z" fill="url(#${k}hair)"/>`,
        legs: `<path d="M222 580c-6 200 4 380 14 545h52c4-160 8-330 12-470 4 140 8 310 12 470h52c10-165 20-345 14-545z" fill="url(#${k}dark)"/><path d="M300 655v470M262 640c-2 160 0 320 2 480M338 640c2 160 0 320-2 480" stroke="#000" stroke-opacity=".18" stroke-width="2.5" fill="none"/>
            <path d="M232 1122h58l4 30c0 8-4 12-10 12h-54c-8 0-10-8-6-16zM368 1122h-58l-4 30c0 8 4 12 10 12h54c8 0 10-8 6-16z" fill="#20161a"/>`,
        body: `<path d="M262 262c12 22 64 22 76 0l24 20-12 330H250l-12-330z" fill="#f6efe4"/><path d="M280 278l20 34 20-34" fill="none" stroke="#d9cbb5" stroke-width="3"/><path d="M300 312v270" stroke="#d9cbb5" stroke-width="2.5"/>
            <path d="M262 262c-30 10-52 16-62 32-8 100 14 160 22 214-4 50-10 86-10 116 26 14 60 14 78 6 6-90 8-190 4-268z" fill="url(#${k}coat)"/><path d="M338 262c30 10 52 16 62 32 8 100-14 160-22 214 4 50 10 86 10 116-26 14-60 14-78 6-6-90-8-190-4-268z" fill="url(#${k}coat)"/>
            <path d="M262 262l-24 34 22 20-14 16 48 86 2-56zM338 262l24 34-22 20 14 16-48 86-2-56z" fill="#174f47"/><circle cx="292" cy="470" r="4.5" fill="#e2c27a"/><circle cx="291" cy="520" r="4.5" fill="#e2c27a"/><path d="M226 560h42M332 560h42" stroke="#123f39" stroke-width="4" stroke-linecap="round"/>
            <path d="M270 272c10 34 50 34 60 0" fill="none" stroke="#e2c27a" stroke-width="2.4"/><circle cx="300" cy="300" r="5" fill="#e2c27a"/>`,
        hair: `<path d="M-62 22C-78-36-56-98 4-98S80-40 64 26c-2-34-12-58-28-74-22 14-52 20-78 14-14 16-18 34-20 56z" fill="url(#${k}hair)"/><path d="M-40-36C-20-28 12-34 34-50M-50-60c20-22 56-32 84-14" stroke="#fff" stroke-opacity=".12" stroke-width="4" fill="none" stroke-linecap="round"/>
            <path d="M-60 14c-10 50-20 92-8 140 14-30 14-90 16-124zM62 14c10 50 22 92 8 140-14-30-14-90-14-124z" fill="url(#${k}hair)"/>
            <circle cx="0" cy="-30" r="3.6" fill="#8f1535"/><circle cx="-56" cy="34" r="4" fill="#e2c27a"/><circle cx="56" cy="34" r="4" fill="#e2c27a"/>`
    }),
    riya: k => ({
        behind: `<path d="M224 160c-10-98 162-98 152 0 6 30 14 66 4 92-26 14-134 14-160 0-10-26-2-62 4-92z" fill="url(#${k}hair)"/><path d="M221 206c-5 18-5 36-1 46 12 6 26 9 42 10-8-16-24-34-41-56zM379 206c5 18 5 36 1 46-12 6-26 9-42 10 8-16 24-34 41-56z" fill="#d6477f"/>`,
        legs: `<path d="M220 585c-14 170-14 380-8 535h78c2-150 6-310 10-450 4 140 8 300 10 450h78c6-155 6-365-8-535z" fill="url(#${k}jean)"/><path d="M212 760h62v74h-64zM388 760h-62v74h64z" fill="#000" fill-opacity=".12"/><path d="M214 1100h76M386 1100h-76M300 610v60" stroke="#fff" stroke-opacity=".28" stroke-width="3" stroke-dasharray="7 5"/>
            <path d="M214 1118h78v38c0 6-4 10-10 10h-74c-12 0-14-14-6-24zM386 1118h-78v38c0 6 4 10 10 10h74c12 0 14-14 6-24z" fill="#fdfcfa"/><path d="M203 1156h89M397 1156h-89" stroke="#d6477f" stroke-width="7"/><path d="M232 1128l36 8M232 1138l36 6M368 1128l-36 8M368 1138l-36 6" stroke="#b9b4bd" stroke-width="3"/>`,
        body: `<path d="M258 264c16 20 68 20 84 0l26 20-6 316H238l-6-316z" fill="#fbfafc"/><path d="M262 418c18-22 58-22 76 0-4 36-34 46-38 60-4-14-34-24-38-60z" fill="#d6477f"/><path d="M236 588h128v18H236z" fill="#201c2e"/><rect x="288" y="586" width="24" height="22" rx="4" fill="#d9d4e4"/>
            <path d="M258 262c-34 10-62 14-72 36-6 110 2 200 8 282 16 10 48 12 66 6 4-110 4-220-2-324z" fill="url(#${k}coat)"/><path d="M342 262c34 10 62 14 72 36 6 110-2 200-8 282-16 10-48 12-66 6-4-110-4-220 2-324z" fill="url(#${k}coat)"/>
            <path d="M204 400h44v52h-44zM396 400h-44v52h44z" fill="#000" fill-opacity=".1"/><path d="M194 566c20 8 46 9 66 5M406 566c-20 8-46 9-66 5" stroke="#b5781a" stroke-width="13" fill="none"/>
            <path d="M246 268c-6 40 20 62 54 62s60-22 54-62" fill="none" stroke="#2b2740" stroke-width="9"/><rect x="232" y="256" width="26" height="44" rx="12" fill="#d6477f"/><rect x="342" y="256" width="26" height="44" rx="12" fill="#d6477f"/>`,
        hair: `<path d="M-66 54C-86-30-62-98 2-98s88 68 64 152c-6-10-10-26-10-48-2-18-8-32-16-42-10-6-20-16-26-28-14 24-40 36-60 40-10 14-12 50-20 78z" fill="url(#${k}hair)"/><path d="M14-64c-14 24-40 36-60 40-4 6-6 14-8 24 26-6 56-24 68-64z" fill="#d6477f" fill-opacity=".85"/><path d="M-44-66c18-18 56-24 80-6" stroke="#fff" stroke-opacity=".16" stroke-width="4" fill="none" stroke-linecap="round"/>
            <circle cx="-57" cy="36" r="6.5" fill="none" stroke="#e7e3ee" stroke-width="3"/><circle cx="57" cy="36" r="6.5" fill="none" stroke="#e7e3ee" stroke-width="3"/>`
    }),
    ramu: k => ({
        behind: "",
        legs: `<path d="M222 700c-20 130-24 260-6 330 20 14 56 12 74-4 6-60 8-140 10-200 2 60 4 140 10 200 18 16 54 18 74 4 18-70 14-200-6-330z" fill="url(#${k}white)"/><path d="M240 730c-6 100-8 200 0 290M268 720c2 110 0 210-2 300M332 720c-2 110 0 210 2 300M360 730c6 100 8 200 0 290M300 720c-10 60-10 90 0 116" stroke="#b9ac92" stroke-width="3" fill="none"/>
            <path d="M238 1026h38l-4 100h-30zM362 1026h-38l4 100h30z" fill="url(#${k}skin)"/><path d="M232 1122h48c4 14 6 28 2 38h-66c-4-14 6-28 16-38zM368 1122h-48c-4 14-6 28-2 38h66c4-14-6-28-16-38z" fill="#6b4122"/><path d="M226 1140l50-8M374 1140l-50-8" stroke="#3f2513" stroke-width="7"/>`,
        body: `<path d="M262 262c-34 8-62 16-74 36 0 150 6 310 14 436 60 24 136 24 196 0 8-126 14-286 14-436-12-20-40-28-74-36-12 16-64 16-76 0z" fill="url(#${k}white)"/><path d="M284 274l16 26 16-26M300 300v110" stroke="#b9ac92" stroke-width="3.5" fill="none"/><circle cx="300" cy="328" r="4" fill="#8a7a5b"/><circle cx="300" cy="360" r="4" fill="#8a7a5b"/><circle cx="300" cy="392" r="4" fill="#8a7a5b"/>
            <path d="M232 520c-4 70-2 140 4 210M368 520c4 70 2 140-4 210M300 430c-3 100-3 200 0 316" stroke="#b9ac92" stroke-opacity=".7" stroke-width="3" fill="none"/>
            <path d="M246 262c-16 10-34 14-46 26 4 110 6 200 4 300 20 6 34 6 48 0 6-110 6-210 2-316zM354 262c16 10 34 14 46 26-4 80-6 130-4 200-20 6-34 6-48 0-6-70-6-130-2-216z" fill="#b4352b"/><path d="M204 540h50M204 556h50M204 572h50M348 446h48M348 460h48M348 474h48" stroke="#f0c14f" stroke-width="5"/><path d="M206 588v18M218 590v18M230 590v18M242 589v18M352 488v18M364 489v18M376 489v18M388 488v18" stroke="#b4352b" stroke-width="3"/>`,
        hair: `<path d="M-59-6c-3 16-3 30 2 40 5-8 7-22 8-40zM59-6c3 16 3 30-2 40-5-8-7-22-8-40z" fill="#eee9e2"/><path d="M-72-18C-96-84-46-118 4-116s98 38 72 98C50-40-46-42-72-18z" fill="url(#${k}turban)"/><path d="M-72-20C-40-64 36-92 74-62M-78-46C-40-84 30-112 58-92M-62-22C-10-54 50-60 78-34M-60-84c30-24 70-32 96-24" stroke="#8f3a12" stroke-width="4" fill="none"/><path d="M62-30c26 20 34 60 26 108-12-6-18-30-22-50-2-22-6-40-14-50z" fill="#d9641f"/><path d="M70-4c10 26 12 48 12 70" stroke="#8f3a12" stroke-width="3" fill="none"/>`,
        lip: `<path d="M0-13c-10-7-26-6-38 3-9 7-17 7-22 3 3 13 17 17 29 13 13-4 21-9 31-10 10 1 18 6 31 10 12 4 26 0 29-13-5 4-13 4-22-3-12-9-28-10-38-3z" fill="#f4f0ea" stroke="#d2cabd" stroke-width="1.5"/>`
    }),
    dadi: k => ({
        behind: `<path d="M214 170C200 50 400 50 386 170c10 60 40 90 40 160 0 110-6 250-34 380-20 20-60 26-92 26s-72-6-92-26c-28-130-34-270-34-380 0-70 30-100 40-160z" fill="url(#${k}sariback)"/>`,
        legs: `<path d="M212 560c-22 180-34 390-38 566 80 24 172 24 252 0-4-176-16-386-38-566z" fill="url(#${k}sari)"/><path d="M260 600c-10 170-18 360-20 536M284 600c-4 170-8 360-8 542M308 600c2 170 4 360 6 542M332 600c8 170 16 360 20 536" stroke="#4d121f" stroke-opacity=".55" stroke-width="3.5" fill="none"/><path d="M175 1092c80 24 170 24 250 0l1 36c-80 24-172 24-252 0z" fill="#d9a43b"/><path d="M175 1104c80 24 170 24 250 0" stroke="#7a1f2b" stroke-width="4" stroke-dasharray="4 9" fill="none"/><path d="M232 1140h50v18c0 6-60 8-62 0zM368 1140h-50v18c0 6 60 8 62 0z" fill="url(#${k}skin)"/>`,
        body: `<path d="M262 262c-30 10-54 16-62 34-2 100 8 200 12 290h176c4-90 14-190 12-290-8-18-32-24-62-34-12 16-64 16-76 0z" fill="#8c2f39"/><path d="M212 520c60 20 116 20 176 0l4 66c-60 20-124 20-184 0z" fill="url(#${k}sari)"/>
            <path d="M206 578C250 470 312 350 330 262c40 8 66 20 72 40-20 110-90 220-150 330-20 0-40-20-46-54z" fill="url(#${k}sari)"/><path d="M206 578C250 470 312 350 330 262l15 4C328 356 268 474 218 592z" fill="#d9a43b"/><path d="M252 632c60-110 130-220 150-330l-14-12c-18 100-86 220-150 332z" fill="#d9a43b" fill-opacity=".85"/><path d="M262 540c40-70 84-150 100-230M284 548c36-66 74-134 92-206" stroke="#4d121f" stroke-opacity=".4" stroke-width="3" fill="none"/>
            <path d="M268 268c8 40 56 40 64 0" fill="none" stroke="#e2b84f" stroke-width="4"/><circle cx="300" cy="302" r="8" fill="#e2b84f"/>`,
        hair: `<path d="M-60 16C-72-46-48-94 0-94s72 48 60 110c-4-30-20-52-60-60-40 8-56 30-60 60z" fill="url(#${k}hair)"/><path d="M0-46v-46M-40-28c10-18 22-28 36-34M40-28C30-46 18-56 4-62" stroke="#a9a4a0" stroke-width="2.5" fill="none"/><path d="M0-88v42" stroke="#b3202c" stroke-width="5"/>
            <path d="M-70 130C-96 40-92-108 0-110s96 150 70 240c-6-40-4-80-2-110C70-40 50-88 0-88s-70 48-68 108c2 30 4 70-2 110z" fill="url(#${k}sari)"/><path d="M-66 92C-84 10-76-94 0-94s84 104 66 186" fill="none" stroke="#d9a43b" stroke-width="7"/>
            <circle cx="0" cy="-26" r="6" fill="#b3202c"/><g fill="none" stroke="#6d4a1e" stroke-width="3.2"><circle cx="-24" cy="0" r="19"/><circle cx="24" cy="0" r="19"/><path d="M-5-2q5-4 10 0M-43-2l-15-3M43-2l15-3"/></g><circle cx="-12" cy="24" r="2.8" fill="#e2b84f"/>`
    }),
    leo: k => ({
        behind: `<path d="M206 300c-10 60-10 200 4 270 50 20 130 20 180 0 14-70 14-210 4-270z" fill="#6f4a2a"/>`,
        legs: `<path d="M222 590c-8 180-2 370 6 520h62c2-150 6-300 10-430 4 130 8 280 10 430h62c8-150 14-340 6-520z" fill="url(#${k}jean)"/><path d="M300 612v70M250 640c-4 150-2 310 2 460M350 640c4 150 2 310-2 460" stroke="#000" stroke-opacity=".16" stroke-width="3" fill="none"/>
            <path d="M224 1096h70v60c0 6-4 10-10 10h-66c-10 0-14-12-6-24 8-8 12-24 12-46zM376 1096h-70v60c0 6 4 10 10 10h66c10 0 14-12 6-24-8-8-12-24-12-46z" fill="#7b4b26"/><path d="M212 1158h82M388 1158h-82" stroke="#3d2412" stroke-width="8"/><path d="M240 1108l44 6M238 1122l46 6M360 1108l-44 6M362 1122l-46 6" stroke="#e8d9b8" stroke-width="3"/>`,
        body: `<path d="M256 262c14 24 74 24 88 0l30 22-6 324H232l-6-324z" fill="#f4f3ef"/><path d="M262 270c10 30 66 30 76 0" fill="none" stroke="#cfccc2" stroke-width="4"/><path d="M230 592h140v18H230z" fill="#4a2d18"/><rect x="286" y="589" width="28" height="24" rx="4" fill="#c9a24c"/>
            <path d="M256 260c-40 10-72 18-84 38-2 120 14 210 24 318 20 10 46 10 62 4 8-120 8-240-2-360z" fill="url(#${k}coat)"/><path d="M344 260c40 10 72 18 84 38 2 120-14 210-24 318-20 10-46 10-62 4-8-120-8-240 2-360z" fill="url(#${k}coat)"/><path d="M256 260l-26 20 14 46 24-10zM344 260l26 20-14 46-24-10z" fill="#2f4c6c"/><path d="M206 410h38v46h-38zM394 410h-38v46h38z" fill="#2f4c6c"/>
            <path d="M214 284c-6 100 0 200 14 280M386 284c6 100 0 200-14 280" stroke="#8a5c34" stroke-width="17" fill="none"/><rect x="206" y="420" width="24" height="15" rx="3" fill="#c9a24c"/><rect x="370" y="420" width="24" height="15" rx="3" fill="#c9a24c"/>`,
        hair: `<path d="M-60 6C-84-20-76-60-56-76c4-20 32-30 48-24 18-12 50-6 58 12 24 8 30 40 14 62 2 12 0 22-4 32-4-20-8-32-18-42-14 6-30 6-42-2-14 10-34 10-44 2-10 12-14 24-16 42z" fill="url(#${k}hair)"/><path d="M-50-58c8-12 20-16 30-12M-16-78c12-10 28-8 34 2M28-70c14-4 26 4 28 16M-30-46c10 6 22 4 28-4M10-44c10 8 24 4 30-6" stroke="#5f3a1b" stroke-width="3.6" fill="none" stroke-linecap="round"/>`
    })
};

const gradients = (k, id) => {
    const l = looks[id], g = (name, a, b, dir = 'x1="0" y1="0" x2="1" y2="1"') => `<linearGradient id="${k}${name}" ${dir}><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
    const coat = { maya: ["#268574", "#195b51"], riya: ["#f6c25c", "#dd9a2c"], leo: ["#4a719c", "#304e70"] }[id] || ["#ccc", "#999"];
    return `<radialGradient id="${k}face" cx=".42" cy=".34" r=".78"><stop stop-color="${shade(l.skin, 1.12)}"/><stop offset=".62" stop-color="${l.skin}"/><stop offset="1" stop-color="${shade(l.skin, .8)}"/></radialGradient>`
        + g("skin", shade(l.skin, 1.06), shade(l.skin, .82), 'x1="0" y1="0" x2="1" y2="0"') + g("sleeve", shade(l.sleeve, 1.1), shade(l.sleeve, .8), 'x1="0" y1="0" x2="1" y2="0"')
        + g("hair", shade(l.hair, id === "dadi" ? 1 : 1.7), shade(l.hair, .86)) + g("coat", ...coat) + g("dark", "#3a3742", "#211f28") + g("jean", id === "riya" ? "#6d86b8" : "#3d5273", id === "riya" ? "#475d8c" : "#24344f")
        + g("white", "#fbf6ea", "#dccfb4") + g("turban", "#f08a34", "#c9501a") + g("sari", "#a92f45", "#6d1628") + g("sariback", "#7a1b2f", "#4d0f1d");
};

function arm(k, id, side) {
    const l = looks[id], w = l.wideSleeve || 0, u = 24 + w, e = 18 + w, c = 14 + w;
    const bare = l.short, cloth = `url(#${k}sleeve)`, skin = `url(#${k}skin)`;
    const hands = {
        rest: `<path d="M-11-2C-14 14-15 28-11 42c3 9 9 14 14 14 6 0 9-6 10-14 2-14 2-28-2-44z"/><path d="M-9 6c-7 6-10 16-9 26 1 5 6 5 8 1l6-14z"/>`,
        open: `<path d="M-13-2c-4 14-5 22-3 32l4 34c1 6 7 6 7 0l0-24 2 32c0 6 7 6 7 0l1-32 4 29c1 6 7 5 7-1l-3-31 6 20c2 5 7 3 6-2-3-22-6-38-12-57z"/><path d="M-12 4c-9 4-15 12-19 22-2 5 3 8 7 4l13-10z"/>`,
        point: `<path d="M-12-2c-4 12-4 22 0 30 8 8 18 8 24 0 4-8 4-18 0-30z"/><path d="M-9 20l-1 38c0 6 8 6 8 0l3-34z"/><path d="M-10 6c-8 6-10 14-6 22l12 2z"/>`
    };
    const extra = id === "riya" && side < 0 ? `<rect x="-17" y="128" width="34" height="17" rx="5" fill="#1d1a2a"/>` : id === "dadi" ? `<path d="M-15 124h30M-15 133h30M-14 142h28" stroke="#b3202c" stroke-width="5"/><path d="M-15 129h30M-15 138h30" stroke="#e2b84f" stroke-width="3"/>` : "";
    return `<g transform="translate(${300 + side * (l.shoulder - 6)} 306)${side < 0 ? " scale(-1 1)" : ""}"><g data-j="up${side}">
        ${bare ? `<path d="M-20 0C-22 60-20 110-17 160h34c3-50 5-100 3-160z" fill="${skin}"/><path d="M-24-14c10-10 36-8 44 6 6 30 6 60 4 86-16 6-38 6-52 0-2-30-2-60 4-92z" fill="${cloth}"/><path d="M-27 66c16 6 36 6 51 0v12c-15 6-35 6-51 0z" fill="#d9a43b"/>` : `<path d="M${-u}-8C${-u + 8}-26 ${u - 8}-26 ${u}-4 ${u + 4} 60 ${e + 3} 110 ${e} 164h${-2 * e}C${-e - 3} 110 ${-u - 3} 60 ${-u}-8z" fill="${cloth}"/>`}
        <g transform="translate(0 158)"><g data-j="fore${side}">
            <g transform="translate(0 144)" fill="${skin}" stroke="${shade(l.skin, .66)}" stroke-width="1.4" stroke-linejoin="round"><g data-hand="rest">${hands.rest}</g><g data-hand="open" display="none">${hands.open}</g><g data-hand="point" display="none">${hands.point}</g></g>
            ${bare ? `<path d="M-17-4C-17 50-14 100-11 150h22c3-50 6-100 6-154z" fill="${skin}"/>` : `<path d="M${-e}-6c-2 60 ${e - c} 100 ${e - c} 148h${2 * c}c0-48 ${e - c + 2}-90 ${e - c}-148z" fill="${cloth}"/>${l.cuff ? `<path d="M${-c} 136h${2 * c}v12h${-2 * c}z" fill="${l.cuff}"/>` : ""}`}
            <circle r="${bare ? 17 : e}" fill="${bare ? skin : cloth}"/>${extra}</g></g></g></g>`;
}

function headSvg(k, id, clothes) {
    const l = looks[id], dark = shade(l.skin, .62), eye = side => `<g transform="translate(${side * 24} 0)"><g data-j="lid"><clipPath id="${k}eye${side}"><path d="M-14 2C-9-9 8-10 14 1 8 9-8 9-14 2z"/></clipPath><path d="M-14 2C-9-9 8-10 14 1 8 9-8 9-14 2z" fill="#fffdfa"/>
        <g clip-path="url(#${k}eye${side})"><g data-j="iris"><circle r="7.4" fill="${l.iris}"/><circle r="7.4" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="1.4"/><circle r="3.6" fill="#0c0806"/><circle cx="-2.4" cy="-2.8" r="2.1" fill="#fff"/></g><path d="M-15-3C-8-10 8-11 15-1L15-12h-30z" fill="#000" fill-opacity=".16"/></g>
        <path d="M-15 3C-9-10 8-11 15 1" fill="none" stroke="#1a0f0c" stroke-width="${l.lash ? 3.4 : 2.4}" stroke-linecap="round"/>${l.lash ? `<path d="M${side * 14} 0l${side * 6}-4M${side * 11}-5l${side * 5}-5" stroke="#1a0f0c" stroke-width="2.2" stroke-linecap="round"/>` : ""}</g>
        <path data-j="shut" d="M-14 3C-8 9 8 9 14 3" fill="none" stroke="#1a0f0c" stroke-width="3" stroke-linecap="round" display="none"/>
        <path data-j="brow" d="M-15-20C-7-27 8-27 15-19" ${side < 0 ? 'transform="scale(-1 1)"' : ""} fill="none" stroke="${l.old ? "#d9d3ca" : shade(l.hair, .9)}" stroke-width="${l.brow}" stroke-linecap="round"/></g>`;
    return `<path d="M-58 -2c-12-6-14 8-10 22 3 10 8 14 14 12zM58 -2c12-6 14 8 10 22-3 10-8 14-14 12z" fill="${shade(l.skin, .9)}"/>
        <path d="M-58-20C-62-82 62-82 58-20c1 40-14 72-34 88-14 12-34 12-48 0-20-16-35-48-34-88z" fill="url(#${k}face)"/>
        <ellipse cx="-34" cy="26" rx="13" ry="8" fill="#e0463c" opacity="${l.old ? .1 : .16}"/><ellipse cx="34" cy="26" rx="13" ry="8" fill="#e0463c" opacity="${l.old ? .1 : .16}"/>
        ${l.stubble ? `<path d="M-52 20c4 22 14 38 28 48 14 11 34 11 48 0 14-10 24-26 28-48-8 14-26 11-52 11s-44 3-52-11z" fill="#6f4521" opacity=".2"/>` : ""}
        ${l.old ? `<g fill="none" stroke="${dark}" stroke-width="2" stroke-opacity=".55" stroke-linecap="round"><path d="M-24-46c14-5 34-5 48 0M-20-56c12-4 28-4 40 0M-26 26c-6 8-9 15-9 24M26 26c6 8 9 15 9 24M-42 8l-9-3M-42 13l-9 3M42 8l9-3M42 13l9 3M-34 15c6 5 14 5 19 2M34 15c-6 5-14 5-19 2"/></g>` : ""}
        ${eye(-1)}${eye(1)}
        <path d="M-3 0c-1 10-6 18-9 24 3 6 8 5 12 6 4-1 9 0 12-6" fill="none" stroke="${dark}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M3-8c3 12 4 20 2 28" stroke="#fff" stroke-opacity=".28" stroke-width="4" stroke-linecap="round" fill="none"/>
        <g transform="translate(0 47)"><clipPath id="${k}mouth"><path data-j="inner"/></clipPath><path data-j="lips" fill="${l.lip}"/><path data-j="cave" fill="#3d0d12"/><g clip-path="url(#${k}mouth)"><rect data-j="teeth" x="-20" y="-7" width="40" height="8" rx="3" fill="#fffaf2"/><ellipse data-j="tongue" cx="0" cy="18" rx="11" ry="7" fill="#d0606a"/></g><path data-j="line" fill="none" stroke="${shade(l.lip, .55)}" stroke-width="2.2" stroke-linecap="round"/><path data-j="chin" d="M-9 18q9 5 18 0" fill="none" stroke="${dark}" stroke-opacity=".4" stroke-width="2" stroke-linecap="round"/><g data-j="moustache">${clothes.lip || ""}</g></g>
        ${clothes.hair}`;
}

export function drawing(id, view = "0 0 600 1200") {
    const k = `c${++serial}-`, clothes = wear[id](k), l = looks[id];
    return `<svg class="figure" viewBox="${view}" role="img" aria-label="${cast.find(c => c.id === id).name}" preserveAspectRatio="xMidYMax meet"><defs>${gradients(k, id)}</defs>
        <ellipse cx="300" cy="1166" rx="150" ry="17" fill="#000" opacity=".28"/>
        <g data-j="body">${clothes.legs}<g data-j="torso"><g data-j="mane">${clothes.behind}</g>
            ${id === "ramu" ? `<path d="M452 606L468 1162" stroke="#6d4524" stroke-width="13" stroke-linecap="round"/><path d="M434 612c8-14 24-16 34-8" stroke="#8a5a33" stroke-width="15" stroke-linecap="round" fill="none"/>` : ""}
            <path d="M272 210h56l4 52c-6 26-58 26-64 0z" fill="${shade(l.skin, .84)}"/><path d="M272 236c14 16 42 16 56 0v14c-14 14-42 14-56 0z" fill="#000" opacity=".16"/>
            ${clothes.body}${arm(k, id, -1)}${arm(k, id, 1)}
            <g data-j="head" transform="translate(300 164) scale(1.1)"><g data-j="nod">${headSvg(k, id, clothes)}</g></g></g></g></svg>`;
}

export function portrait(c) {
    const el = document.createElement("span");
    el.className = "portrait";
    el.style.setProperty("--glow", c.colour);
    el.innerHTML = drawing(c.id, "182 40 236 290");
    mouth(el, 0, 0, 0);
    pose(el, { up: 6, fore: 6 }, { up: 6, fore: 6 });
    return el;
}

/* ---------- Joints ---------- */
const part = (el, name) => { el.parts ??= {}; return el.parts[name] ??= [...el.querySelectorAll(`[data-j="${name}"]`)]; };
function mouth(el, open, wide, round) {
    const w = 18 + wide * 4 - round * 7, o = open * 17, top = -5 - round * 1.5, corner = -1.6 + open * 1.5;
    const inner = `M${-w + 3} ${corner}Q0 ${-1 - open * 3} ${w - 3} ${corner}Q0 ${o * 2 + .6} ${-w + 3} ${corner}z`;
    part(el, "lips")[0].setAttribute("d", `M${-w} ${corner}C${-w * .6} ${top} ${-w * .25} ${top - 2} 0 ${top + 1.6}C${w * .25} ${top - 2} ${w * .6} ${top} ${w} ${corner}C${w * .55} ${8 + o * 1.1} ${-w * .55} ${8 + o * 1.1} ${-w} ${corner}z`);
    for (const name of ["inner", "cave"]) part(el, name)[0].setAttribute("d", inner);
    part(el, "line")[0].setAttribute("d", open < .08 ? `M${-w + 2} ${corner}Q0 ${3} ${w - 2} ${corner}` : "");
    part(el, "tongue")[0].setAttribute("cy", 9 + o);
    part(el, "chin")[0].setAttribute("transform", `translate(0 ${o * .7})`);
    part(el, "moustache")[0].setAttribute("transform", `translate(0 ${-open * 2}) scale(${1 + wide * .03 - round * .06} 1)`);
}
function pose(el, left, right) {
    [[-1, left], [1, right]].forEach(([side, p]) => {
        part(el, `up${side}`)[0].setAttribute("transform", `rotate(${-p.up})`);
        part(el, `fore${side}`)[0].setAttribute("transform", `rotate(${-p.fore})`);
    });
}

/* Arm positions: up = away from the body, fore = bend (+ outward and up, - in front of the body) */
const REST = { up: 7, fore: 9, hand: "rest" };
const GESTURES = [
    [{ up: 16, fore: 78, hand: "open" }, REST], [REST, { up: 15, fore: 84, hand: "open" }],
    [{ up: 20, fore: 60, hand: "open" }, { up: 20, fore: 60, hand: "open" }], [{ up: 17, fore: -112, hand: "open" }, REST],
    [{ up: 22, fore: 128, hand: "point" }, REST], [REST, { up: 13, fore: 50, hand: "open" }],
    [{ up: 13, fore: -72, hand: "rest" }, { up: 13, fore: -80, hand: "rest" }], [{ up: 12, fore: 40, hand: "open" }, { up: 17, fore: 96, hand: "open" }]
];
const LISTEN = [{ up: 9, fore: -58, hand: "rest" }, { up: 9, fore: -64, hand: "rest" }];
const THINK = [{ up: 12, fore: -70, hand: "rest" }, { up: 16, fore: -146, hand: "point" }];

/* Mouth shapes: [open, wide, round] */
const SHAPES = { a: [.95, .2, 0], e: [.5, .8, 0], i: [.32, 1, 0], o: [.72, 0, .9], u: [.35, 0, 1], m: [0, 0, 0], f: [.14, .3, 0], l: [.38, .4, 0], s: [.2, .7, 0], r: [.3, 0, .5], " ": [.04, 0, 0] };
const LETTERS = {};
for (const [shape, letters] of Object.entries({ a: "aअआाहह", e: "eएऐेै", i: "iyइईिीय", o: "oओऔोौ", u: "uwउऊुूव", m: "mbpमबपभ", f: "fvफ", l: "ldtnलदतनटडणथध", s: "szcjxgkqhसशषचजकगखघझछ", r: "rर", " ": " .,!?;:-\n।" })) for (const c of letters) LETTERS[c] = shape;

export class Actor {
    constructor(holder, id) {
        holder.innerHTML = drawing(id);
        this.el = holder.firstElementChild;
        this.id = id;
        this.mode = "idle";
        this.arms = [{ ...REST }, { ...REST }];
        this.goal = [REST, REST];
        this.mouth = [0, 0, 0];
        this.text = "";
        this.nextGesture = this.nextBlink = this.nextLook = 0;
        this.look = [0, 0];
        this.eyes = [0, 0];
        this.tilt = 0;
        this.calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
        this.frame = requestAnimationFrame(t => { this.last = t; this.step(t); });
    }
    /** idle, listen, think, talk */
    set(mode) { this.mode = mode; this.nextGesture = 0; if (mode !== "talk") this.text = ""; }
    /** Starts moving the lips along the text. speed: letters per second. */
    talk(text, speed) { this.set("talk"); this.text = text.toLowerCase(); this.speed = speed; this.at = 0; }
    /** The browser reports the word it is speaking, so lips and voice stay together. */
    sync(index) { if (Math.abs(index - this.at) > 3) this.at = index; }
    finished() { return this.at >= this.text.length; }
    stop() { cancelAnimationFrame(this.frame); }

    step(now) {
        this.frame = requestAnimationFrame(t => this.step(t));
        const dt = Math.min(.06, (now - this.last) / 1000), t = now / 1000, el = this.el, ease = rate => 1 - Math.exp(-dt * rate);
        this.last = now;

        // Lips
        let shape = SHAPES.m;
        if (this.mode === "talk" && this.at < this.text.length) {
            this.at += dt * this.speed;
            const c = this.text[Math.floor(this.at)] || " ";
            shape = SHAPES[LETTERS[c] || (/\p{L}|\p{M}/u.test(c) ? "e" : " ")];
        } else if (this.mode !== "talk") shape = [0, .35 + .15 * Math.sin(t * .5), 0];
        this.mouth = this.mouth.map((v, i) => v + (shape[i] - v) * ease(22));
        mouth(el, ...this.mouth);

        // Arms
        if (t > this.nextGesture) {
            this.nextGesture = t + (this.mode === "talk" ? 1.1 + Math.random() * 1.6 : 6 + Math.random() * 5);
            let goal = this.mode === "talk" ? GESTURES[Math.floor(Math.random() * GESTURES.length)] : this.mode === "listen" ? LISTEN : this.mode === "think" ? THINK : Math.random() < .3 ? LISTEN : [REST, REST];
            if (this.id === "ramu") goal = [goal[0].fore === REST.fore && this.mode === "talk" ? goal[1] : goal[0], { up: 10, fore: 4, hand: "rest" }]; // this hand holds the stick
            this.goal = this.calm ? [REST, this.id === "ramu" ? goal[1] : REST] : goal;
        }
        const lively = this.mode === "talk" && !this.calm ? 1 : .25;
        this.arms = this.arms.map((a, i) => ({ up: a.up + (this.goal[i].up - a.up) * ease(4.6), fore: a.fore + (this.goal[i].fore - a.fore) * ease(5.6) }));
        const hold = this.id === "ramu";
        pose(el, { up: this.arms[0].up, fore: this.arms[0].fore + lively * 5 * Math.sin(t * 5.1) }, { up: this.arms[1].up, fore: this.arms[1].fore + (hold ? 0 : lively * 5 * Math.sin(t * 4.3 + 1)) });
        [-1, 1].forEach((side, i) => {
            const bent = Math.abs(this.arms[i].fore - this.goal[i].fore) < 45, hand = bent ? this.goal[i].hand : "rest";
            for (const g of part(el, `fore${side}`)[0].querySelectorAll("[data-hand]")) { const off = g.dataset.hand !== hand; if ((g.getAttribute("display") === "none") !== off) off ? g.setAttribute("display", "none") : g.removeAttribute("display"); }
        });

        // Breath, weight, head
        const move = this.calm ? 0 : 1, breath = Math.sin(t * 1.7) * move;
        part(el, "torso")[0].setAttribute("transform", `translate(${Math.sin(t * .55) * 3.5 * move} ${-breath * 1.8}) rotate(${Math.sin(t * .55) * .7 * move + (this.id === "ramu" ? 1.2 : 0)} 300 640)`);
        const nod = this.mode === "listen" ? 3.2 * Math.max(0, Math.sin(t * 2.2)) * Math.max(0, Math.sin(t * .7)) : this.mode === "talk" ? 2.4 * Math.sin(t * 3.7) * Math.sin(t * 1.3) : 0;
        const tilt = (this.mode === "think" ? 6 : this.mode === "listen" ? 3.5 : 1.8) * Math.sin(t * .8 + 1) + (this.mode === "talk" ? 2 * Math.sin(t * 2.6) : 0);
        this.tilt += (tilt * move - this.tilt) * ease(5);
        part(el, "nod")[0].setAttribute("transform", `translate(${this.eyes[0] * .7} ${nod * move}) rotate(${this.tilt} 0 70)`);
        part(el, "mane")[0].setAttribute("transform", `rotate(${this.tilt * .55} 300 240)`);

        // Eyes
        if (t > this.nextLook) {
            this.nextLook = t + .8 + Math.random() * 2.6;
            this.look = this.mode === "think" ? [3.6, -3.2] : Math.random() < .72 ? [0, 0] : [(Math.random() - .5) * 7, (Math.random() - .5) * 3];
        }
        this.eyes = this.eyes.map((v, i) => v + (this.look[i] - v) * ease(16));
        part(el, "iris").forEach(g => g.setAttribute("transform", `translate(${this.eyes[0]} ${this.eyes[1]})`));
        if (t > this.nextBlink) this.nextBlink = t + (this.blinkEnd = .13, 2 + Math.random() * 3.4), this.blinkAt = t;
        const shut = t - this.blinkAt < .13;
        if (shut !== this.shut) {
            this.shut = shut;
            part(el, "lid").forEach(g => shut ? g.setAttribute("display", "none") : g.removeAttribute("display"));
            part(el, "shut").forEach(g => shut ? g.removeAttribute("display") : g.setAttribute("display", "none"));
        }
        const lift = this.mode === "think" ? -4 : this.mode === "talk" ? -2.4 * Math.max(0, Math.sin(t * 2.1)) : 0;
        part(el, "brow").forEach(g => { g.style.translate = `0 ${lift}px`; });
    }
}
