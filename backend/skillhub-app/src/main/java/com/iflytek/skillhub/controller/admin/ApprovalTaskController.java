package com.iflytek.skillhub.controller.admin;

import com.iflytek.skillhub.auth.rbac.PlatformPrincipal;
import com.iflytek.skillhub.controller.BaseApiController;
import com.iflytek.skillhub.dto.ApprovalTaskResponse;
import com.iflytek.skillhub.dto.ApiResponse;
import com.iflytek.skillhub.dto.ApiResponseFactory;
import com.iflytek.skillhub.dto.PageResponse;
import com.iflytek.skillhub.service.ApprovalService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Set;

/**
 * Endpoints exposing the approval tasks of the current user.
 *
 * <p>★ This is the only approval endpoint every logged-in user may call: the
 * inbox is filtered by the roles of the caller, so no extra role is needed.
 */
@RestController
@RequestMapping("/api/v1/admin/approval-tasks")
public class ApprovalTaskController extends BaseApiController {

    private final ApprovalService approvalService;

    public ApprovalTaskController(ApprovalService approvalService,
                                  ApiResponseFactory responseFactory) {
        super(responseFactory);
        this.approvalService = approvalService;
    }

    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public ApiResponse<PageResponse<ApprovalTaskResponse>> listTasks(
            @AuthenticationPrincipal PlatformPrincipal principal,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ok("response.success.read", approvalService.listTasks(
                principal == null ? null : principal.userId(),
                principal == null ? Set.of() : principal.platformRoles(),
                page,
                size));
    }
}
