package com.iflytek.skillhub.controller.admin;

import com.iflytek.skillhub.controller.BaseApiController;
import com.iflytek.skillhub.dto.ApiResponse;
import com.iflytek.skillhub.dto.ApiResponseFactory;
import com.iflytek.skillhub.dto.PageResponse;
import com.iflytek.skillhub.dto.SysDictTypeRequest;
import com.iflytek.skillhub.dto.SysDictTypeResponse;
import com.iflytek.skillhub.service.SysDictService;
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
 * Administrative endpoints for managing ERP dictionary types.
 */
@RestController
@RequestMapping("/api/v1/admin/dicts")
public class SysDictTypeController extends BaseApiController {

    private final SysDictService sysDictService;

    public SysDictTypeController(SysDictService sysDictService, ApiResponseFactory responseFactory) {
        super(responseFactory);
        this.sysDictService = sysDictService;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<PageResponse<SysDictTypeResponse>> listDictTypes(
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ok("response.success.read", sysDictService.listTypes(search, page, size));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<SysDictTypeResponse> createDictType(@Valid @RequestBody SysDictTypeRequest request) {
        return ok("response.success.created", sysDictService.createType(request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<SysDictTypeResponse> updateDictType(@PathVariable Long id,
                                                           @Valid @RequestBody SysDictTypeRequest request) {
        return ok("response.success.updated", sysDictService.updateType(id, request));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<Void> deleteDictType(@PathVariable Long id) {
        sysDictService.deleteType(id);
        return ok("response.success.deleted", null);
    }
}
