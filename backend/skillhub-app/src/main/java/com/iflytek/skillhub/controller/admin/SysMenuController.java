package com.iflytek.skillhub.controller.admin;

import com.iflytek.skillhub.controller.BaseApiController;
import com.iflytek.skillhub.dto.ApiResponse;
import com.iflytek.skillhub.dto.ApiResponseFactory;
import com.iflytek.skillhub.dto.SysMenuRequest;
import com.iflytek.skillhub.dto.SysMenuResponse;
import com.iflytek.skillhub.dto.SysMenuTreeResponse;
import com.iflytek.skillhub.service.SysMenuService;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Administrative endpoints for managing the ERP menu tree.
 *
 * <p>These endpoints are the write side of the menu management console; the
 * read side that the frontend uses to build its routes lives in
 * {@code MenuController} under {@code /api/v1/auth/menu}.
 */
@RestController
@RequestMapping("/api/v1/admin/menus")
public class SysMenuController extends BaseApiController {

    private final SysMenuService sysMenuService;

    public SysMenuController(SysMenuService sysMenuService, ApiResponseFactory responseFactory) {
        super(responseFactory);
        this.sysMenuService = sysMenuService;
    }

    @GetMapping("/tree")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<List<SysMenuTreeResponse>> menuTree() {
        return ok("response.success.read", sysMenuService.menuTree());
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<SysMenuResponse> createMenu(@Valid @RequestBody SysMenuRequest request) {
        return ok("response.success.created", sysMenuService.createMenu(request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<SysMenuResponse> updateMenu(@PathVariable Long id,
                                                    @Valid @RequestBody SysMenuRequest request) {
        return ok("response.success.updated", sysMenuService.updateMenu(id, request));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<Void> deleteMenu(@PathVariable Long id) {
        sysMenuService.deleteMenu(id);
        return ok("response.success.deleted", null);
    }
}
