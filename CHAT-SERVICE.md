# Chat service: what the pages expect

The chat screen is finished. Today `ZenTalk-frontend/app/js/chat.js` sends messages over the direct channel of a running
call. Messages written without a call are saved in the browser with the status `waiting`. A new service (for example
`chat-service`, port 8085) replaces only the transport: two functions in `chat.js`.

| Function | Today | With the service |
|---|---|---|
| `deliver(peer, packet)` | sends on the call channel | sends the packet to the service |
| `receive(peer, link, data)` | called by the call channel | called for every packet of the service |

## Packets

All ids are created by the sender (UUID), so sending twice is harmless when the service ignores a known id.

| `t` | Fields | Meaning |
|---|---|---|
| `message` | `message`: `id, from, at, kind, text, replyTo, place, name, size, type` | New message. `kind`: `text, image, video, audio, voice, file, place` |
| `edit` | `id, text` | New text. Only the sender may edit |
| `delete` | `id` | Delete for everyone. Only the sender may do this |
| `react` | `id, emoji` | Empty `emoji` removes the reaction |
| `status` | `id, status` | `delivered` or `read`, sent by the receiver |
| `typing` | none | Not stored |

"Delete for me" stays in the browser. With several devices the service should store it per user.

## Suggested service

- STOMP WebSocket `/ws/chat?token=...`, the same way as audio and video. Send to `/app/chat`, receive on `/user/queue/chat`.
- `GET /api/v1/chat/conversations` and `GET /api/v1/chat/{userId}?before={time}&size=50`.
- `POST /api/v1/chat/files` (up to 25 MB) returns an id, `GET /api/v1/chat/files/{id}` returns the file.
- Tables: `chat_message` (id, sender_id, receiver_id, kind, text, reply_to, file_id, created_at, edited_at, deleted_at,
  delivered_at, read_at), `chat_reaction`, `chat_file`, `chat_hidden` (message_id, user_id).

## Rules the service must check itself

1. `from` is always the user of the login token, never the value in the packet.
2. Edit and delete only for the sender; react, status and files only for the two people of the chat.
3. File size, file type and text length (8000), and a limit of messages per minute.
4. Files are sent with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`.
