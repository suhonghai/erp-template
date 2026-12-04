package com.iflytek.skillhub.domain.document;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.Optional;

/**
 * Domain repository port for generic document headers.
 */
public interface SysDocumentRepository {

    Optional<SysDocument> findById(Long id);

    /**
     * Tells whether a document number is already taken. Used by the number
     * generator to guarantee uniqueness before the header is written.
     */
    boolean existsByDocNo(String docNo);

    /**
     * Searches documents by type, status and free text (document number or
     * business partner name).
     */
    Page<SysDocument> search(String docType, SysDocumentStatus status, String search, Pageable pageable);

    SysDocument save(SysDocument document);

    void delete(SysDocument document);
}
