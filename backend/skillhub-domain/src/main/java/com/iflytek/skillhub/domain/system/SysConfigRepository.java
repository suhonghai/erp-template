package com.iflytek.skillhub.domain.system;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.Optional;

/**
 * Domain repository port for ERP system parameters.
 */
public interface SysConfigRepository {

    Optional<SysConfig> findById(Long id);

    Optional<SysConfig> findByConfigKey(String configKey);

    Page<SysConfig> search(String search, Pageable pageable);

    SysConfig save(SysConfig config);

    void delete(SysConfig config);
}
