package com.iflytek.skillhub.controller.admin;

import com.iflytek.skillhub.controller.BaseApiController;
import com.iflytek.skillhub.dto.ApiResponse;
import com.iflytek.skillhub.dto.ApiResponseFactory;
import com.iflytek.skillhub.dto.MasterDataItemOption;
import com.iflytek.skillhub.dto.MasterDataItemRequest;
import com.iflytek.skillhub.dto.MasterDataItemResponse;
import com.iflytek.skillhub.dto.PageResponse;
import com.iflytek.skillhub.service.MasterDataItemService;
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
 * Administrative endpoints for ERP master data items (goods and materials).
 */
@RestController
@RequestMapping("/api/v1/admin/md/items")
public class MasterDataItemController extends BaseApiController {

    private final MasterDataItemService masterDataItemService;

    public MasterDataItemController(MasterDataItemService masterDataItemService,
                                    ApiResponseFactory responseFactory) {
        super(responseFactory);
        this.masterDataItemService = masterDataItemService;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<PageResponse<MasterDataItemResponse>> listItems(
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ok("response.success.read",
                masterDataItemService.listItems(category, status, search, page, size));
    }

    @GetMapping("/options")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<List<MasterDataItemOption>> listItemOptions(
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String status) {
        return ok("response.success.read", masterDataItemService.listItemOptions(category, status));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<MasterDataItemResponse> createItem(@Valid @RequestBody MasterDataItemRequest request) {
        return ok("response.success.created", masterDataItemService.createItem(request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<MasterDataItemResponse> updateItem(@PathVariable Long id,
                                                          @Valid @RequestBody MasterDataItemRequest request) {
        return ok("response.success.updated", masterDataItemService.updateItem(id, request));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<Void> deleteItem(@PathVariable Long id) {
        masterDataItemService.deleteItem(id);
        return ok("response.success.deleted", null);
    }
}
