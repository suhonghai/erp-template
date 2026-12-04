package com.iflytek.skillhub.controller.admin;

import com.iflytek.skillhub.controller.BaseApiController;
import com.iflytek.skillhub.dto.ApiResponse;
import com.iflytek.skillhub.dto.ApiResponseFactory;
import com.iflytek.skillhub.dto.PageResponse;
import com.iflytek.skillhub.dto.SysPostRequest;
import com.iflytek.skillhub.dto.SysPostResponse;
import com.iflytek.skillhub.service.SysOrgService;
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
 * Administrative endpoints for managing ERP job positions.
 */
@RestController
@RequestMapping("/api/v1/admin/posts")
public class SysPostController extends BaseApiController {

    private final SysOrgService sysOrgService;

    public SysPostController(SysOrgService sysOrgService, ApiResponseFactory responseFactory) {
        super(responseFactory);
        this.sysOrgService = sysOrgService;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<PageResponse<SysPostResponse>> listPosts(
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ok("response.success.read", sysOrgService.listPosts(search, page, size));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<SysPostResponse> createPost(@Valid @RequestBody SysPostRequest request) {
        return ok("response.success.created", sysOrgService.createPost(request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<SysPostResponse> updatePost(@PathVariable Long id,
                                                    @Valid @RequestBody SysPostRequest request) {
        return ok("response.success.updated", sysOrgService.updatePost(id, request));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<Void> deletePost(@PathVariable Long id) {
        sysOrgService.deletePost(id);
        return ok("response.success.deleted", null);
    }
}
