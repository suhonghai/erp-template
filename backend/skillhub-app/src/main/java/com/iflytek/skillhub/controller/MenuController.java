package com.iflytek.skillhub.controller;

import com.iflytek.skillhub.auth.rbac.PlatformPrincipal;
import com.iflytek.skillhub.dto.ApiResponse;
import com.iflytek.skillhub.dto.ApiResponseFactory;
import com.iflytek.skillhub.dto.SysMenuTreeResponse;
import com.iflytek.skillhub.service.SysMenuService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Read-only endpoint that returns the menu tree the current user may access.
 *
 * <p>The frontend turns this tree into its routes. The endpoint therefore
 * never fails: when the menu data cannot be read the frontend falls back to
 * its static route table, so an empty tree is returned instead of an error.
 */
@RestController
@RequestMapping("/api/v1/auth")
public class MenuController extends BaseApiController {

    private static final Logger log = LoggerFactory.getLogger(MenuController.class);

    private final SysMenuService sysMenuService;

    public MenuController(SysMenuService sysMenuService, ApiResponseFactory responseFactory) {
        super(responseFactory);
        this.sysMenuService = sysMenuService;
    }

    @GetMapping("/menu")
    public ApiResponse<List<SysMenuTreeResponse>> currentUserMenu(@AuthenticationPrincipal PlatformPrincipal principal) {
        try {
            String userId = principal == null ? null : principal.userId();
            return ok("response.success.read", sysMenuService.userMenuTree(userId));
        } catch (RuntimeException ex) {
            log.warn("Unable to build the menu tree for the current user: {}", ex.getMessage());
            return ok("response.success.read", List.of());
        }
    }
}
