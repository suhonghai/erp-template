package com.iflytek.skillhub.infra.jpa;

import com.iflytek.skillhub.domain.system.SysDept;
import com.iflytek.skillhub.domain.system.SysDeptRepository;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

/**
 * JPA-backed organization department repository.
 */
@Repository
public interface SysDeptJpaRepository extends JpaRepository<SysDept, Long>, SysDeptRepository {
}
