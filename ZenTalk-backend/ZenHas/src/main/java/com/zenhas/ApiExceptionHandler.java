package com.zenhas;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;

@RestControllerAdvice
public class ApiExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(ApiExceptionHandler.class);

    @ExceptionHandler(Exception.class)
    public ResponseEntity<Map<String, Object>> handle(Exception ex) {
        if (ex instanceof ResponseStatusException rse) return body(rse.getStatusCode().value(), rse.getReason());
        if (ex instanceof ErrorResponse er)
            return body(er.getStatusCode().value(), "Request could not be processed");
        log.error("AI request failed", ex);
        return body(HttpStatus.SERVICE_UNAVAILABLE.value(),
                "The AI is not available right now. Check that Ollama is running and the model is downloaded");
    }

    private ResponseEntity<Map<String, Object>> body(int status, String message) {
        return ResponseEntity.status(status).contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("success", false, "message", String.valueOf(message)));
    }
}
