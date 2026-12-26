# chat-service (port 8085)

Messages between two ZenTalk users: text, photos, videos, audio, documents, location, replies, reactions, edit, delete
for me, delete for everyone, delivered and read marks, typing. Messages wait on the server while the other person is away.

It uses the existing database `zentalk_auth` and the existing login. On its first start it adds two tables,
`chat_messages` and `chat_files`. No other table is changed. Files are saved in `uploads/chat` inside this folder
(change with `CHAT_FILE_PATH`). Back up the database and this folder together.

## Start

auth-service must have run once before (it creates `users`).

    .\mvnw.cmd spring-boot:run

The defaults in `application.yml` are the same as in the other services: database, JWT secret, allowed addresses.

## Connect the pages

Copy `frontend-connector/chat.js` over `ZenTalk-frontend/app/js/chat.js`, then press Ctrl+F5. It is the only page file
that changes, and the look stays the same. Without it the pages never call this service.

## Addresses

All need `Authorization: Bearer <login token>`.

| Address | Use |
|---|---|
| `POST /api/v1/chat/messages` | Send. The browser makes the id, so a repeat does no harm |
| `PUT /api/v1/chat/messages/{id}` | Edit, sender only |
| `DELETE /api/v1/chat/messages/{id}` | Delete for me. With `?everyone=true` for everyone, sender only |
| `PUT /api/v1/chat/messages/{id}/reaction` | React. Empty emoji removes it |
| `POST /api/v1/chat/status` | `delivered` or `read`, receiver only |
| `DELETE /api/v1/chat/with/{userId}` | Delete a chat for me |
| `GET /api/v1/chat/changes?since=&after=` | Everything that changed since the last visit |
| `POST /api/v1/chat/files`, `GET /api/v1/chat/files/{id}` | Upload (25 MB) and download, only for the two people |
| WebSocket `/ws/chat?token=` | Listen on `/user/queue/chat`, send typing to `/app/typing` |

## Docker or cloud, later

Add to `docker-compose.yml` under `services:` and `volumes:`

    chat-service:
      <<: *java
      build: ./ZenTalk-backend/chat-service
      environment: { <<: *env }
      depends_on: { auth-service: { condition: service_started } }
      volumes: [chat-files:/data/chat]

    chat-files:

Add to `nginx.conf`: `set $chat http://chat-service:8085;`, a location for `/api/v1/chat/` with
`client_max_body_size 26m;`, and a copy of the `/ws/video` location for `/ws/chat`. Run one copy of this service only:
open browsers are known in its memory.
