package com.suesea.erp.controller.admin;

import com.suesea.erp.controller.BaseApiController;
import com.suesea.erp.dto.ApiResponse;
import com.suesea.erp.dto.ApiResponseFactory;
import com.suesea.erp.dto.SysPermissionResponse;
import com.suesea.erp.service.SysRoleService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Administrative endpoint exposing the platform permission catalog.
 */
@RestController
@RequestMapping("/api/v1/admin/permissions")
public class SysPermissionController extends BaseApiController {

    private final SysRoleService sysRoleService;

    public SysPermissionController(SysRoleService sysRoleService, ApiResponseFactory responseFactory) {
        super(responseFactory);
        this.sysRoleService = sysRoleService;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<List<SysPermissionResponse>> listPermissions(
            @RequestParam(required = false) String search) {
        return ok("response.success.read", sysRoleService.listPermissions(search));
    }
}
