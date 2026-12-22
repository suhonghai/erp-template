package com.suesea.erp.service;

import com.suesea.erp.auth.entity.Permission;
import com.suesea.erp.auth.entity.Role;
import com.suesea.erp.auth.entity.RolePermission;
import com.suesea.erp.auth.repository.PermissionRepository;
import com.suesea.erp.auth.repository.RolePermissionRepository;
import com.suesea.erp.auth.repository.RoleRepository;
import com.suesea.erp.auth.repository.UserRoleBindingRepository;
import com.suesea.erp.domain.shared.exception.DomainBadRequestException;
import com.suesea.erp.domain.shared.exception.DomainNotFoundException;
import com.suesea.erp.domain.system.SysStatus;
import com.suesea.erp.dto.PageResponse;
import com.suesea.erp.dto.SysPermissionResponse;
import com.suesea.erp.dto.SysRoleRequest;
import com.suesea.erp.dto.SysRoleResponse;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Application service backing the ERP role and permission management console.
 *
 * <p>Roles and permissions are persisted in the platform RBAC tables that ship
 * with the built-in schema; this service only exposes them through the admin
 * API and enforces the ERP-specific rules (built-in roles are protected, role
 * names are unique, deleting a role clears its permission bindings).
 */
@Service
public class SysRoleService {

    /** Role codes that ship with the platform and therefore cannot be deleted. */
    private static final Set<String> PROTECTED_ROLE_CODES = Set.of(
            "SUPER_ADMIN", "USER_ADMIN", "AUDITOR", "USER");

    /**
     * ★ 超级管理员：鉴权时直接放行全部权限（RbacService 的硬编码特例），
     *   所以它没有 role_permission 记录，也不能被改 —— 否则「全权限」这条
     *   规则和「角色可配权限」这条规则会互相打架。
     */
    private static final String SUPER_ADMIN_ROLE_CODE = "SUPER_ADMIN";

    private final RoleRepository roleRepository;
    private final PermissionRepository permissionRepository;
    private final RolePermissionRepository rolePermissionRepository;
    private final UserRoleBindingRepository userRoleBindingRepository;

    public SysRoleService(RoleRepository roleRepository,
                          PermissionRepository permissionRepository,
                          RolePermissionRepository rolePermissionRepository,
                          UserRoleBindingRepository userRoleBindingRepository) {
        this.roleRepository = roleRepository;
        this.permissionRepository = permissionRepository;
        this.rolePermissionRepository = rolePermissionRepository;
        this.userRoleBindingRepository = userRoleBindingRepository;
    }

