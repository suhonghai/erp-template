package com.suesea.erp.service;

import com.suesea.erp.auth.entity.Role;
import com.suesea.erp.auth.entity.UserRoleBinding;
import com.suesea.erp.auth.repository.RoleRepository;
import com.suesea.erp.auth.repository.UserRoleBindingRepository;
import com.suesea.erp.domain.shared.exception.DomainBadRequestException;
import com.suesea.erp.domain.shared.exception.DomainNotFoundException;
import com.suesea.erp.domain.system.SysMenu;
import com.suesea.erp.domain.system.SysMenuRepository;
import com.suesea.erp.domain.system.SysMenuType;
import com.suesea.erp.domain.system.SysRoleMenu;
import com.suesea.erp.domain.system.SysRoleMenuRepository;
import com.suesea.erp.domain.system.SysStatus;
import com.suesea.erp.dto.SysMenuRequest;
import com.suesea.erp.dto.SysMenuResponse;
import com.suesea.erp.dto.SysMenuTreeResponse;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Application service backing the ERP menu management console.
 *
 * <p>Menus live in {@code sys_menu} so that an ERP delivery can reshape the
 * administration console without touching frontend code. Role grants are kept
 * in {@code sys_role_menu} and are replaced as a whole whenever an
 * administrator saves the menu tree of a role.
 */
@Service
public class SysMenuService {

    /** Role code that bypasses the menu grant table entirely. */
    private static final String SUPER_ADMIN_ROLE = "SUPER_ADMIN";

    /** Default component of a top-level directory. */
    private static final String LAYOUT_COMPONENT = "Layout";

    private final SysMenuRepository menuRepository;
    private final SysRoleMenuRepository roleMenuRepository;
    private final RoleRepository roleRepository;
    private final UserRoleBindingRepository userRoleBindingRepository;

    public SysMenuService(SysMenuRepository menuRepository,
                           SysRoleMenuRepository roleMenuRepository,
                           RoleRepository roleRepository,
                           UserRoleBindingRepository userRoleBindingRepository) {
        this.menuRepository = menuRepository;
        this.roleMenuRepository = roleMenuRepository;
        this.roleRepository = roleRepository;
        this.userRoleBindingRepository = userRoleBindingRepository;
    }

    /**
     * Returns the complete menu tree for the administration console.
     */
    @Transactional(readOnly = true)
    public List<SysMenuTreeResponse> menuTree() {
        return buildTree(menuRepository.findAllOrdered(), null);
    }

    /**
     * Creates a menu node.
     */
    @Transactional
    public SysMenuResponse createMenu(SysMenuRequest request) {
        String menuName = request.menuName().trim();
        String menuType = normalizeMenuType(request.menuType());
        Long parentId = resolveParentId(request.parentId());
        String path = normalizePath(request.path(), menuType, menuName);
        String component = normalizeComponent(request.component(), menuType);

        SysMenu menu = new SysMenu(
                parentId,
                menuName,
                menuType,
                path,
                component,
                normalizeText(request.icon()),
                normalizeText(request.permissionCode()),
                request.orderNum(),
                request.visible(),
                resolveStatus(request.status(), SysStatus.ENABLED));
        return toResponse(menuRepository.save(menu));
    }

    /**
     * Updates an existing menu node. Built-in menus may be edited but never
     * removed, so the {@code builtin} flag is never touched here.
     */
    @Transactional
    public SysMenuResponse updateMenu(Long id, SysMenuRequest request) {
        SysMenu menu = loadMenu(id);
        String menuName = request.menuName().trim();
        String menuType = normalizeMenuType(request.menuType());
        Long parentId = resolveParentId(request.parentId());
        assertNotDescendant(menu, parentId);

        menu.setMenuName(menuName);
        menu.setMenuType(menuType);
        menu.setParentId(parentId);
        menu.setPath(normalizePath(request.path(), menuType, menuName));
        menu.setComponent(normalizeComponent(request.component(), menuType));
        menu.setIcon(normalizeText(request.icon()));
        menu.setPermissionCode(normalizeText(request.permissionCode()));
        if (request.orderNum() != null) {
            menu.setOrderNum(request.orderNum());
        }
        if (request.visible() != null) {
            menu.setVisible(request.visible());
        }
        menu.setStatus(resolveStatus(request.status(), menu.getStatus()));
        return toResponse(menuRepository.save(menu));
    }

