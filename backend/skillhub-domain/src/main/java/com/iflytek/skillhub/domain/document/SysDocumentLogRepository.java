package com.iflytek.skillhub.domain.document;

import java.util.List;

/**
 * Domain repository port for the document ledger.
 */
public interface SysDocumentLogRepository {

    List<SysDocumentLog> findByDocumentId(Long documentId);

    /**
     * Removes every ledger entry of a document.
     */
    void deleteByDocumentId(Long documentId);

    SysDocumentLog save(SysDocumentLog log);
}
