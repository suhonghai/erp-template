package com.iflytek.skillhub.infra.jpa;

import com.iflytek.skillhub.domain.document.SysDocument;
import com.iflytek.skillhub.domain.document.SysDocumentRepository;
import com.iflytek.skillhub.domain.document.SysDocumentStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;
import org.springframework.util.StringUtils;

import java.util.Locale;

/**
 * JPA-backed document header repository with specification-based filtering.
 */
@Repository
public interface SysDocumentJpaRepository extends JpaRepository<SysDocument, Long>,
        JpaSpecificationExecutor<SysDocument>, SysDocumentRepository {

    @Override
    default Page<SysDocument> search(String docType, SysDocumentStatus status, String search, Pageable pageable) {
        Specification<SysDocument> specification = Specification.where(null);
        if (StringUtils.hasText(docType)) {
            specification = specification.and((root, query, cb) -> cb.equal(root.get("docType"), docType.trim()));
        }
        if (status != null) {
            specification = specification.and((root, query, cb) -> cb.equal(root.get("status"), status));
        }
        if (StringUtils.hasText(search)) {
            String normalized = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
            specification = specification.and((root, query, cb) -> cb.or(
                    cb.like(cb.lower(root.get("docNo")), normalized),
                    cb.like(cb.lower(root.get("partnerName")), normalized)
            ));
        }
        return findAll(specification, pageable);
    }
}
