package com.iflytek.skillhub.service;

import com.iflytek.skillhub.auth.rbac.RbacService;
import com.iflytek.skillhub.domain.approval.ApprovalAction;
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
import com.iflytek.skillhub.dto.ApprovalInstanceSubmitRequest;
import com.iflytek.skillhub.dto.PageResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Unit tests of the generic approval flow engine.
 */
class ApprovalServiceTest {

    private static final Instant FIXED_NOW = Instant.parse("2026-12-04T10:00:00Z");

    private static final Long TEMPLATE_ID = 1L;
    private static final Long FIRST_NODE_ID = 10L;
    private static final Long SECOND_NODE_ID = 11L;
    private static final Long INSTANCE_ID = 100L;

    private static final String APPROVER_ROLE = "PURCHASE_MANAGER";

    private final SysApprovalTemplateRepository templateRepository = mock(SysApprovalTemplateRepository.class);
    private final SysApprovalNodeRepository nodeRepository = mock(SysApprovalNodeRepository.class);
    private final SysApprovalInstanceRepository instanceRepository = mock(SysApprovalInstanceRepository.class);
    private final SysApprovalRecordRepository recordRepository = mock(SysApprovalRecordRepository.class);
    private final RbacService rbacService = mock(RbacService.class);
    @SuppressWarnings("unchecked")
    private final ObjectProvider<DocumentApprovalCallback> callbackProvider = mock(ObjectProvider.class);
    private final DocumentApprovalCallback callback = mock(DocumentApprovalCallback.class);

    private ApprovalService service;

    @BeforeEach
    void setUp() {
        when(callbackProvider.getIfAvailable()).thenReturn(callback);
        when(rbacService.getUserRoleCodes(any())).thenReturn(Set.of());
        service = new ApprovalService(
                templateRepository,
                nodeRepository,
                instanceRepository,
                recordRepository,
                rbacService,
                callbackProvider,
                Clock.fixed(FIXED_NOW, ZoneOffset.UTC));
    }

    @Test
    void submit_startsAtFirstApprovalNode() {
        SysApprovalTemplate template = template(TEMPLATE_ID);
        SysApprovalNode first = node(FIRST_NODE_ID, 1, APPROVER_ROLE);
        SysApprovalNode second = node(SECOND_NODE_ID, 2, "FINANCE_MANAGER");
        when(templateRepository.findById(TEMPLATE_ID)).thenReturn(Optional.of(template));
        when(nodeRepository.findByTemplateIdOrderByNodeOrder(TEMPLATE_ID)).thenReturn(List.of(first, second));
        when(instanceRepository.save(any(SysApprovalInstance.class))).thenAnswer(invocation -> {
            SysApprovalInstance instance = invocation.getArgument(0);
            ReflectionTestUtils.setField(instance, "id", INSTANCE_ID);
            return instance;
        });

        var response = service.submit(
                new ApprovalInstanceSubmitRequest(TEMPLATE_ID, "PURCHASE_ORDER", 55L, "PO-001", "采购单"),
                "submitter",
                "张三");

        assertThat(response.id()).isEqualTo(INSTANCE_ID);
        assertThat(response.currentNodeId()).isEqualTo(FIRST_NODE_ID);
        assertThat(response.currentNodeName()).isEqualTo("经理审批");
        assertThat(response.status()).isEqualTo(ApprovalStatus.PENDING.name());
        assertThat(response.submittedBy()).isEqualTo("submitter");
        assertThat(response.submittedAt()).isEqualTo(FIXED_NOW);
        assertThat(response.finishedAt()).isNull();

        ArgumentCaptor<SysApprovalRecord> captor = ArgumentCaptor.forClass(SysApprovalRecord.class);
        verify(recordRepository).save(captor.capture());
        assertThat(captor.getValue().getAction()).isEqualTo(ApprovalAction.SUBMIT.name());
        assertThat(captor.getValue().getNodeId()).isEqualTo(FIRST_NODE_ID);
    }

    @Test
    void submit_rejectsDuplicatePendingInstance() {
        when(templateRepository.findById(TEMPLATE_ID)).thenReturn(Optional.of(template(TEMPLATE_ID)));
        when(instanceRepository.existsByDocTypeAndDocIdAndStatus(
                "PURCHASE_ORDER", 55L, ApprovalStatus.PENDING.name())).thenReturn(true);

        assertThrows(DomainBadRequestException.class, () -> service.submit(
                new ApprovalInstanceSubmitRequest(TEMPLATE_ID, "PURCHASE_ORDER", 55L, "PO-001", "采购单"),
                "submitter",
                "张三"));

        verify(instanceRepository, never()).save(any(SysApprovalInstance.class));
    }

