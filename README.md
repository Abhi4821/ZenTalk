# ZenTalk

Voice calls, video calls, messages and talking AI characters in one web app, with login by email OTP.

![ZenTalk home page in maroon with voice call, video call and five AI characters](docs/home.png)

## Features

- **Voice and video calls** between two people with WebRTC. The call goes on in a small window while you use other pages.
- **Messages** with photos, videos, documents, voice messages, location, replies and reactions. Edit, delete for me,
  delete for everyone, delivered and read marks. Messages wait on the server while the other person is away.
- **AI calls** with Maya, Riya, Ramu Kaka, Dadi and Leo. Each has an animated full-body figure, lip movement and a
  moving background. There is a separate written AI chat too.
- **Call history**, profile with photo, and colours in maroon, white and midnight blue.
- Works on computers and phones.

## Parts

| Part | Folder | Port |
|---|---|---|
| Login, profile, locations | `ZenTalk-backend/auth-service` | 8081 |
| Voice calls | `ZenTalk-backend/audio-service` | 8082 |
| Video calls | `ZenTalk-backend/video-service` | 8083 |
| AI characters | `ZenTalk-backend/ZenHas` | 8084 |
| Messages and files | `ZenTalk-backend/chat-service` | 8085 |
| Speech to text for AI calls | `ZenTalk-frontend/whisper-backend` | 8001 |
| Pages: login in `auth-frontend`, everything else in `app` | `ZenTalk-frontend` | 5501, or 8080 with Docker |

**Built with:** Java 21, Spring Boot, MySQL, Redis, WebSocket (STOMP), WebRTC, Spring AI with Ollama, FastAPI, and plain
JavaScript without a build step.

## Before the first start

Copy `.env.example` to `.env` in this folder and fill in your own values. All services read their passwords from that file.
`.env` is in `.gitignore`. Never put it on GitHub.

## 1. Run on the laptop with Docker (easiest)

1. Install Docker Desktop and start it.
2. Open a terminal in this folder:

   ```
   docker compose up -d --build
   ```

3. Open <http://localhost:8080>.

The first start downloads images, libraries and the AI model (about 2 GB), so it takes a while. The AI answers once
`docker compose logs ollama-model` shows `success`. Docker uses its own new database. To use your existing MySQL
data, use way 2.

The Docker setup does not start the chat service yet. `ZenTalk-backend/chat-service/README.md` shows what to add.

Stop: `docker compose down`. Your data stays. `docker compose down -v` deletes the data too.

## 2. Run on Windows without Docker (your existing MySQL data)

Needed: JDK 21, MySQL on port 3306, Redis on port 6379, Python 3, ffmpeg (AI voice), Ollama.

1. Once: `ollama pull qwen2.5:3b`
2. Double-click `start-local.bat`.
3. Start the chat service in a second window, after auth-service has started:

   ```
   cd ZenTalk-backend\chat-service
   .\mvnw.cmd spring-boot:run
   ```

4. Open <http://localhost:5501/auth-frontend/index.html>.

If you start services from the IDE instead, start **auth-service first**: it creates and updates all tables.
Take a backup of an existing database before the first start: `mysqldump -u root -p zentalk_auth > backup.sql`

## 3. Test a call on one laptop

Use two accounts in two browsers (for example Chrome and Edge). A second window of the same browser shares the login.
Browsers allow the microphone only on `localhost` or HTTPS, so a phone needs the cloud address.

## 4. Deploy to a cloud server

A Linux server with Docker and at least 8 GB memory (the AI model needs about 3 GB).

1. Point a domain to the server.
2. Set `DOMAIN=your-domain.com` in `.env`.
3. Open ports 80, 443, 3478 (TCP and UDP) and 49160-49260 (UDP).
4. Run:

   ```
   docker compose -f docker-compose.yml -f docker-compose.cloud.yml up -d --build
   ```

This adds HTTPS (Caddy) and a TURN server, so calls also work on mobile networks.

Backup: `docker compose exec mysql sh -c 'mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" zentalk_auth' > backup.sql`

## Settings

- `.env`: database, mail, JWT, AI model, domain. Used by Docker and by the services themselves.
- When you start a service from the IDE, set its working directory to the folder of that service. Otherwise it does not find `.env`.
- Pages on another host than the backend (for example Vercel): set `API_ORIGIN` in `ZenTalk-frontend/shared/config.js`
  and add the page address to `ALLOWED_ORIGINS`.
- New AI character: add it in `ZenTalk-backend/ZenHas/src/main/java/com/zenhas/CharacterService.java` and draw it in
  `ZenTalk-frontend/app/js/characters.js` with the same id.
- Colours: `ZenTalk-frontend/shared/theme.css`. Every page uses the values at the top of that file.
- Chat service: addresses and settings are in `ZenTalk-backend/chat-service/README.md`.

## Problems

| Problem | Reason |
|---|---|
| No OTP email | Gmail app password was revoked or changed. Update `MAIL_PASSWORD` in `.env` |
| "The AI is not available right now" | Ollama is not running, or the model is not downloaded yet |
| Table does not exist | auth-service was not started first |
| `Could not resolve placeholder` | `.env` is missing or a value is missing in it |
| Messages stay on "Waiting to be sent" | The chat service (8085) is not running |
| Call rings but does not connect on mobile data | TURN is only in the cloud setup |

Logs: `docker compose logs -f auth-service` (or another service name).

Location data: country-state-city, Open Database License, github.com/dr5hn/countries-states-cities-database
