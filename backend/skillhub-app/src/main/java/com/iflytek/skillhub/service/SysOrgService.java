package com.iflytek.skillhub.service;

import com.iflytek.skillhub.domain.shared.exception.DomainBadRequestException;
import com.iflytek.skillhub.domain.shared.exception.DomainNotFoundException;
import com.iflytek.skillhub.domain.system.SysDept;
import com.iflytek.skillhub.domain.system.SysDeptRepository;
import com.iflytek.skillhub.domain.system.SysPost;
import com.iflytek.skillhub.domain.system.SysPostRepository;
import com.iflytek.skillhub.domain.system.SysStatus;
import com.iflytek.skillhub.dto.PageResponse;
import com.iflytek.skillhub.dto.SysDeptRequest;
import com.iflytek.skillhub.dto.SysDeptResponse;
import com.iflytek.skillhub.dto.SysDeptTreeResponse;
import com.iflytek.skillhub.dto.SysPostRequest;
import com.iflytek.skillhub.dto.SysPostResponse;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Application service backing the ERP organization department and job position console.
 */
@Service
public class SysOrgService {

    private final SysDeptRepository deptRepository;
    private final SysPostRepository postRepository;

    public SysOrgService(SysDeptRepository deptRepository, SysPostRepository postRepository) {
        this.deptRepository = deptRepository;
        this.postRepository = postRepository;
    }

    @Transactional(readOnly = true)
    public List<SysDeptTreeResponse> deptTree() {
        List<SysDept> depts = deptRepository.findAll(
                Sort.by(Sort.Direction.ASC, "orderNum").and(Sort.by(Sort.Direction.ASC, "id")));
        Set<String> knownIds = new HashSet<>();
        for (SysDept dept : depts) {
            knownIds.add(String.valueOf(dept.getId()));
        }
        List<SysDeptTreeResponse> roots = new ArrayList<>();
        for (SysDept dept : depts) {
            String parentId = normalize(dept.getParentId());
            if (parentId == null || !knownIds.contains(parentId)) {
                roots.add(toTreeNode(dept, depts, knownIds, new HashSet<>()));
            }
        }
        return roots;
    }

    @Transactional
    public SysDeptResponse createDept(SysDeptRequest request) {
        String deptCode = request.deptCode().trim();
        if (deptRepository.findByDeptCode(deptCode).isPresent()) {
            throw new DomainBadRequestException("error.sys.dept.duplicate", deptCode);
        }
        SysDept dept = new SysDept(
                normalize(request.parentId()),
                deptCode,
                request.deptName().trim(),
                request.orderNum(),
                resolveStatus(request.status(), SysStatus.ENABLED)
        );
        return toResponse(deptRepository.save(dept));
    }

    @Transactional
    public SysDeptResponse updateDept(Long id, SysDeptRequest request) {
        SysDept dept = loadDept(id);
        String deptCode = request.deptCode().trim();
        deptRepository.findByDeptCode(deptCode)
                .filter(existing -> !existing.getId().equals(id))
                .ifPresent(existing -> {
                    throw new DomainBadRequestException("error.sys.dept.duplicate", deptCode);
                });
        String parentId = normalize(request.parentId());
        if (parentId != null && parentId.equals(String.valueOf(id))) {
            throw new DomainBadRequestException("error.sys.dept.parent.invalid", parentId);
        }
        dept.setParentId(parentId);
        dept.setDeptCode(deptCode);
        dept.setDeptName(request.deptName().trim());
        dept.setOrderNum(request.orderNum());
        dept.setStatus(resolveStatus(request.status(), dept.getStatus()));
        return toResponse(deptRepository.save(dept));
    }

    @Transactional
    public void deleteDept(Long id) {
        SysDept dept = loadDept(id);
        List<SysDept> children = deptRepository.findByParentId(String.valueOf(id));
        if (!children.isEmpty()) {
            throw new DomainBadRequestException("error.sys.dept.hasChildren", dept.getDeptCode());
        }
        deptRepository.delete(dept);
    }

