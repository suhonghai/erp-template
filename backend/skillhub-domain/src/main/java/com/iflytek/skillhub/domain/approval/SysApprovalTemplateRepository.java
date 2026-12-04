package com.iflytek.skillhub.domain.approval;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.Optional;

/**
 * Domain repository port for approval flow templates.
 */
public interface SysApprovalTemplateRepository {

    Optional<SysApprovalTemplate> findById(Long id);

    Optional<SysApprovalTemplate> findByCode(String code);

    boolean existsByCode(String code);

    /**
     * Lists templates filtered by document type and status.
     */
    Page<SysApprovalTemplate> search(String docType, String status, Pageable pageable);

    /**
     * Persists a template.
     *
     * <p>★ 返回类型必须是 {@code SysApprovalTemplate} 而不是 {@code void} ——
     * 底层实现是 {@code JpaRepository}，它的 {@code save} 签名是
     * {@code <S extends T> S save(S entity)}，擦除后返回 {@code T}。
     * 端口若声明成 {@code void save(...)}，两个父接口的同名方法就签名冲突，
     * 编译期直接报「类型不兼容」。
     */
    SysApprovalTemplate save(SysApprovalTemplate template);

    void delete(SysApprovalTemplate template);
}
