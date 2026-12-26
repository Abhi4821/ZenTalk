"""ZenTalk voice service: turns a short recording into text."""
import asyncio
import hashlib
import json
import logging
import os
import tempfile
import time
import urllib.error
import urllib.request

import speech_recognition as sr
from fastapi import FastAPI, File, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.concurrency import run_in_threadpool
from pydub import AudioSegment
from pydub.exceptions import CouldntDecodeError

AUTH_SERVICE_URL = os.getenv("AUTH_SERVICE_URL", "http://localhost:8081")
LANGUAGE = os.getenv("SPEECH_LANGUAGE", "en-IN")
MAX_BYTES = 10 * 1024 * 1024
MAX_SECONDS = 60
DEFAULT_ORIGIN_REGEX = r"https?://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+)(:\d+)?|https://abhi4821\.github\.io"

log = logging.getLogger("uvicorn.error")
app = FastAPI(title="ZenTalk voice service")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o for o in os.getenv("ALLOWED_ORIGINS", "").split(",") if o and "*" not in o],
    allow_origin_regex=os.getenv("ALLOWED_ORIGIN_REGEX", DEFAULT_ORIGIN_REGEX),
    allow_methods=["POST", "GET"],
    allow_headers=["*"],
)

_known: dict[str, float] = {}


def _login_ok(authorization: str) -> bool:
    """Asks auth-service and remembers a valid login for one minute."""
    key = hashlib.sha256(authorization.encode()).hexdigest()
    now = time.time()
    if _known.get(key, 0) > now:
        return True
    request = urllib.request.Request(
        f"{AUTH_SERVICE_URL}/api/v1/profile", headers={"Authorization": authorization})
    try:
        with urllib.request.urlopen(request, timeout=5) as response:
            json.load(response)
    except urllib.error.HTTPError:
        return False
    if len(_known) > 5000:
        _known.clear()
    _known[key] = now + 60
    return True


def _transcribe(data: bytes) -> str:
    # Every request gets its own folder, so recordings of different users never mix.
    with tempfile.TemporaryDirectory() as folder:
        source, wav = os.path.join(folder, "speech"), os.path.join(folder, "speech.wav")
        with open(source, "wb") as handle:
            handle.write(data)
        audio = AudioSegment.from_file(source)[: MAX_SECONDS * 1000]
        audio.set_channels(1).set_frame_rate(16000).export(wav, format="wav")
        recognizer = sr.Recognizer()
        with sr.AudioFile(wav) as speech:
            recording = recognizer.record(speech)
    try:
        return recognizer.recognize_google(recording, language=LANGUAGE)
    except sr.UnknownValueError:
        return ""  # nothing was said


@app.get("/transcribe/health")
def health():
    return {"status": "UP"}


@app.post("/transcribe")
async def transcribe(file: UploadFile = File(...), authorization: str = Header(default="")):
    try:
        if not authorization.startswith("Bearer ") or not await run_in_threadpool(_login_ok, authorization):
            raise HTTPException(401, "Please log in first")
    except (urllib.error.URLError, TimeoutError) as error:
        log.error("auth-service not reachable: %s", error)
        raise HTTPException(503, "Login could not be checked. Please try again") from error

    data = await file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "The recording is too long")
    try:
        return {"text": await asyncio.wait_for(run_in_threadpool(_transcribe, data), timeout=40)}
    except CouldntDecodeError as error:
        raise HTTPException(400, "The recording could not be read") from error
    except (sr.RequestError, asyncio.TimeoutError) as error:
        log.error("Speech recognition failed: %s", error)
        raise HTTPException(503, "Speech recognition is not available. Check the internet connection") from error


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("PORT", "8001")))
