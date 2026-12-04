package com.iflytek.skillhub.controller.admin;

import com.iflytek.skillhub.controller.BaseApiController;
import com.iflytek.skillhub.dto.ApiResponse;
import com.iflytek.skillhub.dto.ApiResponseFactory;
import com.iflytek.skillhub.dto.SysDeptRequest;
import com.iflytek.skillhub.dto.SysDeptResponse;
import com.iflytek.skillhub.dto.SysDeptTreeResponse;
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
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Administrative endpoints for managing ERP organization departments.
 */
@RestController
@RequestMapping("/api/v1/admin/depts")
public class SysDeptController extends BaseApiController {

    private final SysOrgService sysOrgService;

    public SysDeptController(SysOrgService sysOrgService, ApiResponseFactory responseFactory) {
        super(responseFactory);
        this.sysOrgService = sysOrgService;
    }

    @GetMapping("/tree")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<List<SysDeptTreeResponse>> deptTree() {
        return ok("response.success.read", sysOrgService.deptTree());
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<SysDeptResponse> createDept(@Valid @RequestBody SysDeptRequest request) {
        return ok("response.success.created", sysOrgService.createDept(request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<SysDeptResponse> updateDept(@PathVariable Long id,
                                                    @Valid @RequestBody SysDeptRequest request) {
        return ok("response.success.updated", sysOrgService.updateDept(id, request));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<Void> deleteDept(@PathVariable Long id) {
        sysOrgService.deleteDept(id);
        return ok("response.success.deleted", null);
    }
}
