package com.iflytek.skillhub.domain.document;

import java.util.List;

/**
 * Domain repository port for document line items.
 */
public interface SysDocumentItemRepository {

    List<SysDocumentItem> findByDocumentId(Long documentId);

    /**
     * Removes every line of a document. Implemented as a bulk delete so that
     * the rows disappear before the header is deleted.
     */
    void deleteByDocumentId(Long documentId);

    SysDocumentItem save(SysDocumentItem item);

    /**
     * Persists a batch of line items and returns the persisted entities.
     */
    List<SysDocumentItem> saveAllItems(List<SysDocumentItem> items);
}
