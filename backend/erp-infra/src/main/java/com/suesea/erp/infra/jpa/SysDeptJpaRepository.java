package com.suesea.erp.infra.jpa;

import com.suesea.erp.domain.system.SysDept;
import com.suesea.erp.domain.system.SysDeptRepository;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

/**
 * JPA-backed organization department repository.
 */
@Repository
public interface SysDeptJpaRepository extends JpaRepository<SysDept, Long>, SysDeptRepository {
}
