package com.suesea.erp.dto;

/**
 * Lightweight partner option used to populate drop-down selectors.
 */
public record MasterDataPartnerOption(
        Long id,
        String partnerCode,
        String partnerName
) {
}
