package com.suesea.erp.domain.attachment;

import java.util.Optional;

/**
 * Domain repository port for attachment metadata.
 */
public interface SysAttachmentRepository {

    Optional<SysAttachment> findById(Long id);

    Optional<SysAttachment> findByIdAndUploadedBy(Long id, String uploadedBy);

    SysAttachment save(SysAttachment attachment);

    void delete(SysAttachment attachment);
}
