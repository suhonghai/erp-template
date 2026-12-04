package com.iflytek.skillhub.domain.masterdata;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.List;
import java.util.Optional;

/**
 * Domain repository port for ERP warehouses.
 */
public interface SysMdWarehouseRepository {

    Optional<SysMdWarehouse> findById(Long id);

    Optional<SysMdWarehouse> findByWarehouseCode(String warehouseCode);

    Page<SysMdWarehouse> search(String search, String status, Pageable pageable);

    List<SysMdWarehouse> findOptions(String status);

    SysMdWarehouse save(SysMdWarehouse warehouse);

    void delete(SysMdWarehouse warehouse);
}
