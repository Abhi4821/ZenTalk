/* Speaking and listening for the AI calls. */
const FEMALE = /female|zira|heera|neerja|kalpana|swara|samantha|susan|hazel|sonia|aria|jenny|karen|natasha|veena|lekha|google हिन्दी|google us/i;
const MALE = /\bmale|ravi|prabhat|hemant|madhur|david|mark|george|ryan|guy|james|daniel|rishi|alex|thomas|google uk english male/i;
const voices = {
    maya: { lang: "en-IN", pitch: 1.1, rate: .96 }, riya: { lang: "en-IN", pitch: 1.25, rate: 1.06 }, ramu: { lang: "hi-IN", pitch: .72, rate: .86 },
    dadi: { lang: "hi-IN", pitch: .92, rate: .84 }, leo: { lang: "en-GB", pitch: 1, rate: 1 }
};
let stopCurrent = null;
export function stopSpeaking() { stopCurrent?.(); }

function pickVoice(text, c) {
    const lang = /[\u0900-\u097F]/.test(text) ? "hi-IN" : voices[c.id].lang, all = speechSynthesis.getVoices(), wanted = c.female ? FEMALE : MALE;
    const same = all.filter(v => v.lang.replace("_", "-") === lang), near = all.filter(v => v.lang.startsWith(lang.slice(0, 2)));
    return { lang, voice: same.find(v => wanted.test(v.name)) || near.find(v => wanted.test(v.name)) || same[0] || near[0] || null };
}

/** Speaks and resolves when finished. Without a voice on the device the lips and the text still run. */
export function speak(text, c, { onStart, onWord }) {
    stopSpeaking();
    const { pitch, rate } = voices[c.id], speed = 14.5 * rate, plain = text.replace(/\p{Extended_Pictographic}/gu, " ");
    return new Promise(resolve => {
        let started = false, timer = null, wake = null;
        const done = () => { clearTimeout(timer); clearInterval(wake); if (stopCurrent === stop) stopCurrent = null; resolve(); };
        const stop = () => { if ("speechSynthesis" in window) speechSynthesis.cancel(); done(); };
        const silent = () => { if (started) return; started = true; if ("speechSynthesis" in window) speechSynthesis.cancel(); onStart(speed); timer = setTimeout(done, plain.length / speed * 1000 + 400); };
        stopCurrent = stop;
        if (!("speechSynthesis" in window)) return silent();
        const utterance = new SpeechSynthesisUtterance(plain), choice = pickVoice(plain, c);
        Object.assign(utterance, { lang: choice.lang, pitch, rate });
        if (choice.voice) utterance.voice = choice.voice;
        utterance.onstart = () => { if (started) return; started = true; clearTimeout(timer); onStart(speed); wake = setInterval(() => { if (speechSynthesis.speaking) speechSynthesis.resume(); }, 9000); timer = setTimeout(stop, plain.length / speed * 2500 + 8000); };
        utterance.onboundary = event => onWord(event.charIndex);
        utterance.onend = done;
        utterance.onerror = () => { if (!started) silent(); };
        speechSynthesis.cancel();
        speechSynthesis.speak(utterance);
        timer = setTimeout(silent, 3500);
    });
}
if ("speechSynthesis" in window) speechSynthesis.getVoices(); // loads the list early

/** Records one sentence. start() resolves with the text, "" when nothing was said, null when cancelled. */
let browserHearing = false;
export class Listener {
    constructor(onLevel) { this.onLevel = onLevel; this.cancelled = false; }
    async start() {
        if (browserHearing) return this.recognise();
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("The microphone needs a secure address (https) or localhost. You can write instead.");
        let stream;
        try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
        catch { throw new Error("Please allow the microphone in the browser, or write instead."); }
        if (this.cancelled) { stream.getTracks().forEach(t => t.stop()); return null; }
        const context = new AudioContext(), analyser = context.createAnalyser(), samples = new Float32Array(1024), parts = [];
        context.resume().catch(() => { });
        analyser.fftSize = 1024;
        context.createMediaStreamSource(stream).connect(analyser);
        const recorder = new MediaRecorder(stream);
        recorder.ondataavailable = event => parts.push(event.data);
        const begun = Date.now();
        let spoke = false, quietSince = 0;
        const heard = await new Promise(resolve => {
            this.finish = () => { if (recorder.state !== "inactive") recorder.stop(); };
            recorder.onstop = () => resolve(spoke);
            const loop = setInterval(() => {
                if (recorder.state === "inactive") return clearInterval(loop);
                analyser.getFloatTimeDomainData(samples);
                const level = Math.sqrt(samples.reduce((sum, s) => sum + s * s, 0) / samples.length), now = Date.now();
                this.onLevel(Math.min(1, level * 9));
                if (level > .018) { spoke = true; quietSince = 0; } else quietSince ||= now;
                if (spoke && quietSince && now - quietSince > 1300 || now - begun > (spoke ? 30000 : 12000)) this.finish();
            }, 50);
            recorder.start();
        });
        stream.getTracks().forEach(t => t.stop());
        context.close().catch(() => { });
        this.onLevel(0);
        if (this.cancelled) return null;
        if (!heard) return "";
        const type = recorder.mimeType || "audio/webm", data = new FormData();
        data.append("file", new Blob(parts, { type }), type.includes("mp4") ? "speech.m4a" : "speech.webm");
        try {
            return String((await window.ZENTALK.request(`${window.ZENTALK.voiceUrl}/transcribe`, { method: "POST", body: data })).text || "").trim();
        } catch (error) {
            if (!(window.SpeechRecognition || window.webkitSpeechRecognition) || error.status === 401) throw new Error("The voice service is not running. You can write instead.");
            browserHearing = true; // use the browser's own recognition from now on
            return "";
        }
    }
    recognise() {
        return new Promise((resolve, reject) => {
            const recognition = this.recognition = new (window.SpeechRecognition || window.webkitSpeechRecognition)();
            let text = "";
            recognition.lang = "en-IN";
            recognition.onresult = event => { text = event.results[0][0].transcript; };
            recognition.onerror = event => { if (!["no-speech", "aborted"].includes(event.error)) reject(new Error("Speech could not be recognised here. You can write instead.")); };
            recognition.onend = () => resolve(this.cancelled ? null : text.trim());
            this.finish = () => recognition.stop();
            recognition.start();
        });
    }
    finish() { }
    cancel() { this.cancelled = true; this.recognition?.abort(); this.finish(); }
}
