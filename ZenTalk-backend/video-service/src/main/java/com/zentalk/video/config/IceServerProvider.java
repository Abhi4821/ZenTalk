package com.zentalk.video.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Map;

/** STUN/TURN servers for the browser. With coturn.secret the TURN login is valid for 6 hours only. */
@Component
public class IceServerProvider {

    @Value("${coturn.enabled:false}") private boolean enabled;
    @Value("${coturn.host:localhost}") private String host;
    @Value("${coturn.port:3478}") private int port;
    @Value("${coturn.username:}") private String username;
    @Value("${coturn.password:}") private String password;
    @Value("${coturn.secret:}") private String secret;

    public List<Map<String, Object>> forUser(String userId) {
        List<Map<String, Object>> servers = new ArrayList<>();
        servers.add(Map.of("urls", "stun:stun.l.google.com:19302"));
        if (!enabled) return servers;

        String user = username;
        String credential = password;
        if (!secret.isBlank()) {
            user = (System.currentTimeMillis() / 1000 + 6 * 3600) + ":" + userId;
            credential = sign(user);
        }
        servers.add(Map.of(
                "urls", List.of(
                        "turn:" + host + ":" + port + "?transport=udp",
                        "turn:" + host + ":" + port + "?transport=tcp"),
                "username", user,
                "credential", credential));
        return servers;
    }

    private String sign(String value) {
        try {
            Mac mac = Mac.getInstance("HmacSHA1");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA1"));
            return Base64.getEncoder().encodeToString(mac.doFinal(value.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            throw new IllegalStateException("TURN credential could not be created", ex);
        }
    }
}
