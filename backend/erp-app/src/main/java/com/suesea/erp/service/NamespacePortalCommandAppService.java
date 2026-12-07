package com.suesea.erp.service;

import com.suesea.erp.auth.rbac.PlatformPrincipal;
import com.suesea.erp.domain.namespace.Namespace;
import com.suesea.erp.domain.namespace.NamespaceGovernanceService;
import com.suesea.erp.domain.namespace.NamespaceMember;
import com.suesea.erp.domain.namespace.NamespaceMemberService;
import com.suesea.erp.domain.namespace.NamespaceRepository;
import com.suesea.erp.domain.namespace.NamespaceService;
import com.suesea.erp.domain.user.UserAccount;
import com.suesea.erp.domain.user.UserAccountRepository;
import com.suesea.erp.dto.BatchMemberRequest;
import com.suesea.erp.dto.BatchMemberResponse;
import com.suesea.erp.dto.BatchMemberResult;
import com.suesea.erp.dto.MemberResponse;
import com.suesea.erp.dto.MessageResponse;
import com.suesea.erp.dto.NamespaceLifecycleRequest;
import com.suesea.erp.dto.NamespaceRequest;
import com.suesea.erp.dto.NamespaceResponse;
import com.suesea.erp.dto.MemberRequest;
import com.suesea.erp.dto.UpdateMemberRoleRequest;
import com.suesea.erp.exception.ForbiddenException;
import com.suesea.erp.exception.UnauthorizedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;

/**
 * Command-facing namespace application service for portal endpoints.
 */
@Service
public class NamespacePortalCommandAppService {

    private final NamespaceService namespaceService;
    private final NamespaceRepository namespaceRepository;
    private final NamespaceGovernanceService namespaceGovernanceService;
    private final NamespaceMemberService namespaceMemberService;
    private final UserAccountRepository userAccountRepository;

    public NamespacePortalCommandAppService(NamespaceService namespaceService,
                                            NamespaceRepository namespaceRepository,
                                            NamespaceGovernanceService namespaceGovernanceService,
                                            NamespaceMemberService namespaceMemberService,
                                            UserAccountRepository userAccountRepository) {
        this.namespaceService = namespaceService;
        this.namespaceRepository = namespaceRepository;
        this.namespaceGovernanceService = namespaceGovernanceService;
        this.namespaceMemberService = namespaceMemberService;
        this.userAccountRepository = userAccountRepository;
    }

    @Transactional
    public NamespaceResponse createNamespace(NamespaceRequest request, PlatformPrincipal principal) {
        if (principal == null) {
            throw new UnauthorizedException("error.auth.required");
        }
        if (!canCreateNamespace(principal)) {
            throw new ForbiddenException("error.namespace.create.platformAdminRequired");
        }

        Namespace namespace = namespaceService.createNamespace(
                request.slug(),
                request.displayName(),
                request.description(),
                principal.userId()
        );
        return NamespaceResponse.from(namespace);
    }

    @Transactional
    public NamespaceResponse updateNamespace(String slug, NamespaceRequest request, String userId) {
        Namespace namespace = namespaceService.getNamespaceBySlug(slug);
        Namespace updated = namespaceService.updateNamespace(
                namespace.getId(),
                request.displayName(),
                request.description(),
                null,
                userId
        );
        return NamespaceResponse.from(updated);
    }

    @Transactional
    public MessageResponse deleteNamespace(String slug, String userId) {
        Namespace namespace = namespaceService.getNamespaceBySlug(slug);
        namespaceService.deleteNamespace(namespace.getId(), userId);
        return new MessageResponse("Namespace deleted successfully");
    }

    @Transactional
    public NamespaceResponse freezeNamespace(String slug,
                                             NamespaceLifecycleRequest request,
                                             String userId,
                                             AuditRequestContext auditContext) {
        Namespace namespace = namespaceGovernanceService.freezeNamespace(
                slug,
                userId,
                request != null ? request.reason() : null,
                null,
                auditContext.clientIp(),
                auditContext.userAgent()
        );
        return NamespaceResponse.from(namespace);
    }

    @Transactional
    public NamespaceResponse unfreezeNamespace(String slug, String userId, AuditRequestContext auditContext) {
        Namespace namespace = namespaceGovernanceService.unfreezeNamespace(
                slug,
                userId,
                null,
                auditContext.clientIp(),
                auditContext.userAgent()
        );
        return NamespaceResponse.from(namespace);
    }

