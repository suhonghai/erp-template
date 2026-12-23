package com.suesea.erp.infra.jpa;

import com.suesea.erp.domain.audit.AuditLog;
import com.suesea.erp.domain.audit.AuditLogRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;

/**
 * JPA-backed audit-log repository that adds specification-based filtering for admin queries.
 */
@Repository
public interface AuditLogJpaRepository extends JpaRepository<AuditLog, Long>, JpaSpecificationExecutor<AuditLog>, AuditLogRepository {

    @Override
    default Page<AuditLog> search(String actorUserId, String action, Pageable pageable) {
        Specification<AuditLog> specification = (root, query, cb) -> cb.conjunction();
        if (actorUserId != null && !actorUserId.isBlank()) {
            specification = specification.and(
                    (Specification<AuditLog>) (root, query, cb) -> cb.equal(root.get("actorUserId"), actorUserId));
        }
        if (action != null && !action.isBlank()) {
            specification = specification.and(
                    (Specification<AuditLog>) (root, query, cb) -> cb.equal(root.get("action"), action));
        }
        return findAll(specification, pageable);
    }
}
