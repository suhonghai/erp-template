package com.iflytek.skillhub.service;

import com.iflytek.skillhub.auth.entity.Permission;
import com.iflytek.skillhub.auth.entity.Role;
import com.iflytek.skillhub.auth.repository.PermissionRepository;
import com.iflytek.skillhub.auth.repository.RolePermissionRepository;
import com.iflytek.skillhub.auth.repository.RoleRepository;
import com.iflytek.skillhub.auth.repository.UserRoleBindingRepository;
import com.iflytek.skillhub.domain.shared.exception.DomainBadRequestException;
import com.iflytek.skillhub.domain.shared.exception.DomainNotFoundException;
import com.iflytek.skillhub.dto.PageResponse;
import com.iflytek.skillhub.dto.SysRoleRequest;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class SysRoleServiceTest {

    private final RoleRepository roleRepository = mock(RoleRepository.class);
    private final PermissionRepository permissionRepository = mock(PermissionRepository.class);
    private final RolePermissionRepository rolePermissionRepository = mock(RolePermissionRepository.class);
    private final UserRoleBindingRepository userRoleBindingRepository = mock(UserRoleBindingRepository.class);
    private final SysRoleService service = new SysRoleService(
            roleRepository, permissionRepository, rolePermissionRepository, userRoleBindingRepository);

    @Test
    void listRoles_returnsPagedRolesWithUserCount() {
        PageRequest pageable = PageRequest.of(0, 20, Sort.by(Sort.Direction.ASC, "id"));
        when(roleRepository.search("%", pageable)).thenReturn(new PageImpl<>(List.of(role(1L, "USER_ADMIN", "用户管理员")), pageable, 1));
        when(userRoleBindingRepository.countByRole_Id(1L)).thenReturn(3L);

        PageResponse<?> response = service.listRoles(null, 0, 20);

        assertThat(response.total()).isEqualTo(1);
        assertThat(response.items().get(0)).extracting("id", "roleCode", "roleName", "userCount")
                .containsExactly(1L, "USER_ADMIN", "用户管理员", 3L);
    }

    @Test
    void createRole_persistsNormalizedRole() {
        when(roleRepository.findByCode("auditor")).thenReturn(Optional.empty());
        when(roleRepository.existsByName("审计员")).thenReturn(false);
        when(roleRepository.save(any(Role.class))).thenAnswer(invocation -> {
            Role saved = invocation.getArgument(0);
            ReflectionTestUtils.setField(saved, "id", 7L);
            return saved;
        });

        var response = service.createRole(new SysRoleRequest(" auditor ", "审计员", "备注", null));

        assertThat(response.id()).isEqualTo(7L);
        assertThat(response.roleCode()).isEqualTo("AUDITOR");
        assertThat(response.roleName()).isEqualTo("审计员");
        assertThat(response.status()).isEqualTo("1");
    }

    @Test
    void createRole_withDuplicateCode_throwsBadRequest() {
        when(roleRepository.findByCode("AUDITOR")).thenReturn(Optional.of(role(1L, "AUDITOR", "审计员")));

        assertThrows(DomainBadRequestException.class,
                () -> service.createRole(new SysRoleRequest("AUDITOR", "审计员2", null, null)));

        verify(roleRepository, never()).save(any(Role.class));
    }

    @Test
    void createRole_withDuplicateName_throwsBadRequest() {
        when(roleRepository.findByCode("AUDITOR")).thenReturn(Optional.empty());
        when(roleRepository.existsByName("审计员")).thenReturn(true);

        assertThrows(DomainBadRequestException.class,
                () -> service.createRole(new SysRoleRequest("AUDITOR", "审计员", null, null)));

        verify(roleRepository, never()).save(any(Role.class));
    }

    @Test
    void updateRole_withUnknownId_throwsNotFound() {
        when(roleRepository.findById(9L)).thenReturn(Optional.empty());

        assertThrows(DomainNotFoundException.class,
                () -> service.updateRole(9L, new SysRoleRequest("X", "X", null, null)));
    }

    @Test
    void updateRole_withSameNameOfOtherRole_throwsBadRequest() {
        when(roleRepository.findById(1L)).thenReturn(Optional.of(role(1L, "AUDITOR", "审计员")));
        when(roleRepository.findByCode("AUDITOR")).thenReturn(Optional.of(role(1L, "AUDITOR", "审计员")));
        when(roleRepository.existsByNameAndIdNot("审计员2", 1L)).thenReturn(true);

        assertThrows(DomainBadRequestException.class,
                () -> service.updateRole(1L, new SysRoleRequest("AUDITOR", "审计员2", null, null)));
    }

    @Test
    void deleteRole_withBoundUsers_throwsBadRequest() {
        when(roleRepository.findById(1L)).thenReturn(Optional.of(role(1L, "AUDITOR", "审计员")));
        when(userRoleBindingRepository.countByRole_Id(1L)).thenReturn(2L);

        assertThrows(DomainBadRequestException.class, () -> service.deleteRole(1L));

        verify(rolePermissionRepository, never()).deleteByRoleId(anyLong());
        verify(roleRepository, never()).delete(any(Role.class));
    }

    @Test
    void deleteRole_builtinRole_throwsBadRequest() {
        when(roleRepository.findById(1L)).thenReturn(Optional.of(role(1L, "SUPER_ADMIN", "超级管理员")));
        when(userRoleBindingRepository.countByRole_Id(1L)).thenReturn(0L);

        assertThrows(DomainBadRequestException.class, () -> service.deleteRole(1L));

        verify(roleRepository, never()).delete(any(Role.class));
    }

    @Test
    void deleteRole_clearsPermissionBindingsThenDeletesRole() {
        Role role = role(5L, "OPERATOR", "操作员");
        when(roleRepository.findById(5L)).thenReturn(Optional.of(role));
        when(userRoleBindingRepository.countByRole_Id(5L)).thenReturn(0L);

        service.deleteRole(5L);

        verify(rolePermissionRepository).deleteByRoleId(5L);
        verify(roleRepository).delete(role);
    }

    @Test
    void listRolePermissions_returnsPermissionCodes() {
        when(roleRepository.findById(1L)).thenReturn(Optional.of(role(1L, "USER_ADMIN", "用户管理员")));
        when(rolePermissionRepository.findPermissionIdsByRoleId(1L)).thenReturn(List.of(2L, 1L));
        when(permissionRepository.findAllById(List.of(2L, 1L))).thenReturn(List.of(
                permission(1L, "system:user:list", "用户查询", "system"),
                permission(2L, "system:role:list", "角色查询", "system")));

        List<String> codes = service.listRolePermissions(1L);

        assertThat(codes).containsExactly("system:role:list", "system:user:list");
    }

    @Test
    void updateRolePermissions_replacesBindings() {
        when(roleRepository.findById(1L)).thenReturn(Optional.of(role(1L, "USER_ADMIN", "用户管理员")));
        when(permissionRepository.findByCodeIn(any())).thenReturn(List.of(
                permission(1L, "system:user:list", "用户查询", "system")));
        when(rolePermissionRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));

        List<String> codes = service.updateRolePermissions(1L, List.of(" system:user:list "));

        assertThat(codes).containsExactly("system:user:list");
        verify(rolePermissionRepository).deleteByRoleId(1L);
        verify(rolePermissionRepository).save(any());
    }

    @Test
    void updateRolePermissions_withUnknownCode_throwsBadRequest() {
        when(roleRepository.findById(1L)).thenReturn(Optional.of(role(1L, "USER_ADMIN", "用户管理员")));
        when(permissionRepository.findByCodeIn(any())).thenReturn(List.of());

        assertThrows(DomainBadRequestException.class,
                () -> service.updateRolePermissions(1L, List.of("system:unknown")));

        verify(rolePermissionRepository, never()).deleteByRoleId(anyLong());
    }

    @Test
    void listPermissions_returnsCatalogEntries() {
        when(permissionRepository.search("%system%")).thenReturn(List.of(
                permission(1L, "system:user:list", "用户查询", "system")));

        var permissions = service.listPermissions("system");

        assertThat(permissions).hasSize(1);
        assertThat(permissions.get(0)).extracting("code", "name", "group")
                .containsExactly("system:user:list", "用户查询", "system");
    }

    private Role role(Long id, String code, String name) {
        Role role = new Role();
        ReflectionTestUtils.setField(role, "id", id);
        ReflectionTestUtils.setField(role, "code", code);
        ReflectionTestUtils.setField(role, "name", name);
        ReflectionTestUtils.setField(role, "status", "1");
        ReflectionTestUtils.setField(role, "system", false);
        ReflectionTestUtils.setField(role, "createdAt", Instant.parse("2026-12-04T01:00:00Z"));
        return role;
    }

    private Permission permission(Long id, String code, String name, String group) {
        Permission permission = new Permission();
        ReflectionTestUtils.setField(permission, "id", id);
        ReflectionTestUtils.setField(permission, "code", code);
        ReflectionTestUtils.setField(permission, "name", name);
        ReflectionTestUtils.setField(permission, "groupCode", group);
        return permission;
    }
}
