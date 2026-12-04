package com.iflytek.skillhub.auth.repository;

import com.iflytek.skillhub.auth.entity.Role;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Optional;

/**
 * JPA repository for platform roles addressed by their stable code.
 */
@Repository
public interface RoleRepository extends JpaRepository<Role, Long> {
    Optional<Role> findByCode(String code);

    boolean existsByName(String name);

    boolean existsByNameAndIdNot(String name, Long id);

    /**
     * Searches roles by code or name. The keyword is expected to be pre-wrapped
     * with the LIKE wildcards by the caller.
     */
    @Query("select r from Role r where lower(r.code) like :keyword or lower(r.name) like :keyword")
    Page<Role> search(@Param("keyword") String keyword, Pageable pageable);
}
