package com.iflytek.skillhub.service;

import com.iflytek.skillhub.domain.shared.exception.DomainNotFoundException;
import com.iflytek.skillhub.domain.system.SysNotice;
import com.iflytek.skillhub.domain.system.SysNoticeRepository;
import com.iflytek.skillhub.dto.PageResponse;
import com.iflytek.skillhub.dto.SysNoticeRequest;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class SysNoticeServiceTest {

    private static final Instant FIXED_NOW = Instant.parse("2026-12-04T10:00:00Z");

    private final SysNoticeRepository noticeRepository = mock(SysNoticeRepository.class);
    private final SysNoticeService service = new SysNoticeService(
            noticeRepository,
            Clock.fixed(FIXED_NOW, ZoneOffset.UTC));

    @Test
    void listNotices_returnsPagedNotices() {
        SysNotice notice = notice(1L, "系统升级公告", "SYSTEM", "0", null);
        PageRequest pageable = PageRequest.of(0, 20, Sort.by(Sort.Direction.DESC, "createdAt"));
        when(noticeRepository.search("升级", "SYSTEM", "0", pageable))
                .thenReturn(new PageImpl<>(List.of(notice), pageable, 1));

        PageResponse<?> response = service.listNotices("升级", "SYSTEM", "0", 0, 20);

        assertThat(response.total()).isEqualTo(1);
        assertThat(response.items().get(0)).extracting("id", "title", "noticeType", "status")
                .containsExactly(1L, "系统升级公告", "SYSTEM", "0");
    }

    @Test
    void createNotice_defaultsToDraftStatus() {
        when(noticeRepository.save(any(SysNotice.class))).thenAnswer(invocation -> {
            SysNotice saved = invocation.getArgument(0);
            ReflectionTestUtils.setField(saved, "id", 5L);
            return saved;
        });

        var response = service.createNotice(new SysNoticeRequest("系统升级公告", "SYSTEM", "正文", null));

        assertThat(response.status()).isEqualTo("0");
        assertThat(response.publishedAt()).isNull();
    }

    @Test
    void createNotice_withPublishedStatus_setsPublishedAt() {
        when(noticeRepository.save(any(SysNotice.class))).thenAnswer(invocation -> invocation.getArgument(0));

        var response = service.createNotice(new SysNoticeRequest("系统升级公告", "SYSTEM", "正文", "1"));

        assertThat(response.publishedAt()).isEqualTo(FIXED_NOW);
    }

    @Test
    void updateNotice_withUnknownId_throwsNotFound() {
        when(noticeRepository.findById(11L)).thenReturn(Optional.empty());

        assertThrows(DomainNotFoundException.class,
                () -> service.updateNotice(11L, new SysNoticeRequest("标题", "SYSTEM", "正文", "0")));
    }

    @Test
    void updateNotice_publishesExistingDraft() {
        SysNotice notice = notice(1L, "系统升级公告", "SYSTEM", "0", null);
        when(noticeRepository.findById(1L)).thenReturn(Optional.of(notice));
        when(noticeRepository.save(notice)).thenReturn(notice);

        var response = service.updateNotice(1L, new SysNoticeRequest("系统升级公告", "SYSTEM", "新正文", "1"));

        assertThat(response.status()).isEqualTo("1");
        assertThat(response.publishedAt()).isEqualTo(FIXED_NOW);
        verify(noticeRepository).save(notice);
    }

    @Test
    void deleteNotice_removesExistingNotice() {
        SysNotice notice = notice(1L, "系统升级公告", "SYSTEM", "0", null);
        when(noticeRepository.findById(1L)).thenReturn(Optional.of(notice));

        service.deleteNotice(1L);

        verify(noticeRepository).delete(notice);
    }

    private SysNotice notice(Long id, String title, String type, String status, Instant publishedAt) {
        SysNotice entity = new SysNotice(title, type, "正文", status, publishedAt);
        ReflectionTestUtils.setField(entity, "id", id);
        ReflectionTestUtils.setField(entity, "createdAt", Instant.parse("2026-12-04T09:00:00Z"));
        ReflectionTestUtils.setField(entity, "updatedAt", Instant.parse("2026-12-04T09:00:00Z"));
        return entity;
    }
}
