/** Ringing sounds are made here, so no sound files are needed. */
let context = null, timer = null;
const enabled = () => localStorage.getItem("zentalk_sound") !== "off";

function note(frequency, start, length, volume = .12) {
    const gain = context.createGain(), wave = context.createOscillator();
    wave.frequency.value = frequency;
    gain.gain.setValueAtTime(0, context.currentTime + start);
    gain.gain.linearRampToValueAtTime(volume, context.currentTime + start + .03);
    gain.gain.exponentialRampToValueAtTime(.0008, context.currentTime + start + length);
    wave.connect(gain).connect(context.destination);
    wave.start(context.currentTime + start);
    wave.stop(context.currentTime + start + length);
}
function play(notes) {
    if (!enabled()) return;
    try {
        context ||= new AudioContext();
        context.resume().then(() => notes.forEach(n => note(...n))).catch(() => { });
    } catch { /* no sound on this device */ }
}
export function ring(direction) {
    stopRing();
    const once = () => {
        play(direction === "in" ? [[659, 0, .35], [784, .18, .35], [988, .36, .6]] : [[440, 0, 1, .05], [480, 0, 1, .05]]);
        if (direction === "in" && enabled()) navigator.vibrate?.([250, 120, 250]);
    };
    once();
    timer = setInterval(once, direction === "in" ? 1900 : 3200);
}
export function stopRing() { clearInterval(timer); navigator.vibrate?.(0); }
export const beep = () => play([[784, 0, .16, .08], [1047, .12, .22, .08]]);
export const pop = () => play([[880, 0, .12, .06]]);
