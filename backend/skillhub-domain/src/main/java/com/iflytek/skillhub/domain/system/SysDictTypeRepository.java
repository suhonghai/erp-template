package com.iflytek.skillhub.domain.system;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.Optional;

/**
 * Domain repository port for ERP dictionary types.
 */
public interface SysDictTypeRepository {

    Optional<SysDictType> findById(Long id);

    Optional<SysDictType> findByDictType(String dictType);

    Page<SysDictType> search(String search, String status, Pageable pageable);

    SysDictType save(SysDictType dictType);

    void delete(SysDictType dictType);
}
