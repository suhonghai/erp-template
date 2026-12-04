package com.iflytek.skillhub.service;

import com.iflytek.skillhub.domain.shared.exception.DomainNotFoundException;
import com.iflytek.skillhub.domain.system.SysNotice;
import com.iflytek.skillhub.domain.system.SysNoticeRepository;
import com.iflytek.skillhub.dto.PageResponse;
import com.iflytek.skillhub.dto.SysNoticeRequest;
import com.iflytek.skillhub.dto.SysNoticeResponse;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.Clock;
import java.time.Instant;
import java.util.List;

/**
 * Application service backing the ERP announcement management console.
 */
@Service
public class SysNoticeService {

    private static final String STATUS_PUBLISHED = "1";
    private static final String STATUS_DRAFT = "0";

    private final SysNoticeRepository noticeRepository;
    private final Clock clock;

    public SysNoticeService(SysNoticeRepository noticeRepository, Clock clock) {
        this.noticeRepository = noticeRepository;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public PageResponse<SysNoticeResponse> listNotices(String search,
                                                        String noticeType,
                                                        String status,
                                                        int page,
                                                        int size) {
        Pageable pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"));
        Page<SysNotice> result = noticeRepository.search(search, noticeType, status, pageable);
        List<SysNoticeResponse> items = result.getContent().stream()
                .map(this::toResponse)
                .toList();
        return new PageResponse<>(items, result.getTotalElements(), result.getNumber(), result.getSize());
    }

    @Transactional
    public SysNoticeResponse createNotice(SysNoticeRequest request) {
        String status = resolveStatus(request.status(), STATUS_DRAFT);
        SysNotice notice = new SysNotice(
                request.title().trim(),
                request.noticeType(),
                request.content(),
                status,
                resolvePublishedAt(status, null)
        );
        return toResponse(noticeRepository.save(notice));
    }

    @Transactional
    public SysNoticeResponse updateNotice(Long id, SysNoticeRequest request) {
        SysNotice notice = loadNotice(id);
        String status = resolveStatus(request.status(), notice.getStatus());
        notice.setTitle(request.title().trim());
        notice.setNoticeType(request.noticeType());
        notice.setContent(request.content());
        notice.setStatus(status);
        notice.setPublishedAt(resolvePublishedAt(status, notice.getPublishedAt()));
        return toResponse(noticeRepository.save(notice));
    }

    @Transactional
    public void deleteNotice(Long id) {
        noticeRepository.delete(loadNotice(id));
    }

    private SysNotice loadNotice(Long id) {
        return noticeRepository.findById(id)
                .orElseThrow(() -> new DomainNotFoundException("error.sys.notice.notFound", id));
    }

    private String resolveStatus(String requested, String fallback) {
        return StringUtils.hasText(requested) ? requested.trim() : fallback;
    }

    private Instant resolvePublishedAt(String status, Instant existing) {
        if (STATUS_PUBLISHED.equalsIgnoreCase(status) || "PUBLISHED".equalsIgnoreCase(status)) {
            return existing == null ? Instant.now(clock) : existing;
        }
        return existing;
    }

    private SysNoticeResponse toResponse(SysNotice notice) {
        return new SysNoticeResponse(
                notice.getId(),
                notice.getTitle(),
                notice.getNoticeType(),
                notice.getContent(),
                notice.getStatus(),
                notice.getPublishedAt(),
                notice.getCreatedAt()
        );
    }
}
