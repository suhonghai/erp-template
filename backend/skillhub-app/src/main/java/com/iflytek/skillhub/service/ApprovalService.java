package com.iflytek.skillhub.service;

import com.iflytek.skillhub.auth.rbac.RbacService;
import com.iflytek.skillhub.domain.approval.ApprovalAction;
import com.iflytek.skillhub.domain.approval.ApprovalNodeType;
import com.iflytek.skillhub.domain.approval.ApprovalStatus;
import com.iflytek.skillhub.domain.approval.DocumentApprovalCallback;
import com.iflytek.skillhub.domain.approval.SysApprovalInstance;
import com.iflytek.skillhub.domain.approval.SysApprovalInstanceRepository;
import com.iflytek.skillhub.domain.approval.SysApprovalNode;
import com.iflytek.skillhub.domain.approval.SysApprovalNodeRepository;
import com.iflytek.skillhub.domain.approval.SysApprovalRecord;
import com.iflytek.skillhub.domain.approval.SysApprovalRecordRepository;
import com.iflytek.skillhub.domain.approval.SysApprovalTemplate;
import com.iflytek.skillhub.domain.approval.SysApprovalTemplateRepository;
import com.iflytek.skillhub.domain.shared.exception.DomainBadRequestException;
import com.iflytek.skillhub.domain.shared.exception.DomainForbiddenException;
import com.iflytek.skillhub.domain.shared.exception.DomainNotFoundException;
import com.iflytek.skillhub.dto.ApprovalInstanceResponse;
import com.iflytek.skillhub.dto.ApprovalInstanceSubmitRequest;
import com.iflytek.skillhub.dto.ApprovalRecordResponse;
import com.iflytek.skillhub.dto.ApprovalTaskResponse;
import com.iflytek.skillhub.dto.PageResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Application service implementing the generic approval flow engine.
 *
 * <p>The flow is strictly serial: submitting a document creates an instance
 * whose current node is the first {@code APPROVAL} node of the template; every
 * approval advances the instance to the next {@code APPROVAL} node until the
 * last one passes and the instance becomes {@link ApprovalStatus#APPROVED}.
 * A rejection or a cancellation ends the instance immediately.
 *
 * <p>★ All status transitions live in this class — controllers never mutate
 * {@code status} themselves.
 *
 * <p>The document module is notified through the optional
 * {@link DocumentApprovalCallback} port; the flow works exactly the same when
 * nobody implements it.
 */
@Service
public class ApprovalService {

    private static final Logger logger = LoggerFactory.getLogger(ApprovalService.class);

    /** Enabled flag of a template, shared with the other {@code sys_*} tables. */
    private static final String TEMPLATE_STATUS_ENABLED = "1";

    /** Roles that may withdraw a document they did not submit. */
    private static final Set<String> ADMIN_ROLES = Set.of("USER_ADMIN", "SUPER_ADMIN");

    private final SysApprovalTemplateRepository templateRepository;
    private final SysApprovalNodeRepository nodeRepository;
    private final SysApprovalInstanceRepository instanceRepository;
    private final SysApprovalRecordRepository recordRepository;
    private final RbacService rbacService;
    private final ObjectProvider<DocumentApprovalCallback> callbackProvider;
    private final Clock clock;

    public ApprovalService(SysApprovalTemplateRepository templateRepository,
                           SysApprovalNodeRepository nodeRepository,
                           SysApprovalInstanceRepository instanceRepository,
                           SysApprovalRecordRepository recordRepository,
                           RbacService rbacService,
                           ObjectProvider<DocumentApprovalCallback> callbackProvider,
                           Clock clock) {
        this.templateRepository = templateRepository;
        this.nodeRepository = nodeRepository;
        this.instanceRepository = instanceRepository;
        this.recordRepository = recordRepository;
        this.rbacService = rbacService;
        this.callbackProvider = callbackProvider;
        this.clock = clock;
    }

    /**
     * Lists the approval instances of the console.
     */
    @Transactional(readOnly = true)
    public PageResponse<ApprovalInstanceResponse> listInstances(String docType,
                                                                String status,
                                                                int page,
                                                                int size) {
        Pageable pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "submittedAt"));
        Page<SysApprovalInstance> result = instanceRepository.search(docType, status, pageable);

        List<Long> templateIds = result.getContent().stream()
                .map(SysApprovalInstance::getTemplateId)
                .filter(Objects::nonNull)
                .distinct()
                .toList();
        Map<Long, SysApprovalNode> nodeById = nodesById(templateIds);

        List<ApprovalInstanceResponse> items = result.getContent().stream()
                .map(instance -> toInstanceResponse(instance, nodeById.get(instance.getCurrentNodeId())))
                .toList();
        return new PageResponse<>(items, result.getTotalElements(), result.getNumber(), result.getSize());
    }

    /**
     * Returns a single approval instance.
     */
    @Transactional(readOnly = true)
    public ApprovalInstanceResponse getInstance(Long id) {
        SysApprovalInstance instance = loadInstance(id);
        SysApprovalNode current = instance.getCurrentNodeId() == null
                ? null
                : nodeRepository.findById(instance.getCurrentNodeId()).orElse(null);
        return toInstanceResponse(instance, current);
    }

    /**
     * Returns the audit trail of one instance, oldest action first.
     */
    @Transactional(readOnly = true)
    public List<ApprovalRecordResponse> listRecords(Long id) {
        loadInstance(id);
        return recordRepository.findByInstanceIdOrderByActedAtAsc(id).stream()
                .map(ApprovalService::toRecordResponse)
                .toList();
    }

    /**
     * Submits a document into the approval flow of its template.
     *
     * <p>The instance starts at the first {@code APPROVAL} node of the
     * template and a {@code SUBMIT} record is appended to the audit trail.
     */
    @Transactional
    public ApprovalInstanceResponse submit(ApprovalInstanceSubmitRequest request,
                                           String userId,
                                           String displayName) {
        SysApprovalTemplate template = templateRepository.findById(request.templateId())
                .orElseThrow(() -> new DomainNotFoundException(
                        "approval.error.template.notFound", request.templateId()));
        if (!TEMPLATE_STATUS_ENABLED.equals(template.getStatus())) {
            throw new DomainBadRequestException("approval.error.template.disabled", template.getCode());
        }

        // ★ 同一单据只允许有一条进行中的审批：重复提交会让「通过」回调执行两次
        if (instanceRepository.existsByDocTypeAndDocIdAndStatus(
                request.docType().trim(), request.docId(), ApprovalStatus.PENDING.name())) {
            throw new DomainBadRequestException(
                    "approval.error.instance.duplicate", request.docType().trim(), request.docId());
        }

        List<SysApprovalNode> nodes = nodeRepository.findByTemplateIdOrderByNodeOrder(template.getId());
        SysApprovalNode first = firstApprovalNode(nodes);
        if (first == null) {
            throw new DomainBadRequestException("approval.error.template.noApprovalNode", template.getCode());
        }

        Instant now = Instant.now(clock);
        SysApprovalInstance instance = new SysApprovalInstance(
                template.getId(),
                request.docType().trim(),
                request.docId(),
                normalizeText(request.docNo()),
                normalizeText(request.title()),
                first.getId(),
                userId,
                now);
        SysApprovalInstance saved = instanceRepository.save(instance);

        recordRepository.save(new SysApprovalRecord(
                saved.getId(),
                first.getId(),
                first.getNodeName(),
                userId,
                normalizeText(displayName),
                ApprovalAction.SUBMIT.name(),
                null,
                now));

        return toInstanceResponse(saved, first);
    }

    /**
     * Approves the current node and advances the instance to the next
     * approval node, or completes it when the last node passed.
     */
    @Transactional
    public ApprovalInstanceResponse approve(Long id,
                                            String comment,
                                            String userId,
                                            String displayName,
                                            Set<String> principalRoles) {
        SysApprovalInstance instance = loadInstance(id);
        assertPending(instance);
        SysApprovalNode current = loadCurrentNode(instance);
        assertApprover(current, resolveRoles(userId, principalRoles));

        Instant now = Instant.now(clock);
        recordRepository.save(new SysApprovalRecord(
                instance.getId(),
                current.getId(),
                current.getNodeName(),
                userId,
                normalizeText(displayName),
                ApprovalAction.APPROVE.name(),
                normalizeComment(comment),
                now));

        SysApprovalNode next = nextApprovalNode(current, instance.getTemplateId());
        if (next == null) {
            instance.finish(ApprovalStatus.APPROVED, now);
            SysApprovalInstance saved = instanceRepository.save(instance);
            notifyApproved(saved);
            return toInstanceResponse(saved, null);
        }

        instance.setCurrentNodeId(next.getId());
        SysApprovalInstance saved = instanceRepository.save(instance);
        return toInstanceResponse(saved, next);
    }

    /**
     * Rejects the current node. Rejection is terminal: the document module is
     * notified so that it can roll the document back.
     */
    @Transactional
    public ApprovalInstanceResponse reject(Long id,
                                           String comment,
                                           String userId,
                                           String displayName,
                                           Set<String> principalRoles) {
        SysApprovalInstance instance = loadInstance(id);
        assertPending(instance);
        SysApprovalNode current = loadCurrentNode(instance);
        assertApprover(current, resolveRoles(userId, principalRoles));

        Instant now = Instant.now(clock);
        recordRepository.save(new SysApprovalRecord(
                instance.getId(),
                current.getId(),
                current.getNodeName(),
                userId,
                normalizeText(displayName),
                ApprovalAction.REJECT.name(),
                normalizeComment(comment),
                now));

        instance.finish(ApprovalStatus.REJECTED, now);
        SysApprovalInstance saved = instanceRepository.save(instance);
        notifyRejected(saved, normalizeComment(comment));
        return toInstanceResponse(saved, null);
    }

    /**
     * Withdraws a running instance. Only the submitter or an administrator may
     * cancel a flow.
     */
    @Transactional
    public ApprovalInstanceResponse cancel(Long id,
                                           String comment,
                                           String userId,
                                           String displayName,
                                           Set<String> principalRoles) {
        SysApprovalInstance instance = loadInstance(id);
        assertPending(instance);
        Set<String> roles = resolveRoles(userId, principalRoles);
        if (!isSubmitter(instance, userId) && !hasAdminRole(roles)) {
            throw new DomainForbiddenException("approval.error.instance.cancelForbidden", id);
        }

        Instant now = Instant.now(clock);
        recordRepository.save(new SysApprovalRecord(
                instance.getId(),
                instance.getCurrentNodeId(),
                currentNodeName(instance),
                userId,
                normalizeText(displayName),
                ApprovalAction.CANCEL.name(),
                normalizeComment(comment),
                now));

        instance.finish(ApprovalStatus.CANCELLED, now);
        SysApprovalInstance saved = instanceRepository.save(instance);
        return toInstanceResponse(saved, null);
    }

    /**
     * Returns the tasks the given user may act on: every running instance
     * whose current node asks for one of the roles the user holds.
     */
    @Transactional(readOnly = true)
    public PageResponse<ApprovalTaskResponse> listTasks(String userId,
                                                        Set<String> principalRoles,
                                                        int page,
                                                        int size) {
        Set<String> roles = resolveRoles(userId, principalRoles);
        if (roles.isEmpty()) {
            return new PageResponse<>(List.of(), 0, page, size);
        }

        List<SysApprovalNode> nodes = nodeRepository.findByApproverRoleIn(roles).stream()
                .filter(node -> ApprovalNodeType.parse(node.getNodeType()).isApproval())
                .toList();
        if (nodes.isEmpty()) {
            return new PageResponse<>(List.of(), 0, page, size);
        }

        Map<Long, SysApprovalNode> nodeById = nodes.stream()
                .filter(node -> node.getId() != null)
                .collect(Collectors.toMap(SysApprovalNode::getId, Function.identity(), (left, right) -> left));
        List<Long> nodeIds = new ArrayList<>(nodeById.keySet());

        Pageable pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.ASC, "submittedAt"));
        Page<SysApprovalInstance> result = instanceRepository.searchPendingByCurrentNodeIdIn(nodeIds, pageable);

        List<ApprovalTaskResponse> items = result.getContent().stream()
                .map(instance -> {
                    SysApprovalNode node = nodeById.get(instance.getCurrentNodeId());
                    return new ApprovalTaskResponse(
                            instance.getId(),
                            instance.getDocType(),
                            instance.getDocId(),
                            instance.getDocNo(),
                            instance.getTitle(),
                            node == null ? null : node.getNodeName(),
                            node == null ? null : node.getApproverRole(),
                            instance.getSubmittedAt(),
                            instance.getSubmittedBy());
                })
                .toList();
        return new PageResponse<>(items, result.getTotalElements(), result.getNumber(), result.getSize());
    }

    /**
     * Returns the role codes of the user: the roles carried by the session
     * principal plus the roles persisted in the RBAC tables.
     */
    private Set<String> resolveRoles(String userId, Set<String> principalRoles) {
        Set<String> roles = new LinkedHashSet<>();
        if (principalRoles != null) {
            roles.addAll(principalRoles);
        }
        if (StringUtils.hasText(userId)) {
            roles.addAll(rbacService.getUserRoleCodes(userId));
        }
        return roles;
    }

    private void assertApprover(SysApprovalNode current, Set<String> roles) {
        String requiredRole = current.getApproverRole();
        if (roles.contains(requiredRole)) {
            return;
        }
        throw new DomainForbiddenException("approval.error.instance.notApprover", requiredRole);
    }

    private void assertPending(SysApprovalInstance instance) {
        if (instance.resolvedStatus() != ApprovalStatus.PENDING) {
            throw new DomainBadRequestException(
                    "approval.error.instance.notPending", instance.getId(), instance.getStatus());
        }
    }

    private boolean isSubmitter(SysApprovalInstance instance, String userId) {
        return StringUtils.hasText(instance.getSubmittedBy())
                && instance.getSubmittedBy().equals(userId);
    }

    private boolean hasAdminRole(Set<String> roles) {
        return roles.stream().anyMatch(ADMIN_ROLES::contains);
    }

    private SysApprovalNode firstApprovalNode(List<SysApprovalNode> nodes) {
        return nodes.stream()
                .filter(node -> ApprovalNodeType.parse(node.getNodeType()).isApproval())
                .findFirst()
                .orElse(null);
    }

    private SysApprovalNode nextApprovalNode(SysApprovalNode current, Long templateId) {
        return nodeRepository.findByTemplateIdOrderByNodeOrder(templateId).stream()
                .filter(node -> ApprovalNodeType.parse(node.getNodeType()).isApproval())
                .filter(node -> current.getNodeOrder() == null
                        || node.getNodeOrder() == null
                        || node.getNodeOrder() > current.getNodeOrder())
                .findFirst()
                .orElse(null);
    }

    private SysApprovalNode loadCurrentNode(SysApprovalInstance instance) {
        if (instance.getCurrentNodeId() == null) {
            throw new DomainBadRequestException("approval.error.instance.noCurrentNode", instance.getId());
        }
        return nodeRepository.findById(instance.getCurrentNodeId())
                .orElseThrow(() -> new DomainBadRequestException(
                        "approval.error.instance.noCurrentNode", instance.getId()));
    }

    private String currentNodeName(SysApprovalInstance instance) {
        if (instance.getCurrentNodeId() == null) {
            return null;
        }
        return nodeRepository.findById(instance.getCurrentNodeId())
                .map(SysApprovalNode::getNodeName)
                .orElse(null);
    }

    private Map<Long, SysApprovalNode> nodesById(List<Long> templateIds) {
        if (templateIds.isEmpty()) {
            return Map.of();
        }
        return nodeRepository.findByTemplateIdInOrderByNodeOrder(templateIds).stream()
                .filter(node -> node.getId() != null)
                .collect(Collectors.toMap(SysApprovalNode::getId, Function.identity(), (left, right) -> left));
    }

    private SysApprovalInstance loadInstance(Long id) {
        return instanceRepository.findById(id)
                .orElseThrow(() -> new DomainNotFoundException("approval.error.instance.notFound", id));
    }

    /**
     * Notifies the document module that the flow ended successfully. The
     * callback is optional; a failing callback never breaks the flow.
     */
    private void notifyApproved(SysApprovalInstance instance) {
        DocumentApprovalCallback callback = callbackProvider.getIfAvailable();
        if (callback == null) {
            return;
        }
        try {
            callback.onApproved(instance.getDocType(), instance.getDocId(), instance.getDocNo());
        } catch (RuntimeException ex) {
            logger.warn("approval callback onApproved failed for instance {}", instance.getId(), ex);
        }
    }

    /**
     * Notifies the document module that the flow ended in a rejection. The
     * callback is optional; a failing callback never breaks the flow.
     */
    private void notifyRejected(SysApprovalInstance instance, String reason) {
        DocumentApprovalCallback callback = callbackProvider.getIfAvailable();
        if (callback == null) {
            return;
        }
        try {
            callback.onRejected(instance.getDocType(), instance.getDocId(), instance.getDocNo(), reason);
        } catch (RuntimeException ex) {
            logger.warn("approval callback onRejected failed for instance {}", instance.getId(), ex);
        }
    }

    private String normalizeText(String value) {
        return StringUtils.hasText(value) ? value.trim() : null;
    }

    private String normalizeComment(String comment) {
        return StringUtils.hasText(comment) ? comment.trim() : null;
    }

    private ApprovalInstanceResponse toInstanceResponse(SysApprovalInstance instance, SysApprovalNode currentNode) {
        return new ApprovalInstanceResponse(
                instance.getId(),
                instance.getTemplateId(),
                instance.getDocType(),
                instance.getDocId(),
                instance.getDocNo(),
                instance.getTitle(),
                instance.getCurrentNodeId(),
                currentNode == null ? null : currentNode.getNodeName(),
                instance.getStatus(),
                instance.getSubmittedBy(),
                instance.getSubmittedAt(),
                instance.getFinishedAt());
    }

    private static ApprovalRecordResponse toRecordResponse(SysApprovalRecord record) {
        return new ApprovalRecordResponse(
                record.getId(),
                record.getNodeName(),
                record.getApproverName(),
                record.getAction(),
                record.getComment(),
                record.getActedAt());
    }
}
