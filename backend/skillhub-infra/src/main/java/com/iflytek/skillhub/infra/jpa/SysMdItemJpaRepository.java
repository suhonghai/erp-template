package com.iflytek.skillhub.infra.jpa;

import com.iflytek.skillhub.domain.masterdata.SysMdItem;
import com.iflytek.skillhub.domain.masterdata.SysMdItemRepository;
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
 * JPA-backed item repository with specification-based admin filtering.
 */
@Repository
public interface SysMdItemJpaRepository extends JpaRepository<SysMdItem, Long>,
        JpaSpecificationExecutor<SysMdItem>, SysMdItemRepository {

    @Override
    default Page<SysMdItem> search(String category, String search, String status, Pageable pageable) {
        Specification<SysMdItem> specification = (root, query, cb) -> cb.conjunction();
        if (StringUtils.hasText(category)) {
            specification = specification.and((root, query, cb) -> cb.equal(root.get("category"), category.trim()));
        }
        if (StringUtils.hasText(search)) {
            String normalized = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
            specification = specification.and((root, query, cb) -> cb.or(
                    cb.like(cb.lower(root.get("itemCode")), normalized),
                    cb.like(cb.lower(root.get("itemName")), normalized),
                    cb.like(cb.lower(root.get("barcode")), normalized)
            ));
        }
        if (StringUtils.hasText(status)) {
            specification = specification.and((root, query, cb) -> cb.equal(root.get("status"), status.trim()));
        }
        return findAll(specification, pageable);
    }

    @Override
    default List<SysMdItem> findOptions(String category, String status) {
        Specification<SysMdItem> specification = (root, query, cb) -> cb.conjunction();
        if (StringUtils.hasText(category)) {
            specification = specification.and((root, query, cb) -> cb.equal(root.get("category"), category.trim()));
        }
        if (StringUtils.hasText(status)) {
            specification = specification.and((root, query, cb) -> cb.equal(root.get("status"), status.trim()));
        }
        return findAll(specification, Sort.by(Sort.Direction.ASC, "itemCode").and(Sort.by(Sort.Direction.ASC, "id")));
    }
}
