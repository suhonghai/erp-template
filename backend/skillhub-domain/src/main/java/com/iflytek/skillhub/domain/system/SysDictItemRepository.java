package com.iflytek.skillhub.domain.system;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.List;
import java.util.Optional;

/**
 * Domain repository port for ERP dictionary items.
 */
public interface SysDictItemRepository {

    Optional<SysDictItem> findById(Long id);

    Page<SysDictItem> search(String dictType, String search, Pageable pageable);

    List<SysDictItem> findByDictTypeOrderBySortOrderAscIdAsc(String dictType);

    SysDictItem save(SysDictItem dictItem);

    void delete(SysDictItem dictItem);
}