    @Transactional(readOnly = true)
    public PageResponse<SysPostResponse> listPosts(String search, int page, int size) {
        Pageable pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"));
        Page<SysPost> result = postRepository.search(search, pageable);
        List<SysPostResponse> items = result.getContent().stream()
                .map(this::toPostResponse)
                .toList();
        return new PageResponse<>(items, result.getTotalElements(), result.getNumber(), result.getSize());
    }

    @Transactional
    public SysPostResponse createPost(SysPostRequest request) {
        String postCode = request.postCode().trim();
        if (postRepository.findByPostCode(postCode).isPresent()) {
            throw new DomainBadRequestException("error.sys.post.duplicate", postCode);
        }
        SysPost post = new SysPost(
                postCode,
                request.postName().trim(),
                request.orderNum(),
                resolveStatus(request.status(), SysStatus.ENABLED),
                request.remark()
        );
        return toPostResponse(postRepository.save(post));
    }

    @Transactional
    public SysPostResponse updatePost(Long id, SysPostRequest request) {
        SysPost post = loadPost(id);
        String postCode = request.postCode().trim();
        postRepository.findByPostCode(postCode)
                .filter(existing -> !existing.getId().equals(id))
                .ifPresent(existing -> {
                    throw new DomainBadRequestException("error.sys.post.duplicate", postCode);
                });
        post.setPostCode(postCode);
        post.setPostName(request.postName().trim());
        post.setOrderNum(request.orderNum());
        post.setStatus(resolveStatus(request.status(), post.getStatus()));
        post.setRemark(request.remark());
        return toPostResponse(postRepository.save(post));
    }

    @Transactional
    public void deletePost(Long id) {
        postRepository.delete(loadPost(id));
    }

    private SysDeptTreeResponse toTreeNode(SysDept dept,
                                            List<SysDept> allDepts,
                                            Set<String> knownIds,
                                            Set<String> visited) {
        String currentId = String.valueOf(dept.getId());
        visited.add(currentId);
        List<SysDeptTreeResponse> children = new ArrayList<>();
        for (SysDept candidate : allDepts) {
            String parentId = normalize(candidate.getParentId());
            if (parentId == null || !parentId.equals(currentId)) {
                continue;
            }
            if (visited.contains(String.valueOf(candidate.getId()))) {
                continue;
            }
            children.add(toTreeNode(candidate, allDepts, knownIds, visited));
        }
        return new SysDeptTreeResponse(
                dept.getId(),
                dept.getParentId(),
                dept.getDeptCode(),
                dept.getDeptName(),
                dept.getOrderNum(),
                dept.getStatus(),
                children
        );
    }

    private SysDept loadDept(Long id) {
        return deptRepository.findById(id)
                .orElseThrow(() -> new DomainNotFoundException("error.sys.dept.notFound", id));
    }

    private SysPost loadPost(Long id) {
        return postRepository.findById(id)
                .orElseThrow(() -> new DomainNotFoundException("error.sys.post.notFound", id));
    }

    private String normalize(String value) {
        return StringUtils.hasText(value) ? value.trim() : null;
    }

    private String resolveStatus(String requested, String fallback) {
        return StringUtils.hasText(requested) ? requested.trim() : fallback;
    }

    private SysDeptResponse toResponse(SysDept dept) {
        return new SysDeptResponse(
                dept.getId(),
                dept.getParentId(),
                dept.getDeptCode(),
                dept.getDeptName(),
                dept.getOrderNum(),
                dept.getStatus()
        );
    }

    private SysPostResponse toPostResponse(SysPost post) {
        return new SysPostResponse(
                post.getId(),
                post.getPostCode(),
                post.getPostName(),
                post.getOrderNum(),
                post.getStatus(),
                post.getRemark()
        );
    }
}
