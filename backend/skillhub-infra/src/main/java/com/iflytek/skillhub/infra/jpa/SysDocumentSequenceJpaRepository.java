package com.iflytek.skillhub.infra.jpa;

import com.iflytek.skillhub.domain.document.SysDocumentSequence;
import com.iflytek.skillhub.domain.document.SysDocumentSequenceRepository;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Optional;

/**
 * JPA-backed numbering rule repository.
 *
 * <p>{@link #findByDocTypeForUpdate(String)} takes a pessimistic write lock on
 * the rule row so that two concurrent allocations of the same document type
 * are serialized by PostgreSQL and can never hand out the same number.
 */
@Repository
public interface SysDocumentSequenceJpaRepository extends JpaRepository<SysDocumentSequence, Long>,
        SysDocumentSequenceRepository {

    @Override
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select sequence from SysDocumentSequence sequence where sequence.docType = :docType")
    Optional<SysDocumentSequence> findByDocTypeForUpdate(@Param("docType") String docType);

    @Override
    default Page<SysDocumentSequence> findPage(Pageable pageable) {
        return findAll(pageable);
    }
}
