package com.suesea.erp.controller.admin;

import com.suesea.erp.controller.BaseApiController;
import com.suesea.erp.dto.ApiResponse;
import com.suesea.erp.dto.ApiResponseFactory;
import com.suesea.erp.dto.PageResponse;
import com.suesea.erp.dto.SysNoticeRequest;
import com.suesea.erp.dto.SysNoticeResponse;
import com.suesea.erp.service.SysNoticeService;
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
 * Administrative endpoints for managing ERP announcements.
 */
@RestController
@RequestMapping("/api/v1/admin/notices")
public class SysNoticeController extends BaseApiController {

    private final SysNoticeService sysNoticeService;

    public SysNoticeController(SysNoticeService sysNoticeService, ApiResponseFactory responseFactory) {
        super(responseFactory);
        this.sysNoticeService = sysNoticeService;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<PageResponse<SysNoticeResponse>> listNotices(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String noticeType,
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ok("response.success.read",
                sysNoticeService.listNotices(search, noticeType, status, page, size));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<SysNoticeResponse> createNotice(@Valid @RequestBody SysNoticeRequest request) {
        return ok("response.success.created", sysNoticeService.createNotice(request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<SysNoticeResponse> updateNotice(@PathVariable Long id,
                                                        @Valid @RequestBody SysNoticeRequest request) {
        return ok("response.success.updated", sysNoticeService.updateNotice(id, request));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<Void> deleteNotice(@PathVariable Long id) {
        sysNoticeService.deleteNotice(id);
        return ok("response.success.deleted", null);
    }
}
