package com.iflytek.skillhub.auth.repository;

import com.iflytek.skillhub.auth.entity.Permission;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

/**
 * JPA repository for the platform permission catalog.
 */
@Repository
public interface PermissionRepository extends JpaRepository<Permission, Long> {

    Optional<Permission> findByCode(String code);

    List<Permission> findByCodeIn(Collection<String> codes);

    /**
     * Searches the permission catalog by code or name. The keyword is expected
     * to be pre-wrapped with the LIKE wildcards by the caller.
     */
    @Query("select p from Permission p where lower(p.code) like :keyword or lower(p.name) like :keyword "
            + "order by p.groupCode asc, p.code asc")
    List<Permission> search(@Param("keyword") String keyword);
}
