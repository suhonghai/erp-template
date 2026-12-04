package com.iflytek.skillhub.service;

import com.iflytek.skillhub.domain.approval.DocumentApprovalCallback;
import com.iflytek.skillhub.domain.document.SysDocumentAction;
import com.iflytek.skillhub.domain.document.SysDocumentStatus;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * Bridges the approval engine back to the document engine.
 *
 * <p>★ 这是两个模块之间的**唯一**连接点 —— 审批引擎不 import 单据代码，
 * 单据代码也不 import 审批代码（除了这个端口接口）。解耦的好处是：
 * 单据引擎可以被单独使用（不走审批，自己点审核），审批引擎也能被别的单据类型复用。
 *
 * <p><b>状态机衔接</b>：
 * <pre>
 *   提交审批 → 单据 SUBMITTED
 *   审批通过 → 单据 APPROVED
 *   审批驳回 → 单据 DRAFT（回到可编辑状态，用户改完可以重新提交）
 * </pre>
 *
 * <p>★ 注意：单据从 SUBMITTED 走到 APPROVED 有两条路 ——
 * 「单据自己点审核」和「审批流全部节点通过」。两条路最终都落到 APPROVED，
 * 所以这里调 {@code changeStatus} 时如果单据已经不在预期状态（比如已经 EFFECTIVE），
 * 会抛 {@code DomainBadRequestException}。这种情况**不应该打断审批流程**
 * （审批已经通过了，单据状态不一致是另一个问题），所以这里捕获并记 WARN 日志。
 */
@Component
public class DocumentApprovalCallbackImpl implements DocumentApprovalCallback {

    private static final Logger log = LoggerFactory.getLogger(DocumentApprovalCallbackImpl.class);

    private final DocumentService documentService;

    public DocumentApprovalCallbackImpl(DocumentService documentService) {
        this.documentService = documentService;
    }

    /**
     * 审批流全部节点通过 → 单据置为「已审核」。
     *
     * @param docType 单据类型（仅用于日志定位）
     * @param docId   单据 id
     * @param docNo   单据号（仅用于日志定位）
     */
    @Override
    public void onApproved(String docType, Long docId, String docNo) {
        apply(docId, docNo, SysDocumentStatus.APPROVED, SysDocumentAction.APPROVE, "审批流通过");
    }

    /**
     * 审批被驳回 → 单据退回「草稿」，用户可以修改后重新提交。
     *
     * @param reason 驳回意见，写进单据台账
     */
    @Override
    public void onRejected(String docType, Long docId, String docNo, String reason) {
        apply(docId, docNo, SysDocumentStatus.DRAFT, SysDocumentAction.REJECT,
                "审批驳回：" + (reason == null ? "" : reason));
    }

    private void apply(Long docId, String docNo, SysDocumentStatus target,
                       SysDocumentAction action, String remark) {
        if (docId == null) {
            log.debug("审批回调没有带单据 id，跳过（docNo={}）", docNo);
            return;
        }
        try {
            documentService.changeStatus(docId, target, action, remark, "approval", "审批流");
            log.info("审批回调：单据 {}（{}）已迁移到 {}", docNo, docId, target);
        } catch (RuntimeException ex) {
            // ★ 不抛出去 —— 审批事务已经走到最后一步了，单据状态不一致属于数据问题，
            //   不能把「审批已通过」这个事实回滚掉。记 WARN 让运维去查。
            log.warn("审批回调更新单据状态失败：docId={} docNo={} target={} 原因={}",
                    docId, docNo, target, ex.getMessage());
        }
    }
}
