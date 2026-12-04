package com.iflytek.skillhub.controller.admin;

import com.iflytek.skillhub.controller.BaseApiController;
import com.iflytek.skillhub.dto.ApiResponse;
import com.iflytek.skillhub.dto.ApiResponseFactory;
import com.iflytek.skillhub.dto.PageResponse;
import com.iflytek.skillhub.dto.SysConfigRequest;
import com.iflytek.skillhub.dto.SysConfigResponse;
import com.iflytek.skillhub.service.SysConfigService;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Administrative endpoints for managing ERP system parameters.
 */
@RestController
@RequestMapping("/api/v1/admin/configs")
public class SysConfigController extends BaseApiController {

    private final SysConfigService sysConfigService;

    public SysConfigController(SysConfigService sysConfigService, ApiResponseFactory responseFactory) {
        super(responseFactory);
        this.sysConfigService = sysConfigService;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<PageResponse<SysConfigResponse>> listConfigs(
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ok("response.success.read", sysConfigService.listConfigs(search, page, size));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<SysConfigResponse> createConfig(@Valid @RequestBody SysConfigRequest request) {
        return ok("response.success.created", sysConfigService.createConfig(request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<SysConfigResponse> updateConfig(@PathVariable Long id,
                                                        @Valid @RequestBody SysConfigRequest request) {
        return ok("response.success.updated", sysConfigService.updateConfig(id, request));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<Void> deleteConfig(@PathVariable Long id) {
        sysConfigService.deleteConfig(id);
        return ok("response.success.deleted", null);
    }
}
