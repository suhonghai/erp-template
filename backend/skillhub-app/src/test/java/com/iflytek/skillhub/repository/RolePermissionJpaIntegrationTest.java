package com.iflytek.skillhub.repository;

import com.iflytek.skillhub.auth.entity.Permission;
import com.iflytek.skillhub.auth.entity.Role;
import com.iflytek.skillhub.auth.entity.RolePermission;
import com.iflytek.skillhub.auth.entity.UserRoleBinding;
import com.iflytek.skillhub.auth.repository.PermissionRepository;
import com.iflytek.skillhub.auth.repository.RolePermissionRepository;
import com.iflytek.skillhub.auth.repository.RoleRepository;
import com.iflytek.skillhub.auth.repository.UserRoleBindingRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.autoconfigure.orm.jpa.TestEntityManager;
import org.springframework.data.domain.PageRequest;
import org.springframework.test.context.ActiveProfiles;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Verifies the RBAC repositories against a real JPA provider so the derived
 * and JPQL queries used by the role management console are exercised end to end.
 */
@DataJpaTest
@ActiveProfiles("test")
class RolePermissionJpaIntegrationTest {

    @Autowired
    private TestEntityManager entityManager;

    @Autowired
    private RoleRepository roleRepository;

    @Autowired
    private PermissionRepository permissionRepository;

    @Autowired
    private RolePermissionRepository rolePermissionRepository;

    @Autowired
    private UserRoleBindingRepository userRoleBindingRepository;

    @Test
    void roleSearch_matchesCodeAndName() {
        entityManager.persist(role("USER_ADMIN", "用户管理员"));
        entityManager.persist(role("AUDITOR", "审计员"));

        var byCode = roleRepository.search("%user_admin%", PageRequest.of(0, 10));
        assertThat(byCode.getContent()).extracting(Role::getCode).containsExactly("USER_ADMIN");

        var byName = roleRepository.search("%审计%", PageRequest.of(0, 10));
        assertThat(byName.getContent()).extracting(Role::getCode).containsExactly("AUDITOR");
    }

    @Test
    void permissionSearch_matchesCodeAndName() {
        entityManager.persist(permission("system:user:list", "用户查询", "system"));
        entityManager.persist(permission("system:role:list", "角色查询", "system"));

        var result = permissionRepository.search("%system:user%");
        assertThat(result).extracting(Permission::getCode).containsExactly("system:user:list");
    }

    @Test
    void rolePermissionBinding_roundTripsAndCounts() {
        Role role = entityManager.persist(role("OPERATOR", "操作员"));
        Permission permission = entityManager.persist(permission("system:user:list", "用户查询", "system"));

        rolePermissionRepository.save(new RolePermission(role.getId(), permission.getId()));
        entityManager.flush();
        entityManager.clear();

        assertThat(rolePermissionRepository.findPermissionIdsByRoleId(role.getId()))
                .containsExactly(permission.getId());
        assertThat(rolePermissionRepository.findByRoleId(role.getId())).hasSize(1);
        assertThat(rolePermissionRepository.deleteByRoleId(role.getId())).isEqualTo(1);
    }

    @Test
    void userRoleBinding_countByRoleId() {
        Role role = entityManager.persist(role("OPERATOR", "操作员"));
        userRoleBindingRepository.save(new UserRoleBinding("usr-1", role));
        userRoleBindingRepository.save(new UserRoleBinding("usr-2", role));
        entityManager.flush();

        assertThat(userRoleBindingRepository.countByRole_Id(role.getId())).isEqualTo(2);
    }

    @Test
    void roleNameUniquenessQueries() {
        entityManager.persist(role("OPERATOR", "操作员"));

        assertThat(roleRepository.existsByName("操作员")).isTrue();
        assertThat(roleRepository.existsByName("不存在")).isFalse();
    }

    private Role role(String code, String name) {
        Role role = new Role(code, name, null, "1");
        return role;
    }

    private Permission permission(String code, String name, String group) {
        Permission permission = new Permission();
        org.springframework.test.util.ReflectionTestUtils.setField(permission, "code", code);
        org.springframework.test.util.ReflectionTestUtils.setField(permission, "name", name);
        org.springframework.test.util.ReflectionTestUtils.setField(permission, "groupCode", group);
        return permission;
    }
}
