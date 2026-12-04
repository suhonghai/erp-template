package com.iflytek.skillhub.infra.jpa;

import com.iflytek.skillhub.domain.system.SysDictItem;
import com.iflytek.skillhub.domain.system.SysDictItemRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;
import org.springframework.util.StringUtils;

import java.util.Locale;

/**
 * JPA-backed dictionary item repository with specification-based admin filtering.
 */
@Repository
public interface SysDictItemJpaRepository extends JpaRepository<SysDictItem, Long>,
        JpaSpecificationExecutor<SysDictItem>, SysDictItemRepository {

    @Override
    default Page<SysDictItem> search(String dictType, String search, Pageable pageable) {
        Specification<SysDictItem> specification = Specification.where(null);
        if (StringUtils.hasText(dictType)) {
            specification = specification.and((root, query, cb) -> cb.equal(root.get("dictType"), dictType));
        }
        if (StringUtils.hasText(search)) {
            String normalized = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
            specification = specification.and((root, query, cb) -> cb.or(
                    cb.like(cb.lower(root.get("dictLabel")), normalized),
                    cb.like(cb.lower(root.get("dictValue")), normalized)
            ));
        }
        return findAll(specification, pageable);
    }
}
