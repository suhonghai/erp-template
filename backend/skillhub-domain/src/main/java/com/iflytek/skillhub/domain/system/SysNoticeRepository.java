package com.iflytek.skillhub.domain.system;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.Optional;

/**
 * Domain repository port for ERP announcements.
 */
public interface SysNoticeRepository {

    Optional<SysNotice> findById(Long id);

    Page<SysNotice> search(String search, String noticeType, String status, Pageable pageable);

    SysNotice save(SysNotice notice);

    void delete(SysNotice notice);
}
