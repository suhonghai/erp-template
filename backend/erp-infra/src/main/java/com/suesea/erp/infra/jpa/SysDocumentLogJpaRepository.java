package com.suesea.erp.infra.jpa;

import com.suesea.erp.domain.document.SysDocumentLog;
import com.suesea.erp.domain.document.SysDocumentLogRepository;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

/**
 * JPA-backed document ledger repository.
 */
@Repository
public interface SysDocumentLogJpaRepository extends JpaRepository<SysDocumentLog, Long>,
        SysDocumentLogRepository {

    List<SysDocumentLog> findAllByDocumentIdOrderByOperatedAtAscIdAsc(Long documentId);

    @Override
    default List<SysDocumentLog> findByDocumentId(Long documentId) {
        return findAllByDocumentIdOrderByOperatedAtAscIdAsc(documentId);
    }

    @Override
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from SysDocumentLog entry where entry.documentId = :documentId")
    void deleteByDocumentId(@Param("documentId") Long documentId);
}
