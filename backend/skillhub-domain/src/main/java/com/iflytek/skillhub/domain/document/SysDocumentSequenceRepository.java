package com.iflytek.skillhub.domain.document;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.Optional;

/**
 * Domain repository port for document numbering rules.
 */
public interface SysDocumentSequenceRepository {

    Optional<SysDocumentSequence> findById(Long id);

    Optional<SysDocumentSequence> findByDocType(String docType);

    /**
     * Loads the numbering rule of a document type with a pessimistic write
     * lock, so that concurrent allocations of the same document type are
     * serialized by the database and can never produce a duplicate number.
     */
    Optional<SysDocumentSequence> findByDocTypeForUpdate(String docType);

    Page<SysDocumentSequence> findPage(Pageable pageable);

    SysDocumentSequence save(SysDocumentSequence sequence);

    void delete(SysDocumentSequence sequence);
}
