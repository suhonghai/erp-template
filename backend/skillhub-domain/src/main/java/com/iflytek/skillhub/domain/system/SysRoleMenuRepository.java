package com.iflytek.skillhub.domain.system;

import java.util.Collection;
import java.util.List;

/**
 * Domain repository port for role-to-menu bindings.
 */
public interface SysRoleMenuRepository {

    /**
     * Returns the menu identifiers granted to a single role.
     */
    List<Long> findMenuIdsByRoleId(Long roleId);

    /**
     * Returns the menu identifiers granted to any of the given roles.
     */
    List<Long> findMenuIdsByRoleIdIn(Collection<Long> roleIds);

    /**
     * Removes every binding of a role; used by the full-replacement flow.
     *
     * <p>★ 返回类型只能是 {@code int} / {@code Integer} / {@code void} ——
     * 底层实现是 {@code @Modifying} 批量删除语句，Spring Data 只接受这三种返回类型。
     */
    int deleteByRoleId(Long roleId);

    /**
     * Removes every binding that points at a menu.
     */
    int deleteByMenuId(Long menuId);

    /**
     * Persists a role-to-menu binding.
     *
     * <p>★ 返回类型必须是 {@code SysRoleMenu} 而不是 {@code void} ——
     * 底层实现是 {@code JpaRepository}，它的 {@code save} 签名是
     * {@code <S extends T> S save(S entity)}，擦除后返回 {@code T}。
     * 端口若声明成 {@code void save(...)}，两个父接口的同名方法就签名冲突，
     * 编译期直接报「类型不兼容」。
     */
    SysRoleMenu save(SysRoleMenu roleMenu);
}