    /**
     * Deletes a menu node. Menus that still own children and built-in menus
     * shipped with the product are rejected.
     */
    @Transactional
    public void deleteMenu(Long id) {
        SysMenu menu = loadMenu(id);
        if (menuRepository.countByParentId(id) > 0) {
            throw new DomainBadRequestException("error.sys.menu.hasChildren", id);
        }
        if (menu.isBuiltin()) {
            throw new DomainBadRequestException("error.sys.menu.builtin.notDeletable", menu.getMenuName());
        }
        roleMenuRepository.deleteByMenuId(id);
        menuRepository.delete(menu);
    }

    /**
     * Returns the menu identifiers granted to a role.
     *
     * <p>★ 超级管理员是个特例：鉴权时直接放行全部菜单（见 userMenuTree），
     * 所以它本来就没有 sys_role_menu 记录。这里返回菜单目录的全量 id，
     * 让管理台能把它显示成「全部已勾选」，与实际可见结果保持一致。
     */
    @Transactional(readOnly = true)
    public List<Long> listRoleMenuIds(Long roleId) {
        Role role = loadRole(roleId);
        if (SUPER_ADMIN_ROLE.equals(role.getCode())) {
            return menuRepository.findAllOrdered().stream()
                    .map(SysMenu::getId)
                    .toList();
        }
        return roleMenuRepository.findMenuIdsByRoleId(roleId);
    }

    /**
     * Replaces the menu grants of a role with the given identifiers.
     */
    @Transactional
    public List<Long> updateRoleMenus(Long roleId, List<Long> menuIds) {
        Role role = loadRole(roleId);
        guardSuperAdmin(role);
        Set<Long> requested = new LinkedHashSet<>();
        for (Long menuId : menuIds == null ? List.<Long>of() : menuIds) {
            if (menuId != null) {
                requested.add(menuId);
            }
        }
        if (!requested.isEmpty()) {
            Set<Long> known = menuRepository.findByIdIn(requested).stream()
                    .map(SysMenu::getId)
                    .collect(Collectors.toSet());
            for (Long menuId : requested) {
                if (!known.contains(menuId)) {
                    throw new DomainBadRequestException("error.sys.menu.notFound", menuId);
                }
            }
        }

        roleMenuRepository.deleteByRoleId(roleId);
        for (Long menuId : requested) {
            roleMenuRepository.save(new SysRoleMenu(roleId, menuId));
        }
        return List.copyOf(requested);
    }

    /**
     * Returns the menu tree the given user is allowed to see.
     *
     * <p>The super administrator sees every enabled menu, other users see the
     * menus granted to their roles. Directories that own a granted menu are
     * pulled in automatically so that the resulting tree stays navigable.
     * Buttons never appear because they do not own a page.
     */
    @Transactional(readOnly = true)
    public List<SysMenuTreeResponse> userMenuTree(String userId) {
        List<SysMenu> all = menuRepository.findAllOrdered();
        List<SysMenu> routable = all.stream()
                .filter(menu -> SysStatus.ENABLED.equals(menu.getStatus()))
                .filter(menu -> SysMenuType.isRoutable(menu.getMenuType()))
                .toList();

        List<UserRoleBinding> bindings = userId == null
                ? List.of()
                : userRoleBindingRepository.findByUserId(userId);
        boolean superAdmin = bindings.stream()
                .anyMatch(binding -> SUPER_ADMIN_ROLE.equals(binding.getRole().getCode()));
        if (superAdmin) {
            return buildTree(routable, null);
        }

        Set<Long> roleIds = bindings.stream()
                .map(binding -> binding.getRole().getId())
                .collect(Collectors.toCollection(LinkedHashSet::new));
        Set<Long> granted = roleIds.isEmpty()
                ? Set.of()
                : new LinkedHashSet<>(roleMenuRepository.findMenuIdsByRoleIdIn(roleIds));
        Set<Long> allowed = collectWithAncestors(all, granted);
        return buildTree(routable, allowed);
    }

    /**
     * Expands the granted menu identifiers with the ancestors they need in
     * order to stay reachable from the root of the tree.
     */
    private Set<Long> collectWithAncestors(List<SysMenu> all, Set<Long> granted) {
        Map<Long, Long> parentById = new LinkedHashMap<>();
        for (SysMenu menu : all) {
            parentById.put(menu.getId(), menu.getParentId());
        }
        Set<Long> allowed = new LinkedHashSet<>();
        for (Long menuId : granted) {
            Long current = menuId;
            while (current != null && allowed.add(current)) {
                current = parentById.get(current);
            }
        }
        return allowed;
    }

