package com.iflytek.skillhub.controller.admin;

import com.iflytek.skillhub.controller.BaseApiController;
import com.iflytek.skillhub.dto.ApiResponse;
import com.iflytek.skillhub.dto.ApiResponseFactory;
import com.iflytek.skillhub.dto.MasterDataWarehouseOption;
import com.iflytek.skillhub.dto.MasterDataWarehouseRequest;
import com.iflytek.skillhub.dto.MasterDataWarehouseResponse;
import com.iflytek.skillhub.dto.PageResponse;
import com.iflytek.skillhub.service.MasterDataWarehouseService;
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
 * Administrative endpoints for ERP master data warehouses.
 */
@RestController
@RequestMapping("/api/v1/admin/md/warehouses")
public class MasterDataWarehouseController extends BaseApiController {

    private final MasterDataWarehouseService masterDataWarehouseService;

    public MasterDataWarehouseController(MasterDataWarehouseService masterDataWarehouseService,
                                         ApiResponseFactory responseFactory) {
        super(responseFactory);
        this.masterDataWarehouseService = masterDataWarehouseService;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<PageResponse<MasterDataWarehouseResponse>> listWarehouses(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ok("response.success.read",
                masterDataWarehouseService.listWarehouses(status, search, page, size));
    }

    @GetMapping("/options")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<List<MasterDataWarehouseOption>> listWarehouseOptions(
            @RequestParam(required = false) String status) {
        return ok("response.success.read", masterDataWarehouseService.listWarehouseOptions(status));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<MasterDataWarehouseResponse> createWarehouse(
            @Valid @RequestBody MasterDataWarehouseRequest request) {
        return ok("response.success.created", masterDataWarehouseService.createWarehouse(request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<MasterDataWarehouseResponse> updateWarehouse(
            @PathVariable Long id,
            @Valid @RequestBody MasterDataWarehouseRequest request) {
        return ok("response.success.updated", masterDataWarehouseService.updateWarehouse(id, request));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<Void> deleteWarehouse(@PathVariable Long id) {
        masterDataWarehouseService.deleteWarehouse(id);
        return ok("response.success.deleted", null);
    }
}
