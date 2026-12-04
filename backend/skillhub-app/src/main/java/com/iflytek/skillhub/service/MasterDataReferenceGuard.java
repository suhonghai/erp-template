package com.iflytek.skillhub.service;

import com.iflytek.skillhub.domain.masterdata.MasterDataReferenceChecker;
import com.iflytek.skillhub.domain.shared.exception.DomainBadRequestException;
import org.springframework.stereotype.Component;

/**
 * Guards master data deletion against records that are still referenced by documents.
 *
 * <p>The document engine owns {@code sys_document} and {@code sys_document_item}; this
 * guard only probes the well known identifier columns and treats a missing table or
 * column as "no reference at all" so the module keeps working before the document
 * engine lands.
 */
@Component
public class MasterDataReferenceGuard {

    private static final String DOCUMENT_TABLE = "sys_document";
    private static final String DOCUMENT_ITEM_TABLE = "sys_document_item";

    private final MasterDataReferenceChecker referenceChecker;

    public MasterDataReferenceGuard(MasterDataReferenceChecker referenceChecker) {
        this.referenceChecker = referenceChecker;
    }

    public void assertPartnerNotReferenced(Long id, String label) {
        assertNotReferenced(id, label,
                pair(DOCUMENT_TABLE, "partner_id"),
                pair(DOCUMENT_TABLE, "customer_id"),
                pair(DOCUMENT_TABLE, "supplier_id"),
                pair(DOCUMENT_ITEM_TABLE, "partner_id"));
    }

    public void assertItemNotReferenced(Long id, String label) {
        assertNotReferenced(id, label,
                pair(DOCUMENT_ITEM_TABLE, "item_id"),
                pair(DOCUMENT_ITEM_TABLE, "product_id"),
                pair(DOCUMENT_TABLE, "item_id"));
    }

    public void assertWarehouseNotReferenced(Long id, String label) {
        assertNotReferenced(id, label,
                pair(DOCUMENT_TABLE, "warehouse_id"),
                pair(DOCUMENT_ITEM_TABLE, "warehouse_id"));
    }

    public void assertUnitNotReferenced(Long id, String label, String unitCode) {
        assertNotReferenced(id, label,
                pair(DOCUMENT_ITEM_TABLE, "unit_id"),
                pair(DOCUMENT_TABLE, "unit_id"));
        // Document lines store the unit as a code (sys_document_item.unit) rather than an id.
        if (referenceChecker.countReferencesByCode(DOCUMENT_ITEM_TABLE, "unit", unitCode) > 0) {
            throw new DomainBadRequestException("masterdata.error.referenced", label);
        }
    }

    public void assertCurrencyNotReferenced(Long id, String label) {
        assertNotReferenced(id, label,
                pair(DOCUMENT_TABLE, "currency_id"),
                pair(DOCUMENT_ITEM_TABLE, "currency_id"));
    }

    private void assertNotReferenced(Long id, String label, String[]... targets) {
        for (String[] target : targets) {
            if (referenceChecker.countReferences(target[0], target[1], id) > 0) {
                throw new DomainBadRequestException("masterdata.error.referenced", label);
            }
        }
    }

    private static String[] pair(String table, String column) {
        return new String[]{table, column};
    }
}
