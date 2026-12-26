package com.zentalk.video.exception;

import lombok.extern.slf4j.Slf4j;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.MethodArgumentNotValidException;
import com.zentalk.video.dto.response.ApiResponse;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@Slf4j
@RestControllerAdvice
public class GlobalExceptionHandler {
    @ExceptionHandler(VideoServiceException.class)
    public ResponseEntity<ApiResponse<Void>> handle(VideoServiceException ex) {
        return ResponseEntity.status(ex.getStatus())
                .body(ApiResponse.failure(ex.getMessage()));
    }

    @ExceptionHandler({MethodArgumentNotValidException.class, HttpMessageNotReadableException.class})
    public ResponseEntity<ApiResponse<Void>> handleInvalid(Exception ex) {
        return ResponseEntity.badRequest().body(ApiResponse.failure("Request contains an invalid value"));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiResponse<Void>> handleUnexpected(Exception ex) {
        if (ex instanceof ErrorResponse er) { // 404, 405 and similar
            return ResponseEntity.status(er.getStatusCode())
                    .body(ApiResponse.failure("Request could not be processed"));
        }
        log.error("Unexpected error", ex);
        return ResponseEntity.internalServerError().body(ApiResponse.failure("Internal server error"));
    }
}
