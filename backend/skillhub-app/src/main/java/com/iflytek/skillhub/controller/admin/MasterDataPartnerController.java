package com.iflytek.skillhub.controller.admin;

import com.iflytek.skillhub.controller.BaseApiController;
import com.iflytek.skillhub.dto.ApiResponse;
import com.iflytek.skillhub.dto.ApiResponseFactory;
import com.iflytek.skillhub.dto.MasterDataPartnerOption;
import com.iflytek.skillhub.dto.MasterDataPartnerRequest;
import com.iflytek.skillhub.dto.MasterDataPartnerResponse;
import com.iflytek.skillhub.dto.PageResponse;
import com.iflytek.skillhub.service.MasterDataPartnerService;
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
 * Administrative endpoints for ERP master data partners (customers and suppliers).
 */
@RestController
@RequestMapping("/api/v1/admin/md/partners")
public class MasterDataPartnerController extends BaseApiController {

    private final MasterDataPartnerService masterDataPartnerService;

    public MasterDataPartnerController(MasterDataPartnerService masterDataPartnerService,
                                       ApiResponseFactory responseFactory) {
        super(responseFactory);
        this.masterDataPartnerService = masterDataPartnerService;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<PageResponse<MasterDataPartnerResponse>> listPartners(
            @RequestParam(required = false) String partnerType,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ok("response.success.read",
                masterDataPartnerService.listPartners(partnerType, status, search, page, size));
    }

    @GetMapping("/options")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<List<MasterDataPartnerOption>> listPartnerOptions(
            @RequestParam(required = false) String partnerType,
            @RequestParam(required = false) String status) {
        return ok("response.success.read", masterDataPartnerService.listPartnerOptions(partnerType, status));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<MasterDataPartnerResponse> createPartner(
            @Valid @RequestBody MasterDataPartnerRequest request) {
        return ok("response.success.created", masterDataPartnerService.createPartner(request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<MasterDataPartnerResponse> updatePartner(
            @PathVariable Long id,
            @Valid @RequestBody MasterDataPartnerRequest request) {
        return ok("response.success.updated", masterDataPartnerService.updatePartner(id, request));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<Void> deletePartner(@PathVariable Long id) {
        masterDataPartnerService.deletePartner(id);
        return ok("response.success.deleted", null);
    }
}
