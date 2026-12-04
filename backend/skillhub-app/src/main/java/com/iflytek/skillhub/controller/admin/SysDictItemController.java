package com.iflytek.skillhub.controller.admin;

import com.iflytek.skillhub.controller.BaseApiController;
import com.iflytek.skillhub.dto.ApiResponse;
import com.iflytek.skillhub.dto.ApiResponseFactory;
import com.iflytek.skillhub.dto.PageResponse;
import com.iflytek.skillhub.dto.SysDictItemRequest;
import com.iflytek.skillhub.dto.SysDictItemResponse;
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

import java.util.List;

/**
 * Administrative endpoints for managing ERP dictionary items.
 */
@RestController
@RequestMapping("/api/v1/admin/dict-items")
public class SysDictItemController extends BaseApiController {

    private final SysDictService sysDictService;

    public SysDictItemController(SysDictService sysDictService, ApiResponseFactory responseFactory) {
        super(responseFactory);
        this.sysDictService = sysDictService;
    }

    @GetMapping("/by-type/{dictType}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<List<SysDictItemResponse>> listDictItemsByType(@PathVariable String dictType) {
        return ok("response.success.read", sysDictService.listItemsByType(dictType));
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<PageResponse<SysDictItemResponse>> listDictItems(
            @RequestParam(required = false) String dictType,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ok("response.success.read", sysDictService.listItems(dictType, search, page, size));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<SysDictItemResponse> createDictItem(@Valid @RequestBody SysDictItemRequest request) {
        return ok("response.success.created", sysDictService.createItem(request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<SysDictItemResponse> updateDictItem(@PathVariable Long id,
                                                           @Valid @RequestBody SysDictItemRequest request) {
        return ok("response.success.updated", sysDictService.updateItem(id, request));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<Void> deleteDictItem(@PathVariable Long id) {
        sysDictService.deleteItem(id);
        return ok("response.success.deleted", null);
    }
}
