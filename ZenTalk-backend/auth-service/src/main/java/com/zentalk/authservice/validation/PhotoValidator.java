package com.zentalk.authservice.validation;

import com.zentalk.authservice.exception.BadRequestException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

@Component
public class PhotoValidator {
    @Value("${app.photo.max-size-bytes}")
    private long maxSize;

    public void validate(MultipartFile file) {
        if (file == null || file.isEmpty()) throw new BadRequestException("Photo is empty");
        if (file.getSize() > maxSize) throw new BadRequestException("Photo exceeds maximum allowed size");
        String real = detect(file);
        if (real == null || !real.equals(file.getContentType()))
            throw new BadRequestException("Only real JPEG, PNG and WEBP images are allowed");
    }

    /** Looks at the first bytes, because the declared type can be anything. */
    private String detect(MultipartFile file) {
        byte[] b;
        try (InputStream in = file.getInputStream()) {
            b = in.readNBytes(12);
        } catch (IOException ex) {
            throw new BadRequestException("Unable to read photo");
        }
        if (b.length < 12) return null;
        if ((b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF) return "image/jpeg";
        String s = new String(b, StandardCharsets.ISO_8859_1);
        if (s.startsWith("\u0089PNG\r\n\u001a\n")) return "image/png";
        if (s.startsWith("RIFF") && s.startsWith("WEBP", 8)) return "image/webp";
        return null;
    }
}
