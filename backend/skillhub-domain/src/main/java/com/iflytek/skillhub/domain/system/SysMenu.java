package com.iflytek.skillhub.domain.system;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;

import java.time.Clock;
import java.time.Instant;

/**
 * ERP menu node used to drive the administration console navigation.
 *
 * <p>Menus are stored in the backend so that an ERP delivery can rename,
 * reorder, or hide entries without touching frontend code. Built-in menus
 * (seeded from the frontend route table) are flagged through {@link #builtin}
 * and may only be edited, never deleted.
 */
@Entity
@Table(name = "sys_menu")
public class SysMenu {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "parent_id")
    private Long parentId;

    @Column(name = "menu_name", nullable = false, length = 64)
    private String menuName;

    @Column(name = "menu_type", nullable = false, length = 8)
    private String menuType = SysMenuType.MENU;

    @Column(length = 128)
    private String path;

    @Column(length = 128)
    private String component;

    @Column(length = 64)
    private String icon;

    @Column(name = "permission_code", length = 64)
    private String permissionCode;

    @Column(name = "order_num", nullable = false)
    private Integer orderNum = 0;

    @Column(nullable = false)
    private boolean visible = true;

    @Column(nullable = false, length = 16)
    private String status = SysStatus.ENABLED;

    @Column(nullable = false)
    private boolean builtin = false;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected SysMenu() {
    }

    public SysMenu(Long parentId, String menuName, String menuType, String path, String component,
                   String icon, String permissionCode, Integer orderNum, Boolean visible, String status) {
        this.parentId = parentId;
        this.menuName = menuName;
        this.menuType = menuType;
        this.path = path;
        this.component = component;
        this.icon = icon;
        this.permissionCode = permissionCode;
        this.orderNum = orderNum == null ? 0 : orderNum;
        this.visible = visible == null || visible;
        this.status = status;
    }

    @PrePersist
    void prePersist() {
        this.createdAt = Instant.now(Clock.systemUTC());
        this.updatedAt = this.createdAt;
    }

    @PreUpdate
    void preUpdate() {
        this.updatedAt = Instant.now(Clock.systemUTC());
    }

    public Long getId() {
        return id;
    }

    public Long getParentId() {
        return parentId;
    }

    public void setParentId(Long parentId) {
        this.parentId = parentId;
    }

    public String getMenuName() {
        return menuName;
    }

    public void setMenuName(String menuName) {
        this.menuName = menuName;
    }

    public String getMenuType() {
        return menuType;
    }

    public void setMenuType(String menuType) {
        this.menuType = menuType;
    }

    public String getPath() {
        return path;
    }

    public void setPath(String path) {
        this.path = path;
    }

    public String getComponent() {
        return component;
    }

    public void setComponent(String component) {
        this.component = component;
    }

    public String getIcon() {
        return icon;
    }

    public void setIcon(String icon) {
        this.icon = icon;
    }

    public String getPermissionCode() {
        return permissionCode;
    }

    public void setPermissionCode(String permissionCode) {
        this.permissionCode = permissionCode;
    }

    public Integer getOrderNum() {
        return orderNum;
    }

    public void setOrderNum(Integer orderNum) {
        this.orderNum = orderNum == null ? 0 : orderNum;
    }

    public boolean isVisible() {
        return visible;
    }

    public void setVisible(boolean visible) {
        this.visible = visible;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public boolean isBuiltin() {
        return builtin;
    }

    public void setBuiltin(boolean builtin) {
        this.builtin = builtin;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
