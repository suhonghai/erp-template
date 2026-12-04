package com.iflytek.skillhub.service;

import com.iflytek.skillhub.domain.approval.ApprovalNodeType;
import com.iflytek.skillhub.domain.approval.SysApprovalNode;
import com.iflytek.skillhub.domain.approval.SysApprovalInstanceRepository;
import com.iflytek.skillhub.domain.approval.SysApprovalNodeRepository;
import com.iflytek.skillhub.domain.approval.SysApprovalTemplate;
import com.iflytek.skillhub.domain.approval.SysApprovalTemplateRepository;
import com.iflytek.skillhub.domain.shared.exception.DomainBadRequestException;
import com.iflytek.skillhub.domain.shared.exception.DomainNotFoundException;
import com.iflytek.skillhub.dto.ApprovalNodeRequest;
import com.iflytek.skillhub.dto.ApprovalNodeResponse;
import com.iflytek.skillhub.dto.ApprovalTemplateRequest;
import com.iflytek.skillhub.dto.ApprovalTemplateResponse;
import com.iflytek.skillhub.dto.PageResponse;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;

/**
 * Application service backing the approval template management console.
 *
 * <p>A template owns an ordered chain of approval nodes. Saving a template
 * replaces the whole chain, so the stored chain always matches exactly what
 * the administrator saw in the editor.
 */
@Service
public class ApprovalTemplateService {

    /** Enabled / disabled flag shared with the other {@code sys_*} tables. */
    private static final String STATUS_ENABLED = "1";

    private final SysApprovalTemplateRepository templateRepository;
    private final SysApprovalNodeRepository nodeRepository;
    private final SysApprovalInstanceRepository instanceRepository;

    public ApprovalTemplateService(SysApprovalTemplateRepository templateRepository,
                                   SysApprovalNodeRepository nodeRepository,
                                   SysApprovalInstanceRepository instanceRepository) {
        this.templateRepository = templateRepository;
        this.nodeRepository = nodeRepository;
        this.instanceRepository = instanceRepository;
    }

    /**
     * Lists the approval templates of the console.
     */
    @Transactional(readOnly = true)
    public PageResponse<ApprovalTemplateResponse> listTemplates(String docType,
                                                                String status,
                                                                int page,
                                                                int size) {
        Pageable pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"));
        Page<SysApprovalTemplate> result = templateRepository.search(docType, status, pageable);

        List<Long> templateIds = result.getContent().stream()
                .map(SysApprovalTemplate::getId)
                .filter(Objects::nonNull)
                .toList();
        Map<Long, Integer> nodeCounts = countNodesByTemplate(templateIds);

        List<ApprovalTemplateResponse> items = result.getContent().stream()
                .map(template -> toResponse(template, nodeCounts.getOrDefault(template.getId(), 0)))
                .toList();
        return new PageResponse<>(items, result.getTotalElements(), result.getNumber(), result.getSize());
    }

    /**
     * Returns a single approval template.
     */
    @Transactional(readOnly = true)
    public ApprovalTemplateResponse getTemplate(Long id) {
        SysApprovalTemplate template = loadTemplate(id);
        int nodeCount = nodeRepository.findByTemplateIdOrderByNodeOrder(id).size();
        return toResponse(template, nodeCount);
    }

    /**
     * Creates an approval template together with its node chain.
     */
    @Transactional
    public ApprovalTemplateResponse createTemplate(ApprovalTemplateRequest request) {
        String code = request.code().trim();
        if (templateRepository.existsByCode(code)) {
            throw new DomainBadRequestException("approval.error.template.codeDuplicate", code);
        }
        SysApprovalTemplate template = new SysApprovalTemplate(
                code,
                request.name().trim(),
                request.docType().trim(),
                resolveStatus(request.status(), STATUS_ENABLED),
                normalizeText(request.remark()));
        SysApprovalTemplate saved = templateRepository.save(template);
        int nodeCount = replaceNodes(saved.getId(), request.nodes());
        return toResponse(saved, nodeCount);
    }

    /**
     * Updates an approval template. The node chain is replaced as a whole.
     */
    @Transactional
    public ApprovalTemplateResponse updateTemplate(Long id, ApprovalTemplateRequest request) {
        SysApprovalTemplate template = loadTemplate(id);
        String code = request.code().trim();
        templateRepository.findByCode(code)
                .filter(existing -> !id.equals(existing.getId()))
                .ifPresent(existing -> {
                    throw new DomainBadRequestException("approval.error.template.codeDuplicate", code);
                });

        template.setCode(code);
        template.setName(request.name().trim());
        template.setDocType(request.docType().trim());
        template.setStatus(resolveStatus(request.status(), template.getStatus()));
        template.setRemark(normalizeText(request.remark()));
        SysApprovalTemplate saved = templateRepository.save(template);

        int nodeCount = replaceNodes(id, request.nodes());
        return toResponse(saved, nodeCount);
    }

