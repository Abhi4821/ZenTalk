
import { AuthAPI } from "./api.js";

const form = document.getElementById("loginForm");
const emailEl = document.getElementById("email");
const otpEl = document.getElementById("otp");
const otpSec = document.getElementById("otpSec");
const sendBtn = document.getElementById("btn1");
const verifyBtn = document.getElementById("btn2");
const resendBtn = document.getElementById("resend");
const msg = document.getElementById("msg");

const otpDigits = [
    ...document.querySelectorAll(".otp-digit")
];

let requestInProgress = false;
let otpSent = false;
let otpEmail = "";

/* Display messages using theme.css color variables */
function showMessage(message, type = "info") {
    msg.textContent = message;

    const messageColors = {
        success: "var(--ok)",
        error: "var(--danger)",
        info: "var(--ink)"
    };

    msg.style.color = messageColors[type] || "var(--ink)";
}

function validEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function setBusy(button, busy, busyText, normalText) {
    button.disabled = busy;
    button.textContent = busy ? busyText : normalText;
}

/* Combine the six OTP boxes into one six-digit value */
function getOtpValue() {
    return otpDigits.map(input => input.value).join("");
}

function syncOtpValue() {
    otpEl.value = getOtpValue();
}

function clearOtp() {
    otpDigits.forEach(input => {
        input.value = "";
    });

    syncOtpValue();
}

function focusFirstOtpBox() {
    if (otpDigits.length > 0) {
        otpDigits[0].focus();
    }
}

function focusFirstEmptyOtpBox() {
    const index = otpDigits.findIndex(input => !input.value);

    if (index !== -1) {
        otpDigits[index].focus();
    } else if (otpDigits.length > 0) {
        otpDigits[otpDigits.length - 1].focus();
    }
}

/* Send or resend the login code */
async function sendOtp(resend = false) {
    if (requestInProgress) return;

    const email = emailEl.value.trim().toLowerCase();

    if (!validEmail(email)) {
        showMessage(
            "Please enter a valid email address.",
            "error"
        );

        emailEl.focus();
        return;
    }

    if (resend && (!otpSent || email !== otpEmail)) {
        showMessage(
            "Please request a login code for this email first.",
            "error"
        );
        return;
    }

    requestInProgress = true;

    setBusy(
        resend ? resendBtn : sendBtn,
        true,
        "Please wait...",
        resend ? "Send a new code" : "Send code"
    );

    try {
        if (!resend) {
            showMessage("Checking your account...", "info");

            const check = await AuthAPI.checkEmail(email);
            const result = check?.data ?? check;

            if (typeof result?.registered !== "boolean") {
                throw new Error(
                    "Unable to verify this email right now. Please try again."
                );
            }

            if (!result.registered) {
                otpSent = false;
                otpEmail = "";
                otpSec.hidden = true;
                clearOtp();

                showMessage(
                    "This email is not registered. Please create an account first.",
                    "error"
                );

                return;
            }
        }

        showMessage(
            resend
                ? "Sending a new login code..."
                : "Email registered. Sending login code...",
            "info"
        );

        await AuthAPI.sendLoginOtp(email);

        otpSent = true;
        otpEmail = email;

        otpSec.hidden = false;
        clearOtp();

        showMessage(
            resend
                ? "A new login code has been sent. Please check your inbox."
                : "Login code sent successfully. Please check your inbox.",
            "success"
        );

        focusFirstOtpBox();
    } catch (error) {
        showMessage(
            error.message ||
                "Unable to send the login code. Please try again.",
            "error"
        );
    } finally {
        requestInProgress = false;

        setBusy(sendBtn, false, "Please wait...", "Send code");
        setBusy(resendBtn, false, "Please wait...", "Send a new code");
    }
}

