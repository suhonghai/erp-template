package com.iflytek.skillhub.dto;

/**
 * Read model of one approval node.
 */
public record ApprovalNodeResponse(
        Long id,
        String nodeName,
        Integer nodeOrder,
        String approverRole,
        String nodeType
) {
}
