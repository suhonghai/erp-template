package com.iflytek.skillhub.infra.jpa;

import com.iflytek.skillhub.domain.document.SysDocumentItem;
import com.iflytek.skillhub.domain.document.SysDocumentItemRepository;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

/**
 * JPA-backed document line repository.
 */
@Repository
public interface SysDocumentItemJpaRepository extends JpaRepository<SysDocumentItem, Long>,
        SysDocumentItemRepository {

    List<SysDocumentItem> findAllByDocumentIdOrderByLineNoAsc(Long documentId);

    @Override
    default List<SysDocumentItem> findByDocumentId(Long documentId) {
        return findAllByDocumentIdOrderByLineNoAsc(documentId);
    }

    @Override
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from SysDocumentItem item where item.documentId = :documentId")
    void deleteByDocumentId(@Param("documentId") Long documentId);

    @Override
    default List<SysDocumentItem> saveAllItems(List<SysDocumentItem> items) {
        return saveAll(items);
    }
}