    /**
     * Builds the menu tree. A {@code null} allow-list keeps every menu.
     */
    private List<SysMenuTreeResponse> buildTree(List<SysMenu> menus, Set<Long> allowed) {
        List<SysMenu> selected = allowed == null
                ? menus
                : menus.stream().filter(menu -> allowed.contains(menu.getId())).toList();
        Set<Long> selectedIds = selected.stream()
                .map(SysMenu::getId)
                .collect(Collectors.toSet());

        Map<Long, List<SysMenu>> childrenByParent = new LinkedHashMap<>();
        for (SysMenu menu : selected) {
            Long parentId = menu.getParentId();
            Long effectiveParent = parentId != null && selectedIds.contains(parentId) ? parentId : null;
            childrenByParent.computeIfAbsent(effectiveParent, key -> new ArrayList<>()).add(menu);
        }
        return buildChildren(null, childrenByParent);
    }

    private List<SysMenuTreeResponse> buildChildren(Long parentId, Map<Long, List<SysMenu>> childrenByParent) {
        List<SysMenu> children = childrenByParent.getOrDefault(parentId, List.of());
        return children.stream()
                .map(menu -> new SysMenuTreeResponse(
                        menu.getId(),
                        menu.getParentId(),
                        menu.getMenuName(),
                        menu.getMenuType(),
                        menu.getPath(),
                        menu.getComponent(),
                        menu.getIcon(),
                        menu.getPermissionCode(),
                        menu.getOrderNum(),
                        menu.isVisible(),
                        menu.getStatus(),
                        buildChildren(menu.getId(), childrenByParent)))
                .toList();
    }

    private SysMenu loadMenu(Long id) {
        return menuRepository.findById(id)
                .orElseThrow(() -> new DomainNotFoundException("error.sys.menu.notFound", id));
    }

    private Role loadRole(Long roleId) {
        return roleRepository.findById(roleId)
                .orElseThrow(() -> new DomainNotFoundException("error.sys.role.notFound", roleId));
    }

    /**
     * ★ 超级管理员保护：它的菜单由鉴权侧全量放行，不允许改分配记录。
     */
    private void guardSuperAdmin(Role role) {
        if (SUPER_ADMIN_ROLE.equals(role.getCode())) {
            throw new DomainBadRequestException(
                    "error.sys.role.superAdmin.menuNotAssignable", role.getCode());
        }
    }

    private Long resolveParentId(Long parentId) {
        if (parentId == null) {
            return null;
        }
        loadMenu(parentId);
        return parentId;
    }

    /**
     * Rejects a move that would put a menu underneath one of its own
     * descendants, because that would detach the subtree from the root.
     */
    private void assertNotDescendant(SysMenu menu, Long parentId) {
        if (parentId == null) {
            return;
        }
        if (parentId.equals(menu.getId())) {
            throw new DomainBadRequestException("error.sys.menu.parent.invalid", menu.getMenuName());
        }
        Long current = parentId;
        Set<Long> visited = new LinkedHashSet<>();
        while (current != null && visited.add(current)) {
            SysMenu candidate = menuRepository.findById(current).orElse(null);
            if (candidate == null) {
                return;
            }
            if (current.equals(menu.getId())) {
                throw new DomainBadRequestException("error.sys.menu.parent.circular", menu.getMenuName());
            }
            current = candidate.getParentId();
        }
    }

    private String normalizeMenuType(String menuType) {
        String normalized = SysMenuType.normalize(menuType);
        if (!SysMenuType.isSupported(normalized)) {
            throw new DomainBadRequestException("error.sys.menu.type.invalid", menuType);
        }
        return normalized;
    }

    private String normalizePath(String path, String menuType, String menuName) {
        String normalized = normalizeText(path);
        if (SysMenuType.isRoutable(menuType) && normalized == null) {
            throw new DomainBadRequestException("error.sys.menu.path.required", menuName);
        }
        return normalized;
    }

    private String normalizeComponent(String component, String menuType) {
        String normalized = normalizeText(component);
        if (normalized != null) {
            return normalized;
        }
        return SysMenuType.DIRECTORY.equals(menuType) ? LAYOUT_COMPONENT : null;
    }

    private String normalizeText(String value) {
        return StringUtils.hasText(value) ? value.trim() : null;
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

    private SysMenuResponse toResponse(SysMenu menu) {
        return new SysMenuResponse(
                menu.getId(),
                menu.getParentId(),
                menu.getMenuName(),
                menu.getMenuType(),
                menu.getPath(),
                menu.getComponent(),
                menu.getIcon(),
                menu.getPermissionCode(),
                menu.getOrderNum(),
                menu.isVisible(),
                menu.getStatus());
    }
}
