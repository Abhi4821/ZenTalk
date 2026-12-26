package com.zentalk.chat.exception;

import com.zentalk.chat.dto.ApiResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.ConcurrencyFailureException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

@Slf4j
@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(ChatException.class)
    ResponseEntity<ApiResponse<?>> chat(ChatException ex) {
        return answer(ex.getStatus(), ex.getMessage());
    }

    @ExceptionHandler({MethodArgumentNotValidException.class, HttpMessageNotReadableException.class,
            MethodArgumentTypeMismatchException.class})
    ResponseEntity<ApiResponse<?>> invalid(Exception ex) {
        return answer(HttpStatus.BAD_REQUEST, "Request contains an invalid value");
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    ResponseEntity<ApiResponse<?>> tooLarge(MaxUploadSizeExceededException ex) {
        return answer(HttpStatus.PAYLOAD_TOO_LARGE, "Files can be up to 25 MB");
    }

    /** Two requests changed the same message at the same moment. The browser repeats its request. */
    @ExceptionHandler({DataIntegrityViolationException.class, ConcurrencyFailureException.class})
    ResponseEntity<ApiResponse<?>> conflict(Exception ex) {
        log.warn("Conflict: {}", ex.getMessage());
        return answer(HttpStatus.CONFLICT, "Please try again");
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<ApiResponse<?>> general(Exception ex) {
        if (ex instanceof ErrorResponse er) // 404, 405 and similar
            return ResponseEntity.status(er.getStatusCode()).body(ApiResponse.error("Request could not be processed"));
        log.error("Unexpected error", ex);
        return answer(HttpStatus.INTERNAL_SERVER_ERROR, "Internal server error");
    }

    private static ResponseEntity<ApiResponse<?>> answer(HttpStatus status, String message) {
        return ResponseEntity.status(status).body(ApiResponse.error(message));
    }
}
