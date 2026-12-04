package com.iflytek.skillhub.controller.admin;

import com.iflytek.skillhub.controller.BaseApiController;
import com.iflytek.skillhub.dto.ApiResponse;
import com.iflytek.skillhub.dto.ApiResponseFactory;
import com.iflytek.skillhub.dto.MasterDataCurrencyOption;
import com.iflytek.skillhub.dto.MasterDataCurrencyRequest;
import com.iflytek.skillhub.dto.MasterDataCurrencyResponse;
import com.iflytek.skillhub.dto.PageResponse;
import com.iflytek.skillhub.service.MasterDataCurrencyService;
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
 * Administrative endpoints for ERP master data currencies.
 */
@RestController
@RequestMapping("/api/v1/admin/md/currencies")
public class MasterDataCurrencyController extends BaseApiController {

    private final MasterDataCurrencyService masterDataCurrencyService;

    public MasterDataCurrencyController(MasterDataCurrencyService masterDataCurrencyService,
                                       ApiResponseFactory responseFactory) {
        super(responseFactory);
        this.masterDataCurrencyService = masterDataCurrencyService;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<PageResponse<MasterDataCurrencyResponse>> listCurrencies(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ok("response.success.read", masterDataCurrencyService.listCurrencies(status, search, page, size));
    }

    @GetMapping("/options")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<List<MasterDataCurrencyOption>> listCurrencyOptions(
            @RequestParam(required = false) String status) {
        return ok("response.success.read", masterDataCurrencyService.listCurrencyOptions(status));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<MasterDataCurrencyResponse> createCurrency(
            @Valid @RequestBody MasterDataCurrencyRequest request) {
        return ok("response.success.created", masterDataCurrencyService.createCurrency(request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<MasterDataCurrencyResponse> updateCurrency(
            @PathVariable Long id,
            @Valid @RequestBody MasterDataCurrencyRequest request) {
        return ok("response.success.updated", masterDataCurrencyService.updateCurrency(id, request));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')")
    public ApiResponse<Void> deleteCurrency(@PathVariable Long id) {
        masterDataCurrencyService.deleteCurrency(id);
        return ok("response.success.deleted", null);
    }
}
