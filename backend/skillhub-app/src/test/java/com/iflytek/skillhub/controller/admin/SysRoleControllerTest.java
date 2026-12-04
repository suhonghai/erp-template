package com.iflytek.skillhub.controller.admin;

import com.iflytek.skillhub.TestRedisConfig;
import com.iflytek.skillhub.auth.rbac.PlatformPrincipal;
import com.iflytek.skillhub.domain.namespace.NamespaceMemberRepository;
import com.iflytek.skillhub.dto.PageResponse;
import com.iflytek.skillhub.dto.SysRoleResponse;
import com.iflytek.skillhub.service.SysRoleService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.List;
import java.util.Set;

import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(TestRedisConfig.class)
class SysRoleControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private NamespaceMemberRepository namespaceMemberRepository;

    @MockBean
    private SysRoleService sysRoleService;

    private UsernamePasswordAuthenticationToken adminAuth(String role) {
        PlatformPrincipal principal = new PlatformPrincipal(
                "user-1", "admin", "admin@example.com", "", "github", Set.of(role));
        return new UsernamePasswordAuthenticationToken(
                principal, null, List.of(new SimpleGrantedAuthority("ROLE_" + role)));
    }

    @Test
    void listRoles_unauthenticated_returns401() throws Exception {
        mockMvc.perform(get("/api/v1/admin/roles"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value(401));
    }

    @Test
    void listRoles_withUserAdminRole_returns200() throws Exception {
        when(sysRoleService.listRoles(anyString(), org.mockito.ArgumentMatchers.anyInt(),
                org.mockito.ArgumentMatchers.anyInt()))
                .thenReturn(new PageResponse<>(List.of(new SysRoleResponse(
                        1L, "USER_ADMIN", "用户管理员", "desc", "1", 3L,
                        Instant.parse("2026-12-04T01:00:00Z"))), 1, 0, 20));

        mockMvc.perform(get("/api/v1/admin/roles").param("search", "admin")
                        .with(authentication(adminAuth("USER_ADMIN"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items[0].roleCode").value("USER_ADMIN"))
                .andExpect(jsonPath("$.data.items[0].userCount").value(3));
    }

    @Test
    void listPermissions_withSuperAdminRole_returns200() throws Exception {
        when(sysRoleService.listPermissions(anyString()))
                .thenReturn(List.of(new com.iflytek.skillhub.dto.SysPermissionResponse(
                        "system:user:list", "用户查询", "system")));

        mockMvc.perform(get("/api/v1/admin/permissions").param("search", "user")
                        .with(authentication(adminAuth("SUPER_ADMIN"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].code").value("system:user:list"))
                .andExpect(jsonPath("$.data[0].group").value("system"));
    }

    @Test
    void listRoles_withPlainUserRole_returns403() throws Exception {
        mockMvc.perform(get("/api/v1/admin/roles").with(authentication(adminAuth("USER"))))
                .andExpect(status().isForbidden());
    }

    @Test
    void updateRolePermissions_delegatesToService() throws Exception {
        when(sysRoleService.updateRolePermissions(org.mockito.ArgumentMatchers.eq(1L), anyList()))
                .thenReturn(List.of("system:user:list"));

        mockMvc.perform(put("/api/v1/admin/roles/1/permissions")
                        .with(authentication(adminAuth("USER_ADMIN")))
                        .contentType("application/json")
                        .content("{\"permissions\":[\"system:user:list\"]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0]").value("system:user:list"));

        verify(sysRoleService).updateRolePermissions(1L, List.of("system:user:list"));
        verify(sysRoleService, never()).deleteRole(org.mockito.ArgumentMatchers.anyLong());
    }
}
