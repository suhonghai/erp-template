package com.iflytek.skillhub.service;

import com.iflytek.skillhub.domain.shared.exception.DomainBadRequestException;
import com.iflytek.skillhub.domain.shared.exception.DomainNotFoundException;
import com.iflytek.skillhub.domain.system.SysConfig;
import com.iflytek.skillhub.domain.system.SysConfigRepository;
import com.iflytek.skillhub.dto.PageResponse;
import com.iflytek.skillhub.dto.SysConfigRequest;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class SysConfigServiceTest {

    private final SysConfigRepository configRepository = mock(SysConfigRepository.class);
    private final SysConfigService service = new SysConfigService(configRepository);

    @Test
    void listConfigs_returnsPagedConfigs() {
        SysConfig config = config(1L, "erp.page.size", "20", "分页大小");
        PageRequest pageable = PageRequest.of(0, 20, Sort.by(Sort.Direction.DESC, "createdAt"));
        when(configRepository.search("page", pageable)).thenReturn(new PageImpl<>(List.of(config), pageable, 1));

        PageResponse<?> response = service.listConfigs("page", 0, 20);

        assertThat(response.total()).isEqualTo(1);
        assertThat(response.items().get(0)).extracting("id", "configKey", "configValue", "configName")
                .containsExactly(1L, "erp.page.size", "20", "分页大小");
    }

    @Test
    void createConfig_persistsNewConfig() {
        when(configRepository.findByConfigKey("erp.page.size")).thenReturn(Optional.empty());
        when(configRepository.save(any(SysConfig.class))).thenAnswer(invocation -> {
            SysConfig saved = invocation.getArgument(0);
            ReflectionTestUtils.setField(saved, "id", 3L);
            return saved;
        });

        var response = service.createConfig(
                new SysConfigRequest("erp.page.size", "20", "分页大小", "备注"));

        assertThat(response.id()).isEqualTo(3L);
        assertThat(response.configKey()).isEqualTo("erp.page.size");
        assertThat(response.configValue()).isEqualTo("20");
    }

    @Test
    void createConfig_withDuplicateKey_throwsBadRequest() {
        when(configRepository.findByConfigKey("erp.page.size"))
                .thenReturn(Optional.of(config(1L, "erp.page.size", "20", "分页大小")));

        assertThrows(DomainBadRequestException.class,
                () -> service.createConfig(new SysConfigRequest("erp.page.size", "50", "分页大小", null)));

        verify(configRepository, never()).save(any(SysConfig.class));
    }

    @Test
    void updateConfig_withUnknownId_throwsNotFound() {
        when(configRepository.findById(42L)).thenReturn(Optional.empty());

        assertThrows(DomainNotFoundException.class,
                () -> service.updateConfig(42L, new SysConfigRequest("erp.page.size", "50", "分页大小", null)));
    }

    @Test
    void updateConfig_updatesPersistedValues() {
        SysConfig config = config(1L, "erp.page.size", "20", "分页大小");
        when(configRepository.findById(1L)).thenReturn(Optional.of(config));
        when(configRepository.findByConfigKey("erp.page.size")).thenReturn(Optional.of(config));
        when(configRepository.save(config)).thenReturn(config);

        var response = service.updateConfig(1L, new SysConfigRequest("erp.page.size", "50", "新名称", null));

        assertThat(response.configValue()).isEqualTo("50");
        assertThat(response.configName()).isEqualTo("新名称");
    }

    @Test
    void deleteConfig_removesExistingConfig() {
        SysConfig config = config(1L, "erp.page.size", "20", "分页大小");
        when(configRepository.findById(1L)).thenReturn(Optional.of(config));

        service.deleteConfig(1L);

        verify(configRepository).delete(config);
    }

    private SysConfig config(Long id, String key, String value, String name) {
        SysConfig entity = new SysConfig(key, value, name, null);
        ReflectionTestUtils.setField(entity, "id", id);
        return entity;
    }
}