    @Transactional(readOnly = true)
    public PageResponse<SysRoleResponse> listRoles(String search, int page, int size) {
        Pageable pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.ASC, "id"));
        Page<Role> result = roleRepository.search(buildKeyword(search), pageable);
        List<SysRoleResponse> items = result.getContent().stream()
                .map(this::toResponse)
                .toList();
        return new PageResponse<>(items, result.getTotalElements(), result.getNumber(), result.getSize());
    }

    @Transactional
    public SysRoleResponse createRole(SysRoleRequest request) {
        String roleCode = normalizeRoleCode(request.roleCode());
        String roleName = request.roleName().trim();
        if (roleRepository.findByCode(roleCode).isPresent()) {
            throw new DomainBadRequestException("error.sys.role.code.duplicate", roleCode);
        }
        if (roleRepository.existsByName(roleName)) {
            throw new DomainBadRequestException("error.sys.role.name.duplicate", roleName);
        }
        Role role = new Role(
                roleCode,
                roleName,
                normalizeDescription(request.description()),
                resolveStatus(request.status(), SysStatus.ENABLED));
        return toResponse(roleRepository.save(role));
    }

    @Transactional
    public SysRoleResponse updateRole(Long id, SysRoleRequest request) {
        Role role = loadRole(id);
        guardSuperAdmin(role, "error.sys.role.superAdmin.notEditable");
        String roleCode = normalizeRoleCode(request.roleCode());
        String roleName = request.roleName().trim();

        roleRepository.findByCode(roleCode)
                .filter(existing -> !existing.getId().equals(id))
                .ifPresent(existing -> {
                    throw new DomainBadRequestException("error.sys.role.code.duplicate", roleCode);
                });
        if (roleRepository.existsByNameAndIdNot(roleName, id)) {
            throw new DomainBadRequestException("error.sys.role.name.duplicate", roleName);
        }

        role.setCode(roleCode);
        role.setName(roleName);
        role.setDescription(normalizeDescription(request.description()));
        role.setStatus(resolveStatus(request.status(), role.getStatus()));
        return toResponse(roleRepository.save(role));
    }

    /**
     * Deletes a custom role. Built-in roles and roles still referenced by users
     * are rejected; permission bindings are cleared before the role is removed.
     */
    @Transactional
    public void deleteRole(Long id) {
        Role role = loadRole(id);
        guardSuperAdmin(role, "error.sys.role.superAdmin.notDeletable");

        long userCount = userRoleBindingRepository.countByRole_Id(id);
        if (userCount > 0) {
            throw new DomainBadRequestException("error.sys.role.hasUsers", userCount);
        }
        if (role.isSystem() || PROTECTED_ROLE_CODES.contains(role.getCode())) {
            throw new DomainBadRequestException("error.sys.role.builtin.notDeletable", role.getCode());
        }

        rolePermissionRepository.deleteByRoleId(id);
        roleRepository.delete(role);
    }

    /**
     * Returns the permission codes currently bound to the given role.
     *
     * <p>★ 超级管理员是个特例：鉴权时直接放行全部权限（见 RbacService），
     * 所以它本来就没有 role_permission 记录。这里返回权限目录的全量 code，
     * 让管理台能把它显示成「全部已勾选」，与实际鉴权结果保持一致。
     */
    @Transactional(readOnly = true)
    public List<String> listRolePermissions(Long id) {
        Role role = loadRole(id);
        if (SUPER_ADMIN_ROLE_CODE.equals(role.getCode())) {
            return permissionRepository.findAll().stream()
                    .map(Permission::getCode)
                    .filter(StringUtils::hasText)
                    .distinct()
                    .sorted()
                    .toList();
        }
        List<Long> permissionIds = rolePermissionRepository.findPermissionIdsByRoleId(id);
        if (permissionIds.isEmpty()) {
            return List.of();
        }
        return permissionRepository.findAllById(permissionIds).stream()
                .map(Permission::getCode)
                .sorted()
                .toList();
    }

    /**
     * Replaces the permission bindings of a role with the given permission codes.
     */
    @Transactional
    public List<String> updateRolePermissions(Long id, List<String> permissions) {
        Role role = loadRole(id);
        guardSuperAdmin(role, "error.sys.role.superAdmin.notAssignable");
        Set<String> requested = new LinkedHashSet<>();
        for (String permission : permissions == null ? List.<String>of() : permissions) {
            if (!StringUtils.hasText(permission)) {
                continue;
            }
            requested.add(permission.trim());
        }

        Map<String, Permission> known = permissionRepository.findByCodeIn(requested).stream()
                .collect(Collectors.toMap(Permission::getCode, Function.identity(), (a, b) -> a));
        for (String code : requested) {
            if (!known.containsKey(code)) {
                throw new DomainBadRequestException("error.sys.permission.notFound", code);
            }
        }

        rolePermissionRepository.deleteByRoleId(id);
        for (String code : requested) {
            rolePermissionRepository.save(new RolePermission(id, known.get(code).getId()));
        }
        return requested.stream().sorted().toList();
    }

    /**
     * Lists the permission catalog, optionally filtered by code or name.
     */
    @Transactional(readOnly = true)
    public List<SysPermissionResponse> listPermissions(String search) {
        List<Permission> permissions = permissionRepository.search(buildKeyword(search));
        return permissions.stream()
                .map(permission -> new SysPermissionResponse(
                        permission.getCode(),
                        permission.getName(),
                        permission.getGroupCode()))
                .toList();
    }

    private Role loadRole(Long id) {
        return roleRepository.findById(id)
                .orElseThrow(() -> new DomainNotFoundException("error.sys.role.notFound", id));
    }

    /**
     * ★ 超级管理员保护：编辑 / 删除 / 分配权限一律拒绝。
     *
     * @param messageKey 提示用的 message key（本地化文案在 messages*.properties）
     */
    private void guardSuperAdmin(Role role, String messageKey) {
        if (SUPER_ADMIN_ROLE_CODE.equals(role.getCode())) {
            throw new DomainBadRequestException(messageKey, role.getCode());
        }
    }

    private SysRoleResponse toResponse(Role role) {
        return new SysRoleResponse(
                role.getId(),
                role.getCode(),
                role.getName(),
                role.getDescription(),
                role.getStatus(),
                role.getId() == null ? 0L : userRoleBindingRepository.countByRole_Id(role.getId()),
                role.getCreatedAt());
    }

    private String normalizeRoleCode(String roleCode) {
        if (!StringUtils.hasText(roleCode)) {
            throw new DomainBadRequestException("error.sys.role.code.invalid", roleCode);
        }
        return roleCode.trim().toUpperCase(Locale.ROOT);
    }

    private String normalizeDescription(String description) {
        return StringUtils.hasText(description) ? description.trim() : null;
    }

    private String resolveStatus(String requested, String fallback) {
        if (!StringUtils.hasText(requested)) {
            return fallback;
        }
        String status = requested.trim();
        return switch (status.toUpperCase(Locale.ROOT)) {
            case "ENABLED", "TRUE", "ON" -> SysStatus.ENABLED;
            case "DISABLED", "FALSE", "OFF" -> SysStatus.DISABLED;
            default -> status;
        };
    }

    private String buildKeyword(String search) {
        if (!StringUtils.hasText(search)) {
            return "%";
        }
        return "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
    }
}
