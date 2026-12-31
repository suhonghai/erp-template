package com.suesea.erp.controller.admin;

import com.suesea.erp.auth.rbac.PlatformPrincipal;
import com.suesea.erp.controller.BaseApiController;
import com.suesea.erp.domain.user.ProfileReviewService;
import com.suesea.erp.dto.ApiResponse;
import com.suesea.erp.dto.ApiResponseFactory;
import com.suesea.erp.dto.PageResponse;
import com.suesea.erp.dto.ProfileReviewMutationResponse;
import com.suesea.erp.dto.ProfileReviewRejectRequest;
import com.suesea.erp.dto.ProfileReviewSummaryResponse;
import com.suesea.erp.ratelimit.ClientIpResolver;
import com.suesea.erp.service.AdminProfileReviewAppService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/**
 * Admin REST controller for reviewing user profile change requests.
 *
 * <p>Provides list, approve, and reject endpoints. All endpoints
 * require USER_ADMIN or SUPER_ADMIN role.
 */
@RestController
@Validated
@RequestMapping("/api/v1/admin/profile-reviews")
public class AdminProfileReviewController extends BaseApiController {

    private final AdminProfileReviewAppService appService;
    private final ProfileReviewService reviewService;
    private final ClientIpResolver clientIpResolver;

    public AdminProfileReviewController(ApiResponseFactory responseFactory,
                                        AdminProfileReviewAppService appService,
                                        ProfileReviewService reviewService,
                                        ClientIpResolver clientIpResolver) {
        super(responseFactory);
        this.appService = appService;
        this.reviewService = reviewService;
        this.clientIpResolver = clientIpResolver;
    }

    /** List profile change requests filtered by status (default: PENDING). */
    @GetMapping
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<PageResponse<ProfileReviewSummaryResponse>> list(
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size,
            @RequestParam(defaultValue = "DESC") String sortDirection) {
        return ok("response.success", appService.list(status, page, size, sortDirection));
    }

    /** Approve a PENDING profile change request — applies changes to user account. */
    @PostMapping("/{id}/approve")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<ProfileReviewMutationResponse> approve(
            @PathVariable Long id,
            @AuthenticationPrincipal PlatformPrincipal principal,
            HttpServletRequest httpRequest) {
        var result = reviewService.approve(
                id,
                principal.userId(),
                httpRequest.getHeader("X-Request-Id"),
                clientIpResolver.resolve(httpRequest),
                httpRequest.getHeader("User-Agent"));
        return ok("response.success.updated",
                new ProfileReviewMutationResponse(result.getId(), result.getStatus().name()));
    }

    /** Reject a PENDING profile change request with a mandatory comment. */
    @PostMapping("/{id}/reject")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<ProfileReviewMutationResponse> reject(
            @PathVariable Long id,
            @Valid @RequestBody ProfileReviewRejectRequest request,
            @AuthenticationPrincipal PlatformPrincipal principal,
            HttpServletRequest httpRequest) {
        var result = reviewService.reject(
                id,
                principal.userId(),
                request.comment(),
                httpRequest.getHeader("X-Request-Id"),
                clientIpResolver.resolve(httpRequest),
                httpRequest.getHeader("User-Agent"));
        return ok("response.success.updated",
                new ProfileReviewMutationResponse(result.getId(), result.getStatus().name()));
    }
}
