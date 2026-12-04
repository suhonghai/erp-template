package com.iflytek.skillhub.domain.system;

import org.springframework.data.domain.Sort;

import java.util.List;
import java.util.Optional;

/**
 * Domain repository port for ERP organization departments.
 */
public interface SysDeptRepository {

    Optional<SysDept> findById(Long id);

    Optional<SysDept> findByDeptCode(String deptCode);

    List<SysDept> findAll(Sort sort);

    List<SysDept> findByParentId(String parentId);

    SysDept save(SysDept dept);

    void delete(SysDept dept);
}
