package com.suesea.erp.controller;

import com.suesea.erp.auth.device.DeviceAuthService;
import com.suesea.erp.auth.rbac.PlatformPrincipal;
import com.suesea.erp.domain.namespace.Namespace;
import com.suesea.erp.domain.namespace.NamespaceMember;
import com.suesea.erp.domain.namespace.NamespaceMemberRepository;
import com.suesea.erp.domain.namespace.NamespaceRole;
import com.suesea.erp.domain.namespace.NamespaceStatus;
import com.suesea.erp.domain.namespace.NamespaceType;
import com.suesea.erp.domain.user.UserAccount;
import com.suesea.erp.dto.MemberResponse;
import com.suesea.erp.dto.NamespaceCandidateUserResponse;
import com.suesea.erp.dto.NamespaceResponse;
import com.suesea.erp.dto.PageResponse;
import com.suesea.erp.service.NamespacePortalCommandAppService;
import com.suesea.erp.service.NamespacePortalQueryAppService;
import com.suesea.erp.service.NamespaceMemberCandidateService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import java.util.List;
import java.util.Set;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class NamespaceWorkflowContractTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private NamespacePortalCommandAppService namespacePortalCommandAppService;

    @MockitoBean
    private NamespacePortalQueryAppService namespacePortalQueryAppService;

    @MockitoBean
    private NamespaceMemberCandidateService namespaceMemberCandidateService;

    @MockitoBean
    private NamespaceMemberRepository namespaceMemberRepository;

    @MockitoBean
    private DeviceAuthService deviceAuthService;

    @Test
    void namespaceWorkflowEndpoints_shareExpectedEnvelopeShapes() throws Exception {
        Namespace namespace = namespace(7L, "team-flow", NamespaceStatus.ACTIVE, NamespaceType.TEAM);
        Namespace frozen = namespace(7L, "team-flow", NamespaceStatus.FROZEN, NamespaceType.TEAM);
        Namespace archived = namespace(7L, "team-flow", NamespaceStatus.ARCHIVED, NamespaceType.TEAM);
        NamespaceMember adminMember = new NamespaceMember(7L, "user-admin", NamespaceRole.ADMIN);
        UserAccount adminUser = new UserAccount("user-admin", "Admin", "admin@example.com", null);
        setMemberId(adminMember, 11L);
        NamespaceResponse namespaceResponse = NamespaceResponse.from(namespace);
        NamespaceResponse frozenResponse = NamespaceResponse.from(frozen);
        NamespaceResponse archivedResponse = NamespaceResponse.from(archived);
        MemberResponse adminMemberResponse = MemberResponse.from(
                adminMember,
                new UserAccount("user-admin", "Admin", "admin@example.com", null)
        );

        given(namespacePortalCommandAppService.createNamespace(any(), any()))
                .willReturn(namespaceResponse);
        given(namespacePortalCommandAppService.freezeNamespace(eq("team-flow"), any(), eq("owner-1"), any()))
                .willReturn(frozenResponse);
        given(namespacePortalCommandAppService.archiveNamespace(eq("team-flow"), any(), eq("owner-1"), any()))
                .willReturn(archivedResponse);
        given(namespaceMemberCandidateService.searchCandidates("team-flow", "admin", "owner-1", 10))
                .willReturn(List.of(new NamespaceCandidateUserResponse("user-admin", "Admin", "admin@example.com", "ACTIVE")));
        given(namespacePortalCommandAppService.addMember("team-flow", "user-admin", NamespaceRole.ADMIN, "owner-1"))
                .willReturn(adminMemberResponse);
        given(namespacePortalQueryAppService.listMembers(eq("team-flow"), any(org.springframework.data.domain.Pageable.class), eq("owner-1")))
                .willReturn(new PageResponse<>(List.of(adminMemberResponse), 1, 0, 20));
        given(namespacePortalCommandAppService.updateMemberRole(eq("team-flow"), eq("user-admin"), any(), eq("owner-1")))
                .willReturn(adminMemberResponse);
        given(namespacePortalCommandAppService.removeMember("team-flow", "user-admin", "owner-1"))
                .willReturn(new com.suesea.erp.dto.MessageResponse("Member removed successfully"));

        mockMvc.perform(post("/api/web/namespaces")
                        .with(csrf())
                        .with(auth("owner-1", Set.of("SUPER_ADMIN")))
                        .requestAttr("userId", "owner-1")
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("{\"slug\":\"team-flow\",\"displayName\":\"Team Flow\",\"description\":\"workflow\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.data.slug").value("team-flow"));

        mockMvc.perform(get("/api/web/namespaces/team-flow/member-candidates")
                        .param("search", "admin")
                        .with(auth("owner-1"))
                        .requestAttr("userId", "owner-1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.data[0].userId").value("user-admin"));

        mockMvc.perform(post("/api/web/namespaces/team-flow/members")
                        .with(csrf())
                        .with(auth("owner-1"))
                        .requestAttr("userId", "owner-1")
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("{\"userId\":\"user-admin\",\"role\":\"ADMIN\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.data.userId").value("user-admin"))
                .andExpect(jsonPath("$.data.displayName").value("Admin"))
                .andExpect(jsonPath("$.data.email").value("admin@example.com"));

        mockMvc.perform(get("/api/web/namespaces/team-flow/members")
                        .with(auth("owner-1"))
                        .requestAttr("userId", "owner-1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.data.items[0].userId").value("user-admin"))
                .andExpect(jsonPath("$.data.items[0].displayName").value("Admin"))
                .andExpect(jsonPath("$.data.items[0].email").value("admin@example.com"));

        mockMvc.perform(put("/api/web/namespaces/team-flow/members/user-admin/role")
                        .with(csrf())
                        .with(auth("owner-1"))
                        .requestAttr("userId", "owner-1")
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("{\"role\":\"ADMIN\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.data.role").value("ADMIN"));

        mockMvc.perform(post("/api/web/namespaces/team-flow/freeze")
                        .with(csrf())
                        .with(auth("owner-1"))
                        .requestAttr("userId", "owner-1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.data.status").value("FROZEN"));

        mockMvc.perform(post("/api/web/namespaces/team-flow/archive")
                        .with(csrf())
                        .with(auth("owner-1"))
                        .requestAttr("userId", "owner-1")
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"cleanup\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.data.status").value("ARCHIVED"));

        mockMvc.perform(delete("/api/web/namespaces/team-flow/members/user-admin")
                        .with(csrf())
                        .with(auth("owner-1"))
                        .requestAttr("userId", "owner-1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.data.message").value("Member removed successfully"));
    }

    private RequestPostProcessor auth(String userId) {
      return auth(userId, Set.of());
    }

    private RequestPostProcessor auth(String userId, Set<String> platformRoles) {
      PlatformPrincipal principal = new PlatformPrincipal(
              userId,
              userId,
              userId + "@example.com",
              "",
              "session",
              platformRoles
      );
      UsernamePasswordAuthenticationToken authenticationToken = new UsernamePasswordAuthenticationToken(
              principal,
              null,
              List.of(new SimpleGrantedAuthority("ROLE_USER"))
      );
      return authentication(authenticationToken);
    }

    private Namespace namespace(Long id, String slug, NamespaceStatus status, NamespaceType type) {
        Namespace namespace = new Namespace(slug, "Team Flow", "owner-1");
        setNamespaceId(namespace, id);
        namespace.setStatus(status);
        namespace.setType(type);
        return namespace;
    }

    private void setNamespaceId(Namespace namespace, Long id) {
        org.springframework.test.util.ReflectionTestUtils.setField(namespace, "id", id);
    }

    private void setMemberId(NamespaceMember member, Long id) {
        org.springframework.test.util.ReflectionTestUtils.setField(member, "id", id);
    }
}
