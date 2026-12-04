package com.iflytek.skillhub.controller.admin;

import com.iflytek.skillhub.controller.BaseApiController;
import com.iflytek.skillhub.dto.ApiResponse;
import com.iflytek.skillhub.dto.ApiResponseFactory;
import com.iflytek.skillhub.dto.RoleMenuIdsRequest;
import com.iflytek.skillhub.service.SysMenuService;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Administrative endpoints for the menus granted to a role.
 *
 * <p>Saving is a full replacement: the identifiers submitted by the caller
 * become the complete set of menus the role may see.
 */
@RestController
@RequestMapping("/api/v1/admin/roles")
public class SysRoleMenuController extends BaseApiController {

    private final SysMenuService sysMenuService;

    public SysRoleMenuController(SysMenuService sysMenuService, ApiResponseFactory responseFactory) {
        super(responseFactory);
        this.sysMenuService = sysMenuService;
    }

    @GetMapping("/{id}/menus")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<List<Long>> listRoleMenus(@PathVariable Long id) {
        return ok("response.success.read", sysMenuService.listRoleMenuIds(id));
    }

    @PutMapping("/{id}/menus")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<List<Long>> updateRoleMenus(@PathVariable Long id,
                                                    @Valid @RequestBody RoleMenuIdsRequest request) {
        return ok("response.success.updated", sysMenuService.updateRoleMenus(id, request.menuIds()));
    }
}
