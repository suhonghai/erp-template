package com.iflytek.skillhub.controller;

import com.iflytek.skillhub.auth.rbac.PlatformPrincipal;
import com.iflytek.skillhub.domain.attachment.SysAttachment;
import com.iflytek.skillhub.dto.ApiResponse;
import com.iflytek.skillhub.dto.ApiResponseFactory;
import com.iflytek.skillhub.dto.AttachmentResponse;
import com.iflytek.skillhub.service.AttachmentService;
import org.springframework.core.io.InputStreamResource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

/**
 * General-purpose attachment endpoints backing the web {@code FileUpload} component.
 */
@RestController
@RequestMapping("/api/v1/attachments")
public class AttachmentController extends BaseApiController {

    private final AttachmentService attachmentService;

    public AttachmentController(ApiResponseFactory responseFactory, AttachmentService attachmentService) {
        super(responseFactory);
        this.attachmentService = attachmentService;
    }

    /** POST /api/v1/attachments —— multipart 字段名固定为 file */
    @PostMapping
    public ApiResponse<AttachmentResponse> upload(@RequestParam("file") MultipartFile file,
                                                  @AuthenticationPrincipal PlatformPrincipal principal) {
        String uploadedBy = principal == null ? null : principal.userId();
        return ok("response.success.created", attachmentService.upload(file, uploadedBy));
    }

    /** GET /api/v1/attachments/{id} —— 同源下载，浏览器自动带上 Session Cookie */
    @GetMapping("/{id}")
    public ResponseEntity<InputStreamResource> download(@PathVariable Long id) {
        SysAttachment attachment = attachmentService.load(id);
        String filename = URLEncoder.encode(attachment.getOriginalName(), StandardCharsets.UTF_8)
                .replace("+", "%20");
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        "inline; filename*=UTF-8''" + filename)
                .contentType(attachment.getContentType() == null
                        ? MediaType.APPLICATION_OCTET_STREAM
                        : MediaType.parseMediaType(attachment.getContentType()))
                .contentLength(attachment.getFileSize())
                .body(new InputStreamResource(attachmentService.openStream(attachment)));
    }
}
