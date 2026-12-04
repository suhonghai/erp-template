package com.iflytek.skillhub.domain.system;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.Optional;

/**
 * Domain repository port for ERP job positions.
 */
public interface SysPostRepository {

    Optional<SysPost> findById(Long id);

    Optional<SysPost> findByPostCode(String postCode);

    Page<SysPost> search(String search, Pageable pageable);

    SysPost save(SysPost post);

    void delete(SysPost post);
}
