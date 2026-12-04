package com.iflytek.skillhub.dto;

/**
 * Response of a successful upload.
 *
 * <p>{@code url} is a same-origin path served by {@code GET /api/v1/attachments/{id}},
 * so the browser keeps sending the session cookie when previewing the file.
 */
public record AttachmentResponse(
        Long id,
        String name,
        String url,
        String contentType,
        long size
) {
}
