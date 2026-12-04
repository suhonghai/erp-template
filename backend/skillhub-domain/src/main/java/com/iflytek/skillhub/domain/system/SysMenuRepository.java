package com.iflytek.skillhub.domain.system;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

/**
 * Domain repository port for ERP menus.
 */
public interface SysMenuRepository {

    Optional<SysMenu> findById(Long id);

    /**
     * Returns every menu ordered for tree rendering (sort order, then id).
     */
    List<SysMenu> findAllOrdered();

    /**
     * Returns the menus with the given identifiers, ignoring unknown ids.
     */
    List<SysMenu> findByIdIn(Collection<Long> ids);

    /**
     * Counts the direct children of a menu.
     */
    long countByParentId(Long parentId);

    SysMenu save(SysMenu menu);

    void delete(SysMenu menu);
}
