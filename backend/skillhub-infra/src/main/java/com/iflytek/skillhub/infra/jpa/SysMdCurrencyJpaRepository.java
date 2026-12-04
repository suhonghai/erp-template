package com.iflytek.skillhub.infra.jpa;

import com.iflytek.skillhub.domain.masterdata.SysMdCurrency;
import com.iflytek.skillhub.domain.masterdata.SysMdCurrencyRepository;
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
 * JPA-backed currency repository with specification-based admin filtering.
 */
@Repository
public interface SysMdCurrencyJpaRepository extends JpaRepository<SysMdCurrency, Long>,
        JpaSpecificationExecutor<SysMdCurrency>, SysMdCurrencyRepository {

    @Override
    default Page<SysMdCurrency> search(String search, String status, Pageable pageable) {
        Specification<SysMdCurrency> specification = (root, query, cb) -> cb.conjunction();
        if (StringUtils.hasText(search)) {
            String normalized = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
            specification = specification.and((root, query, cb) -> cb.or(
                    cb.like(cb.lower(root.get("currencyCode")), normalized),
                    cb.like(cb.lower(root.get("currencyName")), normalized)
            ));
        }
        if (StringUtils.hasText(status)) {
            specification = specification.and((root, query, cb) -> cb.equal(root.get("status"), status.trim()));
        }
        return findAll(specification, pageable);
    }

    @Override
    default List<SysMdCurrency> findOptions(String status) {
        Specification<SysMdCurrency> specification = (root, query, cb) -> cb.conjunction();
        if (StringUtils.hasText(status)) {
            specification = specification.and((root, query, cb) -> cb.equal(root.get("status"), status.trim()));
        }
        return findAll(specification, Sort.by(Sort.Direction.ASC, "currencyCode").and(Sort.by(Sort.Direction.ASC, "id")));
    }
}
