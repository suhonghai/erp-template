package com.iflytek.skillhub.controller.admin;

import com.iflytek.skillhub.controller.BaseApiController;
import com.iflytek.skillhub.dto.ApprovalNodeResponse;
import com.iflytek.skillhub.dto.ApprovalTemplateRequest;
import com.iflytek.skillhub.dto.ApprovalTemplateResponse;
import com.iflytek.skillhub.dto.ApiResponse;
import com.iflytek.skillhub.dto.ApiResponseFactory;
import com.iflytek.skillhub.dto.PageResponse;
import com.iflytek.skillhub.service.ApprovalTemplateService;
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
 * Administrative endpoints for managing approval flow templates.
 */
@RestController
@RequestMapping("/api/v1/admin/approval-templates")
public class ApprovalTemplateController extends BaseApiController {

    private final ApprovalTemplateService approvalTemplateService;

    public ApprovalTemplateController(ApprovalTemplateService approvalTemplateService,
                                      ApiResponseFactory responseFactory) {
        super(responseFactory);
        this.approvalTemplateService = approvalTemplateService;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<PageResponse<ApprovalTemplateResponse>> listTemplates(
            @RequestParam(required = false) String docType,
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ok("response.success.read",
                approvalTemplateService.listTemplates(docType, status, page, size));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<ApprovalTemplateResponse> getTemplate(@PathVariable Long id) {
        return ok("response.success.read", approvalTemplateService.getTemplate(id));
    }

    @GetMapping("/{id}/nodes")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<List<ApprovalNodeResponse>> listNodes(@PathVariable Long id) {
        return ok("response.success.read", approvalTemplateService.listNodes(id));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<ApprovalTemplateResponse> createTemplate(
            @Valid @RequestBody ApprovalTemplateRequest request) {
        return ok("response.success.created", approvalTemplateService.createTemplate(request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<ApprovalTemplateResponse> updateTemplate(@PathVariable Long id,
                                                                @Valid @RequestBody ApprovalTemplateRequest request) {
        return ok("response.success.updated", approvalTemplateService.updateTemplate(id, request));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<Void> deleteTemplate(@PathVariable Long id) {
        approvalTemplateService.deleteTemplate(id);
        return ok("response.success.deleted", null);
    }
}
