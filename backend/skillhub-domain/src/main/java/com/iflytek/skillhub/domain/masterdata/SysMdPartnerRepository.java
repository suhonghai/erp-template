package com.iflytek.skillhub.domain.masterdata;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.List;
import java.util.Optional;

/**
 * Domain repository port for ERP partners (customers and suppliers).
 */
public interface SysMdPartnerRepository {

    Optional<SysMdPartner> findById(Long id);

    Optional<SysMdPartner> findByPartnerCode(String partnerCode);

    Page<SysMdPartner> search(String partnerType, String search, String status, Pageable pageable);

    List<SysMdPartner> findOptions(String partnerType, String status);

    SysMdPartner save(SysMdPartner partner);

    void delete(SysMdPartner partner);
}
