package com.iflytek.skillhub.dto;

/**
 * Payload of the approve / reject / cancel actions.
 */
public record ApprovalActionRequest(
        String comment
) {
}
