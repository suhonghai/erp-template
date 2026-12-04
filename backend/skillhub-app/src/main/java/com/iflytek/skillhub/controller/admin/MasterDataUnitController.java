package com.iflytek.skillhub.controller.admin;

import com.iflytek.skillhub.controller.BaseApiController;
import com.iflytek.skillhub.dto.ApiResponse;
import com.iflytek.skillhub.dto.ApiResponseFactory;
import com.iflytek.skillhub.dto.MasterDataUnitOption;
import com.iflytek.skillhub.dto.MasterDataUnitRequest;
import com.iflytek.skillhub.dto.MasterDataUnitResponse;
import com.iflytek.skillhub.dto.PageResponse;
import com.iflytek.skillhub.service.MasterDataUnitService;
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
 * Administrative endpoints for ERP master data units of measure.
 */
@RestController
@RequestMapping("/api/v1/admin/md/units")
public class MasterDataUnitController extends BaseApiController {

    private final MasterDataUnitService masterDataUnitService;

    public MasterDataUnitController(MasterDataUnitService masterDataUnitService,
                                    ApiResponseFactory responseFactory) {
        super(responseFactory);
        this.masterDataUnitService = masterDataUnitService;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<PageResponse<MasterDataUnitResponse>> listUnits(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ok("response.success.read", masterDataUnitService.listUnits(status, search, page, size));
    }

    @GetMapping("/options")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<List<MasterDataUnitOption>> listUnitOptions(@RequestParam(required = false) String status) {
        return ok("response.success.read", masterDataUnitService.listUnitOptions(status));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<MasterDataUnitResponse> createUnit(@Valid @RequestBody MasterDataUnitRequest request) {
        return ok("response.success.created", masterDataUnitService.createUnit(request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<MasterDataUnitResponse> updateUnit(@PathVariable Long id,
                                                          @Valid @RequestBody MasterDataUnitRequest request) {
        return ok("response.success.updated", masterDataUnitService.updateUnit(id, request));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<Void> deleteUnit(@PathVariable Long id) {
        masterDataUnitService.deleteUnit(id);
        return ok("response.success.deleted", null);
    }
}
