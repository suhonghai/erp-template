package com.iflytek.skillhub.infra.jpa;

import com.iflytek.skillhub.domain.masterdata.SysMdPartner;
import com.iflytek.skillhub.domain.masterdata.SysMdPartnerRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;
import org.springframework.util.StringUtils;

import java.util.List;
import java.util.Locale;

/**
 * JPA-backed partner repository with specification-based admin filtering.
 */
@Repository
public interface SysMdPartnerJpaRepository extends JpaRepository<SysMdPartner, Long>,
        JpaSpecificationExecutor<SysMdPartner>, SysMdPartnerRepository {

    @Override
    default Page<SysMdPartner> search(String partnerType, String search, String status, Pageable pageable) {
        Specification<SysMdPartner> specification = (root, query, cb) -> cb.conjunction();
        if (StringUtils.hasText(partnerType)) {
            specification = specification.and((root, query, cb) -> cb.equal(root.get("partnerType"), partnerType.trim()));
        }
        if (StringUtils.hasText(search)) {
            String normalized = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
            specification = specification.and((root, query, cb) -> cb.or(
                    cb.like(cb.lower(root.get("partnerCode")), normalized),
                    cb.like(cb.lower(root.get("partnerName")), normalized)
            ));
        }
        if (StringUtils.hasText(status)) {
            specification = specification.and((root, query, cb) -> cb.equal(root.get("status"), status.trim()));
        }
        return findAll(specification, pageable);
    }

    @Override
    default List<SysMdPartner> findOptions(String partnerType, String status) {
        Specification<SysMdPartner> specification = (root, query, cb) -> cb.conjunction();
        if (StringUtils.hasText(partnerType)) {
            specification = specification.and((root, query, cb) -> cb.equal(root.get("partnerType"), partnerType.trim()));
        }
        if (StringUtils.hasText(status)) {
            specification = specification.and((root, query, cb) -> cb.equal(root.get("status"), status.trim()));
        }
        return findAll(specification, Sort.by(Sort.Direction.ASC, "partnerCode").and(Sort.by(Sort.Direction.ASC, "id")));
    }
}
