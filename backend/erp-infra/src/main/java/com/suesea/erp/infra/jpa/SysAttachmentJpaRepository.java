package com.suesea.erp.infra.jpa;

import com.suesea.erp.domain.attachment.SysAttachment;
import com.suesea.erp.domain.attachment.SysAttachmentRepository;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

/**
 * JPA-backed attachment metadata repository.
 */
@Repository
public interface SysAttachmentJpaRepository extends JpaRepository<SysAttachment, Long>, SysAttachmentRepository {

    Optional<SysAttachment> findByIdAndUploadedBy(Long id, String uploadedBy);
}