    @Test
    void approve_advancesToNextApprovalNode() {
        SysApprovalNode first = node(FIRST_NODE_ID, 1, APPROVER_ROLE);
        SysApprovalNode second = node(SECOND_NODE_ID, 2, "FINANCE_MANAGER");
        SysApprovalInstance instance = instance(INSTANCE_ID, FIRST_NODE_ID, ApprovalStatus.PENDING);
        when(instanceRepository.findById(INSTANCE_ID)).thenReturn(Optional.of(instance));
        when(nodeRepository.findById(FIRST_NODE_ID)).thenReturn(Optional.of(first));
        when(nodeRepository.findByTemplateIdOrderByNodeOrder(TEMPLATE_ID)).thenReturn(List.of(first, second));
        when(instanceRepository.save(any(SysApprovalInstance.class))).thenAnswer(invocation -> invocation.getArgument(0));

        var response = service.approve(INSTANCE_ID, "同意", "approver", "李四", Set.of(APPROVER_ROLE));

        assertThat(response.currentNodeId()).isEqualTo(SECOND_NODE_ID);
        assertThat(response.currentNodeName()).isEqualTo("财务审批");
        assertThat(response.status()).isEqualTo(ApprovalStatus.PENDING.name());
        assertThat(response.finishedAt()).isNull();
        verify(callback, never()).onApproved(any(), any(), any());
    }

    @Test
    void approve_onLastNode_completesInstance() {
        SysApprovalNode first = node(FIRST_NODE_ID, 1, APPROVER_ROLE);
        SysApprovalNode second = node(SECOND_NODE_ID, 2, "FINANCE_MANAGER");
        SysApprovalInstance instance = instance(INSTANCE_ID, SECOND_NODE_ID, ApprovalStatus.PENDING);
        when(instanceRepository.findById(INSTANCE_ID)).thenReturn(Optional.of(instance));
        when(nodeRepository.findById(SECOND_NODE_ID)).thenReturn(Optional.of(second));
        when(nodeRepository.findByTemplateIdOrderByNodeOrder(TEMPLATE_ID)).thenReturn(List.of(first, second));
        when(instanceRepository.save(any(SysApprovalInstance.class))).thenAnswer(invocation -> invocation.getArgument(0));

        var response = service.approve(INSTANCE_ID, "同意", "approver", "李四", Set.of("FINANCE_MANAGER"));

        assertThat(response.status()).isEqualTo(ApprovalStatus.APPROVED.name());
        assertThat(response.finishedAt()).isEqualTo(FIXED_NOW);
        assertThat(response.currentNodeId()).isNull();
        verify(callback).onApproved("PURCHASE_ORDER", 55L, "PO-001");
    }

    @Test
    void reject_marksInstanceRejected() {
        SysApprovalNode first = node(FIRST_NODE_ID, 1, APPROVER_ROLE);
        SysApprovalInstance instance = instance(INSTANCE_ID, FIRST_NODE_ID, ApprovalStatus.PENDING);
        when(instanceRepository.findById(INSTANCE_ID)).thenReturn(Optional.of(instance));
        when(nodeRepository.findById(FIRST_NODE_ID)).thenReturn(Optional.of(first));
        when(instanceRepository.save(any(SysApprovalInstance.class))).thenAnswer(invocation -> invocation.getArgument(0));

        var response = service.reject(INSTANCE_ID, "预算不足", "approver", "李四", Set.of(APPROVER_ROLE));

        assertThat(response.status()).isEqualTo(ApprovalStatus.REJECTED.name());
        assertThat(response.finishedAt()).isEqualTo(FIXED_NOW);
        assertThat(response.currentNodeId()).isNull();
        verify(callback).onRejected("PURCHASE_ORDER", 55L, "PO-001", "预算不足");
    }

    @Test
    void approve_withUnauthorisedRole_isRejected() {
        SysApprovalNode first = node(FIRST_NODE_ID, 1, APPROVER_ROLE);
        SysApprovalInstance instance = instance(INSTANCE_ID, FIRST_NODE_ID, ApprovalStatus.PENDING);
        when(instanceRepository.findById(INSTANCE_ID)).thenReturn(Optional.of(instance));
        when(nodeRepository.findById(FIRST_NODE_ID)).thenReturn(Optional.of(first));

        assertThrows(DomainForbiddenException.class,
                () -> service.approve(INSTANCE_ID, "同意", "other", "王五", Set.of("SALES_MANAGER")));
        verify(recordRepository, never()).save(any());
        verify(instanceRepository, never()).save(any());
    }

