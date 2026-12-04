package com.iflytek.skillhub.domain.masterdata;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.List;
import java.util.Optional;

/**
 * Domain repository port for ERP units of measure.
 */
public interface SysMdUnitRepository {

    Optional<SysMdUnit> findById(Long id);

    Optional<SysMdUnit> findByUnitCode(String unitCode);

    Page<SysMdUnit> search(String search, String status, Pageable pageable);

    List<SysMdUnit> findOptions(String status);

    SysMdUnit save(SysMdUnit unit);

    void delete(SysMdUnit unit);
}
