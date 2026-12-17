package com.fitness.common;

import com.fitness.service.impl.UserServiceImpl.InvalidCredentialsException;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.annotation.*;

@RestControllerAdvice
public class ApiExceptionHandler {
    @ExceptionHandler(ConflictException.class)
    public ResponseEntity<Result<Void>> conflict(ConflictException ex) {
        return ResponseEntity.status(409).body(Result.error(409, ex.getMessage()));
    }
    @ExceptionHandler(InvalidCredentialsException.class)
    public ResponseEntity<Result<Void>> credentials(InvalidCredentialsException ex) {
        return ResponseEntity.status(401).body(Result.error(401, ex.getMessage()));
    }
    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<Result<Void>> denied(AccessDeniedException ex) {
        return ResponseEntity.status(403).body(Result.error(403, ex.getMessage()));
    }
    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Result<Void>> invalid(IllegalArgumentException ex) {
        return ResponseEntity.badRequest().body(Result.error(400, ex.getMessage()));
    }
}
