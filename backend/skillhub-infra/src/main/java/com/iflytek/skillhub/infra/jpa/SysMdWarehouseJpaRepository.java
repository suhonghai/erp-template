package com.iflytek.skillhub.infra.jpa;

import com.iflytek.skillhub.domain.masterdata.SysMdWarehouse;
import com.iflytek.skillhub.domain.masterdata.SysMdWarehouseRepository;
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
 * JPA-backed warehouse repository with specification-based admin filtering.
 */
@Repository
public interface SysMdWarehouseJpaRepository extends JpaRepository<SysMdWarehouse, Long>,
        JpaSpecificationExecutor<SysMdWarehouse>, SysMdWarehouseRepository {

    @Override
    default Page<SysMdWarehouse> search(String search, String status, Pageable pageable) {
        Specification<SysMdWarehouse> specification = (root, query, cb) -> cb.conjunction();
        if (StringUtils.hasText(search)) {
            String normalized = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
            specification = specification.and((root, query, cb) -> cb.or(
                    cb.like(cb.lower(root.get("warehouseCode")), normalized),
                    cb.like(cb.lower(root.get("warehouseName")), normalized)
            ));
        }
        if (StringUtils.hasText(status)) {
            specification = specification.and((root, query, cb) -> cb.equal(root.get("status"), status.trim()));
        }
        return findAll(specification, pageable);
    }

    @Override
    default List<SysMdWarehouse> findOptions(String status) {
        Specification<SysMdWarehouse> specification = (root, query, cb) -> cb.conjunction();
        if (StringUtils.hasText(status)) {
            specification = specification.and((root, query, cb) -> cb.equal(root.get("status"), status.trim()));
        }
        return findAll(specification, Sort.by(Sort.Direction.ASC, "warehouseCode").and(Sort.by(Sort.Direction.ASC, "id")));
    }
}
