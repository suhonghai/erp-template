package com.iflytek.skillhub.controller.admin;

import com.iflytek.skillhub.auth.rbac.PlatformPrincipal;
import com.iflytek.skillhub.controller.BaseApiController;
import com.iflytek.skillhub.dto.ApiResponse;
import com.iflytek.skillhub.dto.ApiResponseFactory;
import com.iflytek.skillhub.dto.DocumentActionRequest;
import com.iflytek.skillhub.dto.DocumentItemResponse;
import com.iflytek.skillhub.dto.DocumentLogResponse;
import com.iflytek.skillhub.dto.DocumentRequest;
import com.iflytek.skillhub.dto.DocumentResponse;
import com.iflytek.skillhub.dto.PageResponse;
import com.iflytek.skillhub.service.DocumentService;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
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
 * Administrative endpoints of the generic document engine.
 *
 * <p>The controller only validates the payload and wraps the answer; every
 * business rule (numbering, amounts, lifecycle) lives in
 * {@link DocumentService}.
 */
@RestController
@RequestMapping("/api/v1/admin/documents")
public class DocumentController extends BaseApiController {

    private final DocumentService documentService;

    public DocumentController(DocumentService documentService, ApiResponseFactory responseFactory) {
        super(responseFactory);
        this.documentService = documentService;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<PageResponse<DocumentResponse>> listDocuments(
            @RequestParam(required = false) String docType,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ok("response.success.read",
                documentService.listDocuments(docType, status, search, page, size));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<DocumentResponse> getDocument(@PathVariable Long id) {
        return ok("response.success.read", documentService.getDocument(id));
    }

    @GetMapping("/{id}/items")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<List<DocumentItemResponse>> listDocumentItems(@PathVariable Long id) {
        return ok("response.success.read", documentService.listItems(id));
    }

    @GetMapping("/{id}/logs")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<List<DocumentLogResponse>> listDocumentLogs(@PathVariable Long id) {
        return ok("response.success.read", documentService.listLogs(id));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<DocumentResponse> createDocument(@Valid @RequestBody DocumentRequest request,
                                                         @AuthenticationPrincipal PlatformPrincipal principal) {
        return ok("response.success.created",
                documentService.createDocument(request, operatorId(principal), operatorName(principal)));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<DocumentResponse> updateDocument(@PathVariable Long id,
                                                        @Valid @RequestBody DocumentRequest request,
                                                        @AuthenticationPrincipal PlatformPrincipal principal) {
        return ok("response.success.updated",
                documentService.updateDocument(id, request, operatorId(principal), operatorName(principal)));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<Void> deleteDocument(@PathVariable Long id,
                                            @AuthenticationPrincipal PlatformPrincipal principal) {
        documentService.deleteDocument(id, operatorId(principal), operatorName(principal));
        return ok("response.success.deleted", null);
    }

    @PostMapping("/{id}/submit")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<DocumentResponse> submitDocument(@PathVariable Long id,
                                                        @AuthenticationPrincipal PlatformPrincipal principal) {
        return ok("response.success.updated",
                documentService.submit(id, operatorId(principal), operatorName(principal)));
    }

    @PostMapping("/{id}/start-review")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<DocumentResponse> startReview(@PathVariable Long id,
                                                     @AuthenticationPrincipal PlatformPrincipal principal) {
        return ok("response.success.updated",
                documentService.startReview(id, operatorId(principal), operatorName(principal)));
    }

    @PostMapping("/{id}/approve")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<DocumentResponse> approveDocument(@PathVariable Long id,
                                                        @RequestBody(required = false) DocumentActionRequest request,
                                                        @AuthenticationPrincipal PlatformPrincipal principal) {
        return ok("response.success.updated",
                documentService.approve(id, remark(request), operatorId(principal), operatorName(principal)));
    }

    @PostMapping("/{id}/reject")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<DocumentResponse> rejectDocument(@PathVariable Long id,
                                                        @RequestBody(required = false) DocumentActionRequest request,
                                                        @AuthenticationPrincipal PlatformPrincipal principal) {
        return ok("response.success.updated",
                documentService.reject(id, remark(request), operatorId(principal), operatorName(principal)));
    }

    @PostMapping("/{id}/effective")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<DocumentResponse> effectiveDocument(@PathVariable Long id,
                                                          @RequestBody(required = false) DocumentActionRequest request,
                                                          @AuthenticationPrincipal PlatformPrincipal principal) {
        return ok("response.success.updated",
                documentService.makeEffective(id, remark(request), operatorId(principal), operatorName(principal)));
    }

    @PostMapping("/{id}/void")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<DocumentResponse> voidDocument(@PathVariable Long id,
                                                     @RequestBody(required = false) DocumentActionRequest request,
                                                     @AuthenticationPrincipal PlatformPrincipal principal) {
        return ok("response.success.updated",
                documentService.voidDocument(id, remark(request), operatorId(principal), operatorName(principal)));
    }

    private static String operatorId(PlatformPrincipal principal) {
        return principal == null ? null : principal.userId();
    }

    private static String operatorName(PlatformPrincipal principal) {
        return principal == null ? null : principal.displayName();
    }

    private static String remark(DocumentActionRequest request) {
        return request == null ? null : request.remark();
    }
}
