package com.suesea.erp.controller.admin;

import com.suesea.erp.controller.BaseApiController;
import com.suesea.erp.dto.ApiResponse;
import com.suesea.erp.dto.ApiResponseFactory;
import com.suesea.erp.dto.DocumentSequenceRequest;
import com.suesea.erp.dto.DocumentSequenceResponse;
import com.suesea.erp.dto.PageResponse;
import com.suesea.erp.service.DocumentSequenceService;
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
 * Administrative endpoints managing the numbering rules of the document
 * engine.
 */
@RestController
@RequestMapping("/api/v1/admin/document-sequences")
public class DocumentSequenceController extends BaseApiController {

    private final DocumentSequenceService documentSequenceService;

    public DocumentSequenceController(DocumentSequenceService documentSequenceService,
                                      ApiResponseFactory responseFactory) {
        super(responseFactory);
        this.documentSequenceService = documentSequenceService;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<PageResponse<DocumentSequenceResponse>> listSequences(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ok("response.success.read", documentSequenceService.listSequences(page, size));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<DocumentSequenceResponse> createSequence(
            @Valid @RequestBody DocumentSequenceRequest request) {
        return ok("response.success.created", documentSequenceService.createSequence(request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<DocumentSequenceResponse> updateSequence(@PathVariable Long id,
                                                                 @Valid @RequestBody DocumentSequenceRequest request) {
        return ok("response.success.updated", documentSequenceService.updateSequence(id, request));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<Void> deleteSequence(@PathVariable Long id) {
        documentSequenceService.deleteSequence(id);
        return ok("response.success.deleted", null);
    }
}
