package com.iflytek.skillhub.domain.system;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;

import java.io.Serializable;
import java.util.Objects;

/**
 * Binding between a platform role and an ERP menu.
 *
 * <p>The association is stored in {@code sys_role_menu}; role identifiers point
 * at the platform RBAC {@code role} table while menu identifiers point at
 * {@code sys_menu}.
 */
@Entity
@Table(name = "sys_role_menu")
@IdClass(SysRoleMenu.SysRoleMenuId.class)
public class SysRoleMenu {

    @Id
    @Column(name = "role_id")
    private Long roleId;

    @Id
    @Column(name = "menu_id")
    private Long menuId;

    protected SysRoleMenu() {
    }

    public SysRoleMenu(Long roleId, Long menuId) {
        this.roleId = roleId;
        this.menuId = menuId;
    }

    public Long getRoleId() {
        return roleId;
    }

    public Long getMenuId() {
        return menuId;
    }

    public static class SysRoleMenuId implements Serializable {
        private Long roleId;
        private Long menuId;

        public SysRoleMenuId() {
        }

        @Override
        public boolean equals(Object o) {
            if (this == o) {
                return true;
            }
            if (!(o instanceof SysRoleMenuId that)) {
                return false;
            }
            return Objects.equals(this.roleId, that.roleId) && Objects.equals(this.menuId, that.menuId);
        }

        @Override
        public int hashCode() {
            return Objects.hash(roleId, menuId);
        }
    }
}