    @Test
    void listTasks_returnsOnlyInstancesOfMatchingRole() {
        SysApprovalNode first = node(FIRST_NODE_ID, 1, APPROVER_ROLE);
        SysApprovalInstance instance = instance(INSTANCE_ID, FIRST_NODE_ID, ApprovalStatus.PENDING);
        when(rbacService.getUserRoleCodes("approver")).thenReturn(Set.of(APPROVER_ROLE));
        when(nodeRepository.findByApproverRoleIn(Set.of(APPROVER_ROLE))).thenReturn(List.of(first));
        Pageable pageable = PageRequest.of(0, 20, Sort.by(Sort.Direction.ASC, "submittedAt"));
        when(instanceRepository.searchPendingByCurrentNodeIdIn(eq(List.of(FIRST_NODE_ID)), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(instance), pageable, 1));

        PageResponse<?> response = service.listTasks("approver", Set.of(), 0, 20);

        assertThat(response.total()).isEqualTo(1);
        assertThat(response.items()).hasSize(1);
        assertThat(response.items().get(0)).extracting("instanceId", "nodeName", "approverRole")
                .containsExactly(INSTANCE_ID, "经理审批", APPROVER_ROLE);
    }

    @Test
    void listTasks_withoutMatchingRole_isEmpty() {
        when(rbacService.getUserRoleCodes("nobody")).thenReturn(Set.of("VIEWER"));
        when(nodeRepository.findByApproverRoleIn(Set.of("VIEWER"))).thenReturn(List.of());

        PageResponse<?> response = service.listTasks("nobody", Set.of(), 0, 20);

        assertThat(response.total()).isZero();
        assertThat(response.items()).isEmpty();
    }

    @Test
    void cancel_bySubmitter_endsInstance() {
        SysApprovalNode first = node(FIRST_NODE_ID, 1, APPROVER_ROLE);
        SysApprovalInstance instance = instance(INSTANCE_ID, FIRST_NODE_ID, ApprovalStatus.PENDING);
        when(instanceRepository.findById(INSTANCE_ID)).thenReturn(Optional.of(instance));
        when(nodeRepository.findById(FIRST_NODE_ID)).thenReturn(Optional.of(first));
        when(instanceRepository.save(any(SysApprovalInstance.class))).thenAnswer(invocation -> invocation.getArgument(0));

        var response = service.cancel(INSTANCE_ID, "撤回", "submitter", "张三", Set.of());

        assertThat(response.status()).isEqualTo(ApprovalStatus.CANCELLED.name());
        assertThat(response.finishedAt()).isEqualTo(FIXED_NOW);
    }

    @Test
    void cancel_byUnrelatedUser_isRejected() {
        SysApprovalNode first = node(FIRST_NODE_ID, 1, APPROVER_ROLE);
        SysApprovalInstance instance = instance(INSTANCE_ID, FIRST_NODE_ID, ApprovalStatus.PENDING);
        when(instanceRepository.findById(INSTANCE_ID)).thenReturn(Optional.of(instance));
        when(nodeRepository.findById(FIRST_NODE_ID)).thenReturn(Optional.of(first));

        assertThrows(DomainForbiddenException.class,
                () -> service.cancel(INSTANCE_ID, "撤回", "stranger", "王五", Set.of("VIEWER")));
    }

    private SysApprovalTemplate template(Long id) {
        SysApprovalTemplate template = new SysApprovalTemplate(
                "PURCHASE_ORDER_APPROVAL", "采购单审批", "PURCHASE_ORDER", "1", null);
        ReflectionTestUtils.setField(template, "id", id);
        return template;
    }

    private SysApprovalNode node(Long id, int order, String approverRole) {
        SysApprovalNode node = new SysApprovalNode(
                TEMPLATE_ID,
                order == 1 ? "经理审批" : "财务审批",
                order,
                approverRole,
                "APPROVAL");
        ReflectionTestUtils.setField(node, "id", id);
        return node;
    }

    private SysApprovalInstance instance(Long id, Long currentNodeId, ApprovalStatus status) {
        SysApprovalInstance instance = new SysApprovalInstance(
                TEMPLATE_ID, "PURCHASE_ORDER", 55L, "PO-001", "采购单", currentNodeId, "submitter", FIXED_NOW);
        ReflectionTestUtils.setField(instance, "id", id);
        instance.setStatus(status.name());
        return instance;
    }
}
