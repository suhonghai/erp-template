package com.iflytek.skillhub.service;

import com.iflytek.skillhub.domain.masterdata.SysMdCurrency;
import com.iflytek.skillhub.domain.masterdata.SysMdCurrencyRepository;
import com.iflytek.skillhub.domain.shared.exception.DomainBadRequestException;
import com.iflytek.skillhub.domain.shared.exception.DomainNotFoundException;
import com.iflytek.skillhub.domain.system.SysStatus;
import com.iflytek.skillhub.dto.MasterDataCurrencyOption;
import com.iflytek.skillhub.dto.MasterDataCurrencyRequest;
import com.iflytek.skillhub.dto.MasterDataCurrencyResponse;
import com.iflytek.skillhub.dto.PageResponse;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.List;

/**
 * Application service backing the ERP master data currency console.
 */
@Service
public class MasterDataCurrencyService {

    private final SysMdCurrencyRepository currencyRepository;
    private final MasterDataReferenceGuard referenceGuard;

    public MasterDataCurrencyService(SysMdCurrencyRepository currencyRepository,
                                     MasterDataReferenceGuard referenceGuard) {
        this.currencyRepository = currencyRepository;
        this.referenceGuard = referenceGuard;
    }

    @Transactional(readOnly = true)
    public PageResponse<MasterDataCurrencyResponse> listCurrencies(String status, String search, int page, int size) {
        Pageable pageable = PageRequest.of(MasterDataValues.clampPage(page), MasterDataValues.clampSize(size),
                Sort.by(Sort.Direction.DESC, "createdAt").and(Sort.by(Sort.Direction.DESC, "id")));
        Page<SysMdCurrency> result = currencyRepository.search(search, normalizeStatusFilter(status), pageable);
        List<MasterDataCurrencyResponse> items = result.getContent().stream()
                .map(this::toResponse)
                .toList();
        return new PageResponse<>(items, result.getTotalElements(), result.getNumber(), result.getSize());
    }

    @Transactional(readOnly = true)
    public List<MasterDataCurrencyOption> listCurrencyOptions(String status) {
        return currencyRepository.findOptions(normalizeStatusFilter(status == null ? SysStatus.ENABLED : status))
                .stream()
                .map(currency -> new MasterDataCurrencyOption(
                        currency.getId(), currency.getCurrencyCode(), currency.getCurrencyName()))
                .toList();
    }

    @Transactional
    public MasterDataCurrencyResponse createCurrency(MasterDataCurrencyRequest request) {
        String currencyCode = MasterDataValues.normalize(request.currencyCode());
        if (currencyRepository.findByCurrencyCode(currencyCode).isPresent()) {
            throw new DomainBadRequestException("masterdata.error.currency.duplicate", currencyCode);
        }
        SysMdCurrency currency = new SysMdCurrency(
                currencyCode,
                MasterDataValues.normalize(request.currencyName()),
                MasterDataValues.normalize(request.symbol()),
                request.exchangeRate(),
                MasterDataValues.resolveStatus(request.status(), SysStatus.ENABLED)
        );
        return toResponse(currencyRepository.save(currency));
    }

    @Transactional
    public MasterDataCurrencyResponse updateCurrency(Long id, MasterDataCurrencyRequest request) {
        SysMdCurrency currency = loadCurrency(id);
        String currencyCode = MasterDataValues.normalize(request.currencyCode());
        currencyRepository.findByCurrencyCode(currencyCode)
                .filter(existing -> !existing.getId().equals(id))
                .ifPresent(existing -> {
                    throw new DomainBadRequestException("masterdata.error.currency.duplicate", currencyCode);
                });
        currency.setCurrencyCode(currencyCode);
        currency.setCurrencyName(MasterDataValues.normalize(request.currencyName()));
        currency.setSymbol(MasterDataValues.normalize(request.symbol()));
        currency.setExchangeRate(request.exchangeRate());
        currency.setStatus(MasterDataValues.resolveStatus(request.status(), currency.getStatus()));
        return toResponse(currencyRepository.save(currency));
    }

    @Transactional
    public void deleteCurrency(Long id) {
        SysMdCurrency currency = loadCurrency(id);
        referenceGuard.assertCurrencyNotReferenced(id, currency.getCurrencyCode());
        currencyRepository.delete(currency);
    }

    private SysMdCurrency loadCurrency(Long id) {
        return currencyRepository.findById(id)
                .orElseThrow(() -> new DomainNotFoundException("masterdata.error.currency.notFound", id));
    }

    private String normalizeStatusFilter(String status) {
        if (!StringUtils.hasText(status)) {
            return null;
        }
        return MasterDataValues.resolveStatus(status, SysStatus.ENABLED);
    }

    private MasterDataCurrencyResponse toResponse(SysMdCurrency currency) {
        return new MasterDataCurrencyResponse(
                currency.getId(),
                currency.getCurrencyCode(),
                currency.getCurrencyName(),
                currency.getSymbol(),
                currency.getExchangeRate(),
                currency.getStatus(),
                currency.getCreatedAt()
        );
    }
}
