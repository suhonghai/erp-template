package com.iflytek.skillhub.domain.masterdata;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.List;
import java.util.Optional;

/**
 * Domain repository port for ERP currencies.
 */
public interface SysMdCurrencyRepository {

    Optional<SysMdCurrency> findById(Long id);

    Optional<SysMdCurrency> findByCurrencyCode(String currencyCode);

    Page<SysMdCurrency> search(String search, String status, Pageable pageable);

    List<SysMdCurrency> findOptions(String status);

    SysMdCurrency save(SysMdCurrency currency);

    void delete(SysMdCurrency currency);
}
