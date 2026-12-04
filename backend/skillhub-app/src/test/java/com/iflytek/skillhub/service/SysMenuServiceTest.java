package com.iflytek.skillhub.service;

import com.iflytek.skillhub.auth.entity.Role;
import com.iflytek.skillhub.auth.entity.UserRoleBinding;
import com.iflytek.skillhub.auth.repository.RoleRepository;
import com.iflytek.skillhub.auth.repository.UserRoleBindingRepository;
import com.iflytek.skillhub.domain.shared.exception.DomainBadRequestException;
import com.iflytek.skillhub.domain.shared.exception.DomainNotFoundException;
import com.iflytek.skillhub.domain.system.SysMenu;
import com.iflytek.skillhub.domain.system.SysMenuRepository;
import com.iflytek.skillhub.domain.system.SysRoleMenu;
import com.iflytek.skillhub.domain.system.SysRoleMenuRepository;
import com.iflytek.skillhub.dto.SysMenuRequest;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class SysMenuServiceTest {

    private final SysMenuRepository menuRepository = mock(SysMenuRepository.class);
    private final SysRoleMenuRepository roleMenuRepository = mock(SysRoleMenuRepository.class);
    private final RoleRepository roleRepository = mock(RoleRepository.class);
    private final UserRoleBindingRepository userRoleBindingRepository = mock(UserRoleBindingRepository.class);
    private final SysMenuService service = new SysMenuService(
            menuRepository, roleMenuRepository, roleRepository, userRoleBindingRepository);

    @Test
    void menuTree_nestsChildrenUnderTheirParent() {
        SysMenu system = menu(10L, null, "系统管理", "M", 1);
        SysMenu user = menu(11L, 10L, "用户管理", "C", 1);
        SysMenu post = menu(12L, null, "岗位管理", "C", 2);
        when(menuRepository.findAllOrdered()).thenReturn(List.of(system, user, post));

        var tree = service.menuTree();

        assertThat(tree).hasSize(2);
        assertThat(tree.get(0).menuName()).isEqualTo("系统管理");
        assertThat(tree.get(0).children()).hasSize(1);
        assertThat(tree.get(0).children().get(0).menuName()).isEqualTo("用户管理");
        assertThat(tree.get(0).children().get(0).id()).isEqualTo(11L);
        assertThat(tree.get(1).menuName()).isEqualTo("岗位管理");
        assertThat(tree.get(1).children()).isEmpty();
    }

    @Test
    void createMenu_persistsNormalizedMenu() {
        when(menuRepository.save(any(SysMenu.class))).thenAnswer(invocation -> {
            SysMenu saved = invocation.getArgument(0);
            ReflectionTestUtils.setField(saved, "id", 20L);
            return saved;
        });

        var response = service.createMenu(new SysMenuRequest(
                null, "  用户管理 ", "c", " /system/user ", "system/user/index", "user", 3, null, null, null));

        assertThat(response.id()).isEqualTo(20L);
        assertThat(response.menuName()).isEqualTo("用户管理");
        assertThat(response.menuType()).isEqualTo("C");
        assertThat(response.path()).isEqualTo("/system/user");
        assertThat(response.orderNum()).isEqualTo(3);
        assertThat(response.visible()).isTrue();
        assertThat(response.status()).isEqualTo("1");
    }

    @Test
    void createMenu_withUnknownMenuType_throwsBadRequest() {
        assertThrows(DomainBadRequestException.class, () -> service.createMenu(new SysMenuRequest(
                null, "用户管理", "X", "/system/user", null, null, null, null, null, null)));
    }

    @Test
    void createMenu_withoutPathForMenu_throwsBadRequest() {
        assertThrows(DomainBadRequestException.class, () -> service.createMenu(new SysMenuRequest(
                null, "用户管理", "C", null, null, null, null, null, null, null)));
    }

    @Test
    void createMenu_withUnknownParent_throwsNotFound() {
        when(menuRepository.findById(99L)).thenReturn(Optional.empty());

        assertThrows(DomainNotFoundException.class, () -> service.createMenu(new SysMenuRequest(
                99L, "用户管理", "C", "/system/user", null, null, null, null, null, null)));
    }

    @Test
    void deleteMenu_withChildren_throwsBadRequest() {
        SysMenu menu = menu(11L, 10L, "用户管理", "C", 1);
        when(menuRepository.findById(11L)).thenReturn(Optional.of(menu));
        when(menuRepository.countByParentId(11L)).thenReturn(1L);

        assertThrows(DomainBadRequestException.class, () -> service.deleteMenu(11L));

        verify(menuRepository, never()).delete(any(SysMenu.class));
    }

    @Test
    void deleteMenu_withBuiltinMenu_throwsBadRequest() {
        SysMenu menu = menu(10L, null, "系统管理", "M", 1);
        menu.setBuiltin(true);
        when(menuRepository.findById(10L)).thenReturn(Optional.of(menu));
        when(menuRepository.countByParentId(10L)).thenReturn(0L);

        assertThrows(DomainBadRequestException.class, () -> service.deleteMenu(10L));

        verify(menuRepository, never()).delete(any(SysMenu.class));
    }

    @Test
    void deleteMenu_removesGrantsAndMenu() {
        SysMenu menu = menu(21L, null, "自定义菜单", "C", 9);
        when(menuRepository.findById(21L)).thenReturn(Optional.of(menu));
        when(menuRepository.countByParentId(21L)).thenReturn(0L);

        service.deleteMenu(21L);

        verify(roleMenuRepository).deleteByMenuId(21L);
        verify(menuRepository).delete(menu);
    }

    @Test
    void updateRoleMenus_replacesPreviousGrants() {
        when(roleRepository.findById(5L)).thenReturn(Optional.of(role(5L, "USER_ADMIN")));
        when(menuRepository.findByIdIn(anyCollection())).thenReturn(List.of(
                menu(10L, null, "系统管理", "M", 1),
                menu(11L, 10L, "用户管理", "C", 1)));

        List<Long> result = service.updateRoleMenus(5L, List.of(10L, 11L, 10L));

        assertThat(result).containsExactly(10L, 11L);
        verify(roleMenuRepository).deleteByRoleId(5L);
        ArgumentCaptor<SysRoleMenu> captor = ArgumentCaptor.forClass(SysRoleMenu.class);
        verify(roleMenuRepository, times(2)).save(captor.capture());
        assertThat(captor.getAllValues())
                .extracting(SysRoleMenu::getRoleId, SysRoleMenu::getMenuId)
                .containsExactlyInAnyOrder(tuple(5L, 10L), tuple(5L, 11L));
    }

    @Test
    void updateRoleMenus_withUnknownMenu_throwsBadRequest() {
        when(roleRepository.findById(5L)).thenReturn(Optional.of(role(5L, "USER_ADMIN")));
        when(menuRepository.findByIdIn(anyCollection())).thenReturn(List.of());

        assertThrows(DomainBadRequestException.class, () -> service.updateRoleMenus(5L, List.of(404L)));

        verify(roleMenuRepository, never()).deleteByRoleId(anyLong());
    }

    @Test
    void listRoleMenuIds_returnsGrantsOfTheRole() {
        when(roleRepository.findById(5L)).thenReturn(Optional.of(role(5L, "USER_ADMIN")));
        when(roleMenuRepository.findMenuIdsByRoleId(5L)).thenReturn(List.of(10L, 11L));

        assertThat(service.listRoleMenuIds(5L)).containsExactly(10L, 11L);
    }

    @Test
    void userMenuTree_forSuperAdmin_returnsEveryEnabledRoutableMenu() {
        SysMenu system = menu(10L, null, "系统管理", "M", 1);
        SysMenu user = menu(11L, 10L, "用户管理", "C", 1);
        SysMenu disabled = menu(12L, null, "停用菜单", "C", 2);
        disabled.setStatus("0");
        SysMenu button = menu(13L, 11L, "新增按钮", "F", 1);
        when(menuRepository.findAllOrdered()).thenReturn(List.of(system, user, disabled, button));
        when(userRoleBindingRepository.findByUserId("u-1")).thenReturn(List.of(
                binding("u-1", role(1L, "SUPER_ADMIN"))));

        var tree = service.userMenuTree("u-1");

        assertThat(tree).hasSize(1);
        assertThat(tree.get(0).menuName()).isEqualTo("系统管理");
        assertThat(tree.get(0).children()).hasSize(1);
        assertThat(tree.get(0).children().get(0).menuName()).isEqualTo("用户管理");
    }

    @Test
    void userMenuTree_forRegularRole_returnsGrantedMenusWithTheirAncestors() {
        SysMenu system = menu(10L, null, "系统管理", "M", 1);
        SysMenu user = menu(11L, 10L, "用户管理", "C", 1);
        SysMenu role = menu(12L, 10L, "角色权限", "C", 2);
        when(menuRepository.findAllOrdered()).thenReturn(List.of(system, user, role));
        when(userRoleBindingRepository.findByUserId("u-2")).thenReturn(List.of(
                binding("u-2", role(2L, "AUDITOR"))));
        when(roleMenuRepository.findMenuIdsByRoleIdIn(anyCollection())).thenReturn(List.of(11L));

        var tree = service.userMenuTree("u-2");

        assertThat(tree).hasSize(1);
        assertThat(tree.get(0).menuName()).isEqualTo("系统管理");
        assertThat(tree.get(0).children()).hasSize(1);
        assertThat(tree.get(0).children().get(0).menuName()).isEqualTo("用户管理");
    }

    @Test
    void userMenuTree_withoutGrants_returnsEmptyTree() {
        when(menuRepository.findAllOrdered()).thenReturn(List.of(menu(10L, null, "系统管理", "M", 1)));
        when(userRoleBindingRepository.findByUserId("u-3")).thenReturn(List.of(
                binding("u-3", role(3L, "AUDITOR"))));
        when(roleMenuRepository.findMenuIdsByRoleIdIn(anyCollection())).thenReturn(List.of());

        assertThat(service.userMenuTree("u-3")).isEmpty();
    }

    @Test
    void userMenuTree_withoutRoleBindings_returnsEmptyTree() {
        when(menuRepository.findAllOrdered()).thenReturn(List.of(menu(10L, null, "系统管理", "M", 1)));
        when(userRoleBindingRepository.findByUserId("u-4")).thenReturn(List.of());

        assertThat(service.userMenuTree("u-4")).isEmpty();
    }

    private SysMenu menu(Long id, Long parentId, String name, String type, int orderNum) {
        SysMenu menu = new SysMenu(parentId, name, type, "/p/" + id, "system/user/index", "user",
                null, orderNum, true, "1");
        ReflectionTestUtils.setField(menu, "id", id);
        return menu;
    }

    private Role role(Long id, String code) {
        Role role = new Role(code, code, null, "1");
        ReflectionTestUtils.setField(role, "id", id);
        return role;
    }

    private UserRoleBinding binding(String userId, Role role) {
        return new UserRoleBinding(userId, role);
    }
}
