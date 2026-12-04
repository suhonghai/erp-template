package com.iflytek.skillhub.domain.approval;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

/**
 * Domain repository port for the ordered approval nodes of a template.
 */
public interface SysApprovalNodeRepository {

    Optional<SysApprovalNode> findById(Long id);

    /**
     * Returns every node of one template ordered by {@code nodeOrder}.
     */
    List<SysApprovalNode> findByTemplateIdOrderByNodeOrder(Long templateId);

    /**
     * Returns every node of the given templates ordered by {@code nodeOrder}.
     */
    List<SysApprovalNode> findByTemplateIdInOrderByNodeOrder(Collection<Long> templateIds);

    /**
     * Returns every node whose approver role is one of the given role codes.
     */
    List<SysApprovalNode> findByApproverRoleIn(Collection<String> approverRoles);

    /**
     * Removes every node of a template; used by the full-replacement flow.
     *
     * <p>★ 返回类型只能是 {@code int} / {@code Integer} / {@code void} ——
     * 底层实现是 {@code @Modifying} 批量删除语句，Spring Data 只接受这三种返回类型。
     */
    int deleteByTemplateId(Long templateId);

    /**
     * Persists a node.
     *
     * <p>★ 返回类型必须是 {@code SysApprovalNode}，原因同
     * {@link SysApprovalTemplateRepository#save(SysApprovalTemplate)}。
     */
    SysApprovalNode save(SysApprovalNode node);
}
