package com.iflytek.skillhub.infra.jpa;

import com.iflytek.skillhub.domain.system.SysRoleMenu;
import com.iflytek.skillhub.domain.system.SysRoleMenuRepository;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;

/**
 * JPA repository for role-to-menu bindings.
 *
 * <p>The delete operations are executed as bulk statements on purpose: a
 * derived delete would first load the bindings into the persistence context,
 * which then conflicts with the rows that are inserted right afterwards when
 * the same role is granted the same menu again.
 */
@Repository
public interface SysRoleMenuJpaRepository extends JpaRepository<SysRoleMenu, SysRoleMenu.SysRoleMenuId>,
        SysRoleMenuRepository {

    @Override
    @Query("select rm.menuId from SysRoleMenu rm where rm.roleId = :roleId")
    List<Long> findMenuIdsByRoleId(@Param("roleId") Long roleId);

    @Override
    @Query("select rm.menuId from SysRoleMenu rm where rm.roleId in :roleIds")
    List<Long> findMenuIdsByRoleIdIn(@Param("roleIds") Collection<Long> roleIds);

    @Override
    @Modifying
    @Query("delete from SysRoleMenu rm where rm.roleId = :roleId")
    int deleteByRoleId(@Param("roleId") Long roleId);

    @Override
    @Modifying
    @Query("delete from SysRoleMenu rm where rm.menuId = :menuId")
    int deleteByMenuId(@Param("menuId") Long menuId);
}