/* Verify OTP and log in */
async function verifyOtp() {
    if (requestInProgress) return;

    const email = emailEl.value.trim().toLowerCase();
    const otp = getOtpValue();

    syncOtpValue();

    if (!validEmail(email)) {
        showMessage(
            "Please enter a valid email address.",
            "error"
        );

        emailEl.focus();
        return;
    }

    if (!otpSent || email !== otpEmail) {
        showMessage(
            "Please request a login code for this email first.",
            "error"
        );
        return;
    }

    if (!/^\d{6}$/.test(otp)) {
        showMessage(
            "Please enter the complete 6-digit code.",
            "error"
        );

        focusFirstEmptyOtpBox();
        return;
    }

    requestInProgress = true;

    setBusy(
        verifyBtn,
        true,
        "Verifying...",
        "Log in"
    );

    try {
        showMessage("Verifying your login code...", "info");

        const response = await AuthAPI.verifyLoginOtp(email, otp);
        const result = response?.data ?? response;

        const accessToken = result?.accessToken;
        const user = result?.user;

        if (
            typeof accessToken !== "string" ||
            !accessToken.trim()
        ) {
            throw new Error(
                "The server did not return an access token. Please try again."
            );
        }

        localStorage.setItem("zentalk_token", accessToken);

        if (user) {
            localStorage.setItem(
                "zentalk_user",
                JSON.stringify(user)
            );
        } else {
            localStorage.removeItem("zentalk_user");
        }

        showMessage(
            "Login successful. Redirecting to your dashboard...",
            "success"
        );

        window.location.replace("../app/index.html");
    } catch (error) {
        showMessage(
            error.message ||
                "The code was not accepted. Please check it and try again.",
            "error"
        );
    } finally {
        requestInProgress = false;

        setBusy(
            verifyBtn,
            false,
            "Verifying...",
            "Log in"
        );
    }
}

/* Handle typing, automatic focus, backspace, arrows and paste */
otpDigits.forEach((input, index) => {
    input.addEventListener("input", event => {
        const digits = event.target.value
            .replace(/\D/g, "")
            .slice(0, otpDigits.length);

        if (digits.length > 1) {
            // Supports OTP autofill into the first box.
            otpDigits.forEach((digitInput, digitIndex) => {
                digitInput.value = digits[digitIndex] || "";
            });

            focusFirstEmptyOtpBox();
        } else {
            input.value = digits;

            if (digits && index < otpDigits.length - 1) {
                otpDigits[index + 1].focus();
            }
        }

        syncOtpValue();
    });

    input.addEventListener("keydown", event => {
        if (event.key === "Backspace") {
            event.preventDefault();

            if (input.value) {
                input.value = "";
            } else if (index > 0) {
                otpDigits[index - 1].value = "";
                otpDigits[index - 1].focus();
            }

            syncOtpValue();
        }

        if (event.key === "ArrowLeft" && index > 0) {
            event.preventDefault();
            otpDigits[index - 1].focus();
        }

        if (
            event.key === "ArrowRight" &&
            index < otpDigits.length - 1
        ) {
            event.preventDefault();
            otpDigits[index + 1].focus();
        }

        if (event.key === "Enter") {
            event.preventDefault();
            verifyOtp();
        }
    });

    input.addEventListener("paste", event => {
        event.preventDefault();

        const pastedDigits = event.clipboardData
            .getData("text")
            .replace(/\D/g, "")
            .slice(0, otpDigits.length);

        otpDigits.forEach((digitInput, digitIndex) => {
            digitInput.value = pastedDigits[digitIndex] || "";
        });

        syncOtpValue();
        focusFirstEmptyOtpBox();
    });
});

/* Login form */
form.addEventListener("submit", event => {
    event.preventDefault();
    sendOtp(false);
});

/* Verify and resend buttons */
verifyBtn.addEventListener("click", verifyOtp);

resendBtn.addEventListener("click", () => {
    sendOtp(true);
});

/* Invalidate the old OTP when the email changes */
emailEl.addEventListener("input", () => {
    const currentEmail = emailEl.value.trim().toLowerCase();

    if (otpSent && currentEmail !== otpEmail) {
        otpSent = false;
        otpEmail = "";

        otpSec.hidden = true;
        clearOtp();

        showMessage(
            "Email changed. Please request a new login code.",
            "info"
        );
    }
});
