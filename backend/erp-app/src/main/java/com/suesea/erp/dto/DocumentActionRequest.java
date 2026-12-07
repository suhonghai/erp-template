package com.suesea.erp.dto;

/**
 * Optional payload of a document workflow action (reject, void, ...).
 */
public record DocumentActionRequest(
        String remark
) {
}
