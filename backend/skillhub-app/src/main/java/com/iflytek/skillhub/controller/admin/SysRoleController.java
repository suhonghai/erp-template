package com.iflytek.skillhub.controller.admin;

import com.iflytek.skillhub.controller.BaseApiController;
import com.iflytek.skillhub.dto.ApiResponse;
import com.iflytek.skillhub.dto.ApiResponseFactory;
import com.iflytek.skillhub.dto.PageResponse;
import com.iflytek.skillhub.dto.SysRolePermissionsRequest;
import com.iflytek.skillhub.dto.SysRoleRequest;
import com.iflytek.skillhub.dto.SysRoleResponse;
import com.iflytek.skillhub.service.SysRoleService;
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

import java.util.List;

/**
 * Administrative endpoints for managing ERP roles and their permission bindings.
 */
@RestController
@RequestMapping("/api/v1/admin/roles")
public class SysRoleController extends BaseApiController {

    private final SysRoleService sysRoleService;

    public SysRoleController(SysRoleService sysRoleService, ApiResponseFactory responseFactory) {
        super(responseFactory);
        this.sysRoleService = sysRoleService;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<PageResponse<SysRoleResponse>> listRoles(
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ok("response.success.read", sysRoleService.listRoles(search, page, size));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<SysRoleResponse> createRole(@Valid @RequestBody SysRoleRequest request) {
        return ok("response.success.created", sysRoleService.createRole(request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<SysRoleResponse> updateRole(@PathVariable Long id,
                                                   @Valid @RequestBody SysRoleRequest request) {
        return ok("response.success.updated", sysRoleService.updateRole(id, request));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<Void> deleteRole(@PathVariable Long id) {
        sysRoleService.deleteRole(id);
        return ok("response.success.deleted", null);
    }

    @GetMapping("/{id}/permissions")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<List<String>> listRolePermissions(@PathVariable Long id) {
        return ok("response.success.read", sysRoleService.listRolePermissions(id));
    }

    @PutMapping("/{id}/permissions")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<List<String>> updateRolePermissions(@PathVariable Long id,
                                                           @Valid @RequestBody SysRolePermissionsRequest request) {
        return ok("response.success.updated", sysRoleService.updateRolePermissions(id, request.permissions()));
    }

}
