package com.iflytek.skillhub.infra.jpa;

import com.iflytek.skillhub.domain.system.SysMenu;
import com.iflytek.skillhub.domain.system.SysMenuRepository;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;

/**
 * JPA-backed menu repository used by the ERP menu management console.
 */
@Repository
public interface SysMenuJpaRepository extends JpaRepository<SysMenu, Long>, SysMenuRepository {

    @Override
    @Query("select m from SysMenu m order by m.orderNum asc, m.id asc")
    List<SysMenu> findAllOrdered();

    @Override
    List<SysMenu> findByIdIn(Collection<Long> ids);

    @Override
    long countByParentId(Long parentId);
}
