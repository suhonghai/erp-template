package com.suesea.erp.exception;

import com.suesea.erp.domain.shared.exception.LocalizedMessage;
import org.springframework.http.HttpStatus;

/**
 * Common contract for errors that can be rendered as localized API responses.
 */
public interface LocalizedError extends LocalizedMessage {
    HttpStatus status();
}
