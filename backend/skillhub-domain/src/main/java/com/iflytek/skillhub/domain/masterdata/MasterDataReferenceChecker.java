package com.iflytek.skillhub.domain.masterdata;

/**
 * Domain port used to detect whether a master data record is still referenced by
 * business documents (sales / purchase / stock documents).
 *
 * <p>The document engine owns the {@code sys_document} / {@code sys_document_item}
 * tables, therefore this port deliberately works on raw table and column names and
 * must degrade gracefully when those tables do not exist yet.
 */
public interface MasterDataReferenceChecker {

    /**
     * Counts rows in {@code table} whose {@code column} references the given master data id.
     *
     * @return the number of referencing rows, or {@code 0} when the table/column does not exist
     */
    long countReferences(String table, String column, Long id);

    /**
     * Counts rows in {@code table} whose {@code column} stores the given master data code.
     *
     * @return the number of referencing rows, or {@code 0} when the table/column does not exist
     */
    long countReferencesByCode(String table, String column, String code);
}
