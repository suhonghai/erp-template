package com.iflytek.skillhub.infra.jpa;

import com.iflytek.skillhub.domain.attachment.SysAttachment;
import com.iflytek.skillhub.domain.attachment.SysAttachmentRepository;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

/**
 * JPA-backed attachment metadata repository.
 */
@Repository
public interface SysAttachmentJpaRepository extends JpaRepository<SysAttachment, Long>, SysAttachmentRepository {
}
