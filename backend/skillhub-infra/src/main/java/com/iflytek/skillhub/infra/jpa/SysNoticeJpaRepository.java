package com.iflytek.skillhub.infra.jpa;

import com.iflytek.skillhub.domain.system.SysNotice;
import com.iflytek.skillhub.domain.system.SysNoticeRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;
import org.springframework.util.StringUtils;

import java.util.Locale;

/**
 * JPA-backed announcement repository with specification-based admin filtering.
 */
@Repository
public interface SysNoticeJpaRepository extends JpaRepository<SysNotice, Long>,
        JpaSpecificationExecutor<SysNotice>, SysNoticeRepository {

    @Override
    default Page<SysNotice> search(String search, String noticeType, String status, Pageable pageable) {
        Specification<SysNotice> specification = Specification.where(null);
        if (StringUtils.hasText(search)) {
            String normalized = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
            specification = specification.and((root, query, cb) -> cb.or(
                    cb.like(cb.lower(root.get("title")), normalized),
                    cb.like(cb.lower(root.get("content")), normalized)
            ));
        }
        if (StringUtils.hasText(noticeType)) {
            specification = specification.and((root, query, cb) -> cb.equal(root.get("noticeType"), noticeType));
        }
        if (StringUtils.hasText(status)) {
            specification = specification.and((root, query, cb) -> cb.equal(root.get("status"), status));
        }
        return findAll(specification, pageable);
    }
}
