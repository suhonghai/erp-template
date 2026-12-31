package com.suesea.erp.service;

import com.suesea.erp.domain.attachment.SysAttachment;
import com.suesea.erp.domain.attachment.SysAttachmentRepository;
import com.suesea.erp.domain.shared.exception.DomainBadRequestException;
import com.suesea.erp.domain.shared.exception.DomainNotFoundException;
import com.suesea.erp.storage.ObjectStorageService;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AttachmentServiceTest {

    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-12-31T00:00:00Z"), ZoneOffset.UTC);

    private final SysAttachmentRepository attachmentRepository = mock(SysAttachmentRepository.class);
    private final ObjectStorageService storageService = mock(ObjectStorageService.class);
    private final AttachmentService service = new AttachmentService(attachmentRepository, storageService, CLOCK);

    @Test
    void upload_storesObjectAndReturnsDownloadUrl() {
        MockMultipartFile file = new MockMultipartFile(
                "file", "报价单.PDF", "application/pdf", "hello".getBytes());
        when(attachmentRepository.save(any(SysAttachment.class))).thenAnswer(invocation -> {
            SysAttachment saved = invocation.getArgument(0);
            ReflectionTestUtils.setField(saved, "id", 12L);
            return saved;
        });

        var response = service.upload(file, "docker-admin");

        assertThat(response.id()).isEqualTo(12L);
        assertThat(response.name()).isEqualTo("报价单.PDF");
        assertThat(response.url()).isEqualTo("/api/v1/attachments/12");
        assertThat(response.contentType()).isEqualTo("application/pdf");
        // 关键：文件扩展名保留，key 按 attachments/年/月/ 分目录
        ArgumentCaptor<String> keyCaptor = ArgumentCaptor.forClass(String.class);
        verify(storageService).putObject(keyCaptor.capture(), any(), eq(5L), eq("application/pdf"));
        assertThat(keyCaptor.getValue()).startsWith("attachments/").endsWith(".pdf");
    }

    @Test
    void upload_withEmptyFile_throwsBadRequest() {
        MockMultipartFile empty = new MockMultipartFile("file", "empty.txt", "text/plain", new byte[0]);

        assertThrows(DomainBadRequestException.class, () -> service.upload(empty, "docker-admin"));

        verify(attachmentRepository, never()).save(any(SysAttachment.class));
    }

    @Test
    void upload_withOversizedFile_throwsBadRequest() {
        MockMultipartFile huge = mock(MockMultipartFile.class);
        when(huge.isEmpty()).thenReturn(false);
        when(huge.getSize()).thenReturn(101L * 1024 * 1024);

        assertThrows(DomainBadRequestException.class, () -> service.upload(huge, "docker-admin"));

        verify(storageService, never()).putObject(anyString(), any(), anyLong(), anyString());
    }

    @Test
    void load_withUnknownId_throwsNotFound() {
        when(attachmentRepository.findByIdAndUploadedBy(99L, "docker-admin")).thenReturn(Optional.empty());

        assertThrows(DomainNotFoundException.class, () -> service.load(99L, "docker-admin"));
    }

    @Test
    void load_withForeignOwner_throwsNotFound() {
        // ★ 归属校验：别人上传的文件，即使 id 存在也必须 404（见 code-review-2026-12-31.md #2）
        when(attachmentRepository.findByIdAndUploadedBy(5L, "alice")).thenReturn(Optional.empty());

        assertThrows(DomainNotFoundException.class, () -> service.load(5L, "alice"));
    }
}