    /**
     * Deletes an approval template that has never been used by an instance.
     *
     * <p>★ {@code sys_approval_instance.template_id} 没有配置 {@code ON DELETE CASCADE}，
     * 已经跑过流程的模板不能删，否则会撞外键约束。
     */
    @Transactional
    public void deleteTemplate(Long id) {
        SysApprovalTemplate template = loadTemplate(id);
        long used = instanceRepository.countByTemplateId(id);
        if (used > 0) {
            throw new DomainBadRequestException("approval.error.template.hasInstances", id, used);
        }
        nodeRepository.deleteByTemplateId(id);
        templateRepository.delete(template);
    }

    /**
     * Returns the ordered node chain of a template.
     */
    @Transactional(readOnly = true)
    public List<ApprovalNodeResponse> listNodes(Long id) {
        loadTemplate(id);
        return nodeRepository.findByTemplateIdOrderByNodeOrder(id).stream()
                .map(ApprovalTemplateService::toNodeResponse)
                .toList();
    }

    /**
     * Replaces the whole node chain of a template and returns the new node
     * count. Nodes are re-numbered from 1 so that the stored chain is always a
     * valid serial sequence.
     */
    private int replaceNodes(Long templateId, List<ApprovalNodeRequest> requested) {
        nodeRepository.deleteByTemplateId(templateId);
        if (requested == null || requested.isEmpty()) {
            return 0;
        }

        List<ApprovalNodeRequest> ordered = new ArrayList<>(requested);
        // List.sort 是稳定排序，nodeOrder 相同的节点保持提交顺序。
        ordered.sort(Comparator.comparingInt((ApprovalNodeRequest node) ->
                node.nodeOrder() == null ? Integer.MAX_VALUE : node.nodeOrder()));

        int order = 1;
        for (ApprovalNodeRequest node : ordered) {
            String nodeType = normalizeNodeType(node.nodeType());
            nodeRepository.save(new SysApprovalNode(
                    templateId,
                    node.nodeName().trim(),
                    order++,
                    node.approverRole().trim(),
                    nodeType));
        }
        return ordered.size();
    }

    private Map<Long, Integer> countNodesByTemplate(List<Long> templateIds) {
        if (templateIds.isEmpty()) {
            return Map.of();
        }
        return nodeRepository.findByTemplateIdInOrderByNodeOrder(templateIds).stream()
                .collect(Collectors.groupingBy(
                        SysApprovalNode::getTemplateId,
                        Collectors.collectingAndThen(Collectors.counting(), Long::intValue)));
    }

    private SysApprovalTemplate loadTemplate(Long id) {
        return templateRepository.findById(id)
                .orElseThrow(() -> new DomainNotFoundException("approval.error.template.notFound", id));
    }

    private String resolveStatus(String requested, String fallback) {
        if (!StringUtils.hasText(requested)) {
            return fallback;
        }
        String status = requested.trim();
        return switch (status.toUpperCase(Locale.ROOT)) {
            case "ENABLED", "TRUE", "ON" -> STATUS_ENABLED;
            case "DISABLED", "FALSE", "OFF" -> "0";
            default -> status;
        };
    }

    private String normalizeNodeType(String nodeType) {
        if (!StringUtils.hasText(nodeType)) {
            return ApprovalNodeType.APPROVAL.name();
        }
        String normalized = nodeType.trim().toUpperCase(Locale.ROOT);
        if (!ApprovalNodeType.parse(normalized).name().equals(normalized)) {
            throw new DomainBadRequestException("approval.error.node.typeInvalid", nodeType);
        }
        return normalized;
    }

    private String normalizeText(String value) {
        return StringUtils.hasText(value) ? value.trim() : null;
    }

    private ApprovalTemplateResponse toResponse(SysApprovalTemplate template, int nodeCount) {
        return new ApprovalTemplateResponse(
                template.getId(),
                template.getCode(),
                template.getName(),
                template.getDocType(),
                template.getStatus(),
                template.getRemark(),
                nodeCount,
                template.getCreatedAt());
    }

    static ApprovalNodeResponse toNodeResponse(SysApprovalNode node) {
        return new ApprovalNodeResponse(
                node.getId(),
                node.getNodeName(),
                node.getNodeOrder(),
                node.getApproverRole(),
                node.getNodeType());
    }
}
