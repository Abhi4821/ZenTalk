package com.zentalk.video.redis;

import java.util.List;

/** users == null: send to the destination itself, otherwise to that destination of each user. */
public record RealtimeEnvelope(List<String> users, String destination, Object body) {}
