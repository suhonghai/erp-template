package com.suesea.erp.service;

import com.suesea.erp.domain.shared.exception.DomainBadRequestException;
import com.suesea.erp.domain.shared.exception.DomainNotFoundException;
import com.suesea.erp.domain.system.SysConfig;
import com.suesea.erp.domain.system.SysConfigRepository;
import com.suesea.erp.dto.PageResponse;
import com.suesea.erp.dto.SysConfigRequest;
import com.suesea.erp.dto.SysConfigResponse;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Application service backing the ERP system parameter management console.
 */
@Service
public class SysConfigService {

    private final SysConfigRepository configRepository;

    public SysConfigService(SysConfigRepository configRepository) {
        this.configRepository = configRepository;
    }

    @Transactional(readOnly = true)
    public PageResponse<SysConfigResponse> listConfigs(String search, int page, int size) {
        Pageable pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"));
        Page<SysConfig> result = configRepository.search(search, pageable);
        List<SysConfigResponse> items = result.getContent().stream()
                .map(this::toResponse)
                .toList();
        return new PageResponse<>(items, result.getTotalElements(), result.getNumber(), result.getSize());
    }

    @Transactional
    public SysConfigResponse createConfig(SysConfigRequest request) {
        String configKey = request.configKey().trim();
        if (configRepository.findByConfigKey(configKey).isPresent()) {
            throw new DomainBadRequestException("error.sys.config.duplicate", configKey);
        }
        SysConfig config = new SysConfig(
                configKey,
                request.configValue(),
                request.configName(),
                request.remark()
        );
        return toResponse(configRepository.save(config));
    }

    @Transactional
    public SysConfigResponse updateConfig(Long id, SysConfigRequest request) {
        SysConfig config = loadConfig(id);
        String configKey = request.configKey().trim();
        configRepository.findByConfigKey(configKey)
                .filter(existing -> !existing.getId().equals(id))
                .ifPresent(existing -> {
                    throw new DomainBadRequestException("error.sys.config.duplicate", configKey);
                });
        config.setConfigKey(configKey);
        config.setConfigValue(request.configValue());
        config.setConfigName(request.configName());
        config.setRemark(request.remark());
        return toResponse(configRepository.save(config));
    }

    @Transactional
    public void deleteConfig(Long id) {
        configRepository.delete(loadConfig(id));
    }

    private SysConfig loadConfig(Long id) {
        return configRepository.findById(id)
                .orElseThrow(() -> new DomainNotFoundException("error.sys.config.notFound", id));
    }

    private SysConfigResponse toResponse(SysConfig config) {
        return new SysConfigResponse(
                config.getId(),
                config.getConfigKey(),
                config.getConfigValue(),
                config.getConfigName(),
                config.getRemark()
        );
    }
}
