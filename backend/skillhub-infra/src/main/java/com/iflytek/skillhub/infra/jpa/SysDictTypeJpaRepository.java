package com.iflytek.skillhub.infra.jpa;

import com.iflytek.skillhub.domain.system.SysDictType;
import com.iflytek.skillhub.domain.system.SysDictTypeRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;
import org.springframework.util.StringUtils;

import java.util.Locale;

/**
 * JPA-backed dictionary type repository with specification-based admin filtering.
 */
@Repository
public interface SysDictTypeJpaRepository extends JpaRepository<SysDictType, Long>,
        JpaSpecificationExecutor<SysDictType>, SysDictTypeRepository {

    @Override
    default Page<SysDictType> search(String search, String status, Pageable pageable) {
        Specification<SysDictType> specification = Specification.where(null);
        if (StringUtils.hasText(search)) {
            String normalized = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
            specification = specification.and((root, query, cb) -> cb.or(
                    cb.like(cb.lower(root.get("dictType")), normalized),
                    cb.like(cb.lower(root.get("dictName")), normalized)
            ));
        }
        if (StringUtils.hasText(status)) {
            specification = specification.and((root, query, cb) -> cb.equal(root.get("status"), status));
        }
        return findAll(specification, pageable);
    }
}
