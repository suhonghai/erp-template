package com.iflytek.skillhub.controller.admin;

import com.iflytek.skillhub.auth.rbac.PlatformPrincipal;
import com.iflytek.skillhub.controller.BaseApiController;
import com.iflytek.skillhub.dto.ApprovalActionRequest;
import com.iflytek.skillhub.dto.ApprovalInstanceResponse;
import com.iflytek.skillhub.dto.ApprovalInstanceSubmitRequest;
import com.iflytek.skillhub.dto.ApprovalRecordResponse;
import com.iflytek.skillhub.dto.ApiResponse;
import com.iflytek.skillhub.dto.ApiResponseFactory;
import com.iflytek.skillhub.dto.PageResponse;
import com.iflytek.skillhub.service.ApprovalService;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Set;

/**
 * Administrative endpoints for approval instances.
 *
 * <p>Listing and reading instances is restricted to administrators, while the
 * actions (submit / approve / reject / cancel) are open to every logged-in
 * user: whether the caller may act on the current node is decided by the
 * domain service through the role of the node.
 */
@RestController
@RequestMapping("/api/v1/admin/approval-instances")
public class ApprovalInstanceController extends BaseApiController {

    private final ApprovalService approvalService;

    public ApprovalInstanceController(ApprovalService approvalService,
                                      ApiResponseFactory responseFactory) {
        super(responseFactory);
        this.approvalService = approvalService;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<PageResponse<ApprovalInstanceResponse>> listInstances(
            @RequestParam(required = false) String docType,
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ok("response.success.read",
                approvalService.listInstances(docType, status, page, size));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<ApprovalInstanceResponse> getInstance(@PathVariable Long id) {
        return ok("response.success.read", approvalService.getInstance(id));
    }

    @GetMapping("/{id}/records")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<List<ApprovalRecordResponse>> listRecords(@PathVariable Long id) {
        return ok("response.success.read", approvalService.listRecords(id));
    }

    @PostMapping
    @PreAuthorize("isAuthenticated()")
    public ApiResponse<ApprovalInstanceResponse> submitInstance(
            @AuthenticationPrincipal PlatformPrincipal principal,
            @Valid @RequestBody ApprovalInstanceSubmitRequest request) {
        return ok("response.success.submitted", approvalService.submit(
                request,
                userId(principal),
                displayName(principal)));
    }

    @PostMapping("/{id}/approve")
    @PreAuthorize("isAuthenticated()")
    public ApiResponse<ApprovalInstanceResponse> approve(
            @PathVariable Long id,
            @AuthenticationPrincipal PlatformPrincipal principal,
            @RequestBody(required = false) ApprovalActionRequest request) {
        return ok("response.success.approved", approvalService.approve(
                id,
                comment(request),
                userId(principal),
                displayName(principal),
                roles(principal)));
    }

    @PostMapping("/{id}/reject")
    @PreAuthorize("isAuthenticated()")
    public ApiResponse<ApprovalInstanceResponse> reject(
            @PathVariable Long id,
            @AuthenticationPrincipal PlatformPrincipal principal,
            @RequestBody(required = false) ApprovalActionRequest request) {
        return ok("response.success.rejected", approvalService.reject(
                id,
                comment(request),
                userId(principal),
                displayName(principal),
                roles(principal)));
    }

    @PostMapping("/{id}/cancel")
    @PreAuthorize("isAuthenticated()")
    public ApiResponse<ApprovalInstanceResponse> cancel(
            @PathVariable Long id,
            @AuthenticationPrincipal PlatformPrincipal principal,
            @RequestBody(required = false) ApprovalActionRequest request) {
        return ok("response.success.cancelled", approvalService.cancel(
                id,
                comment(request),
                userId(principal),
                displayName(principal),
                roles(principal)));
    }

    private String userId(PlatformPrincipal principal) {
        return principal == null ? null : principal.userId();
    }

    private String displayName(PlatformPrincipal principal) {
        return principal == null ? null : principal.displayName();
    }

    private Set<String> roles(PlatformPrincipal principal) {
        return principal == null ? Set.of() : principal.platformRoles();
    }

    private String comment(ApprovalActionRequest request) {
        return request == null ? null : request.comment();
    }
}