    @Transactional
    public NamespaceResponse archiveNamespace(String slug,
                                              NamespaceLifecycleRequest request,
                                              String userId,
                                              AuditRequestContext auditContext) {
        Namespace namespace = namespaceGovernanceService.archiveNamespace(
                slug,
                userId,
                request != null ? request.reason() : null,
                null,
                auditContext.clientIp(),
                auditContext.userAgent()
        );
        return NamespaceResponse.from(namespace);
    }

    @Transactional
    public NamespaceResponse restoreNamespace(String slug, String userId, AuditRequestContext auditContext) {
        Namespace namespace = namespaceGovernanceService.restoreNamespace(
                slug,
                userId,
                null,
                auditContext.clientIp(),
                auditContext.userAgent()
        );
        return NamespaceResponse.from(namespace);
    }

    @Transactional
    public MemberResponse addMember(String slug, String memberUserId, com.suesea.erp.domain.namespace.NamespaceRole role, String operatorUserId) {
        Namespace namespace = namespaceService.getNamespaceBySlug(slug);
        NamespaceMember member = namespaceMemberService.addMember(
                namespace.getId(),
                memberUserId,
                role,
                operatorUserId
        );
        UserAccount user = userAccountRepository.findById(memberUserId).orElse(null);
        return MemberResponse.from(member, user);
    }

    // Intentionally not @Transactional: each addMember runs in its own transaction
    // so partial success is possible (some members added even if others fail).
    public BatchMemberResponse batchAddMembers(String slug, List<MemberRequest> members, String operatorUserId) {
        Namespace namespace = namespaceService.getNamespaceBySlug(slug);
        Long namespaceId = namespace.getId();

        List<BatchMemberResult> results = new ArrayList<>();
        int successCount = 0;
        int failureCount = 0;

        for (MemberRequest req : members) {
            try {
                namespaceMemberService.addMember(namespaceId, req.userId(), req.role(), operatorUserId);
                results.add(BatchMemberResult.success(req.userId(), req.role().name()));
                successCount++;
            } catch (Exception e) {
                String errorCode = mapBatchError(e);
                results.add(BatchMemberResult.failure(req.userId(), req.role().name(), errorCode));
                failureCount++;
            }
        }

        return new BatchMemberResponse(members.size(), successCount, failureCount, results);
    }

    private String mapBatchError(Exception e) {
        String msg = e.getMessage();
        if (msg == null) return "UNKNOWN_ERROR";
        if (msg.contains("alreadyExists")) return "ALREADY_MEMBER";
        if (msg.contains("owner.assignDirect")) return "INVALID_ROLE";
        if (msg.contains("notFound") || msg.contains("not found")) return "USER_NOT_FOUND";
        if (msg.contains("immutable") || msg.contains("readonly")) return "NAMESPACE_READONLY";
        return "UNKNOWN_ERROR";
    }

    @Transactional
    public MessageResponse removeMember(String slug, String memberUserId, String operatorUserId) {
        Namespace namespace = namespaceService.getNamespaceBySlug(slug);
        namespaceMemberService.removeMember(namespace.getId(), memberUserId, operatorUserId);
        return new MessageResponse("Member removed successfully");
    }

    @Transactional
    public MemberResponse updateMemberRole(String slug,
                                           String userId,
                                           UpdateMemberRoleRequest request,
                                           String operatorUserId) {
        Namespace namespace = namespaceService.getNamespaceBySlug(slug);
        NamespaceMember member = namespaceMemberService.updateMemberRole(
                namespace.getId(),
                userId,
                request.role(),
                operatorUserId
        );
        return MemberResponse.from(member, userAccountRepository.findById(userId).orElse(null));
    }

    @Transactional
    public MessageResponse transferOwnership(String slug, String newOwnerId, String currentOwnerId) {
        Namespace namespace = namespaceService.getNamespaceBySlug(slug);
        namespaceMemberService.transferOwnership(namespace.getId(), currentOwnerId, newOwnerId);
        return new MessageResponse("Ownership transferred successfully");
    }

    private boolean canCreateNamespace(PlatformPrincipal principal) {
        return principal.platformRoles().contains("SKILL_ADMIN")
                || principal.platformRoles().contains("SUPER_ADMIN");
    }
}
