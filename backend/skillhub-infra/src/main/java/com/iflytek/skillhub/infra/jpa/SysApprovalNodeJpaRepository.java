package com.iflytek.skillhub.infra.jpa;

import com.iflytek.skillhub.domain.approval.SysApprovalNode;
import com.iflytek.skillhub.domain.approval.SysApprovalNodeRepository;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

/**
 * JPA-backed approval node repository.
 */
@Repository
public interface SysApprovalNodeJpaRepository extends JpaRepository<SysApprovalNode, Long>,
        SysApprovalNodeRepository {

    /**
     * ★ 批量删除的返回类型只能是 {@code int} / {@code Integer} / {@code void}。
     */
    @Override
    @Modifying
    @Query("delete from SysApprovalNode n where n.templateId = :templateId")
    int deleteByTemplateId(@Param("templateId") Long templateId);
}
