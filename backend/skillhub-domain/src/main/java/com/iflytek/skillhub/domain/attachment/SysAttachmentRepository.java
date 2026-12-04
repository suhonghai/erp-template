package com.iflytek.skillhub.domain.attachment;

import java.util.Optional;

/**
 * Domain repository port for attachment metadata.
 */
public interface SysAttachmentRepository {

    Optional<SysAttachment> findById(Long id);

    SysAttachment save(SysAttachment attachment);

    void delete(SysAttachment attachment);
}
