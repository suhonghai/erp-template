package com.iflytek.skillhub.domain.masterdata;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.List;
import java.util.Optional;

/**
 * Domain repository port for ERP items / materials.
 */
public interface SysMdItemRepository {

    Optional<SysMdItem> findById(Long id);

    Optional<SysMdItem> findByItemCode(String itemCode);

    Page<SysMdItem> search(String category, String search, String status, Pageable pageable);

    List<SysMdItem> findOptions(String category, String status);

    SysMdItem save(SysMdItem item);

    void delete(SysMdItem item);
}
