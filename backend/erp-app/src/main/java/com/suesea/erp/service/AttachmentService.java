package com.suesea.erp.service;

import com.suesea.erp.domain.attachment.SysAttachment;
import com.suesea.erp.domain.attachment.SysAttachmentRepository;
import com.suesea.erp.domain.shared.exception.DomainBadRequestException;
import com.suesea.erp.domain.shared.exception.DomainNotFoundException;
import com.suesea.erp.dto.AttachmentResponse;
import com.suesea.erp.storage.ObjectStorageService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.time.LocalDate;
import java.time.Clock;
import java.util.UUID;

/**
 * Upload / download workflow for general-purpose attachments.
 *
 * <p>Binary content goes through the storage SPI (local disk by default, S3 when
 * configured); this service only orchestrates storage + metadata persistence.
 */
@Service
public class AttachmentService {

    /** Hard cap aligned with spring.servlet.multipart.max-file-size (100MB). */
    private static final long MAX_SIZE_BYTES = 100L * 1024 * 1024;

    private final SysAttachmentRepository attachmentRepository;
    private final ObjectStorageService storageService;
    private final Clock clock;

    public AttachmentService(SysAttachmentRepository attachmentRepository,
                             ObjectStorageService storageService,
                             Clock clock) {
        this.attachmentRepository = attachmentRepository;
        this.storageService = storageService;
        this.clock = clock;
    }

    @Transactional
    public AttachmentResponse upload(MultipartFile file, String uploadedBy) {
        if (file == null || file.isEmpty()) {
            throw new DomainBadRequestException("error.sys.attachment.empty");
        }
        if (file.getSize() > MAX_SIZE_BYTES) {
            throw new DomainBadRequestException("error.sys.attachment.tooLarge", MAX_SIZE_BYTES / 1024 / 1024);
        }

        String originalName = StringUtils.hasText(file.getOriginalFilename())
                ? StringUtils.cleanPath(file.getOriginalFilename())
                : "unnamed";
        String fileKey = buildKey(originalName);

        try (InputStream input = file.getInputStream()) {
            storageService.putObject(fileKey, input, file.getSize(), file.getContentType());
        } catch (IOException ex) {
            throw new DomainBadRequestException("error.sys.attachment.storeFailed");
        }

        SysAttachment saved = attachmentRepository.save(new SysAttachment(
                fileKey,
                originalName,
                file.getContentType(),
                file.getSize(),
                uploadedBy
        ));
        return toResponse(saved);
    }

    @Transactional(readOnly = true)
    public SysAttachment load(Long id, String uploadedBy) {
        return attachmentRepository.findByIdAndUploadedBy(id, uploadedBy)
                .orElseThrow(() -> new DomainNotFoundException("error.sys.attachment.notFound", id));
    }

    @Transactional(readOnly = true)
    public InputStream openStream(SysAttachment attachment) {
        return storageService.getObject(attachment.getFileKey());
    }

    private AttachmentResponse toResponse(SysAttachment attachment) {
        return new AttachmentResponse(
                attachment.getId(),
                attachment.getOriginalName(),
                "/api/v1/attachments/" + attachment.getId(),
                attachment.getContentType(),
                attachment.getFileSize()
        );
    }

    /** attachments/2026/12/{uuid}.{ext} —— 按年月分目录，避免单目录文件过多 */
    private String buildKey(String originalName) {
        LocalDate today = LocalDate.now(clock);
        String extension = "";
        int dot = originalName.lastIndexOf('.');
        if (dot > -1 && dot < originalName.length() - 1) {
            extension = originalName.substring(dot).toLowerCase();
        }
        return "attachments/%d/%02d/%s%s".formatted(
                today.getYear(), today.getMonthValue(), UUID.randomUUID(), extension);
    }
}
