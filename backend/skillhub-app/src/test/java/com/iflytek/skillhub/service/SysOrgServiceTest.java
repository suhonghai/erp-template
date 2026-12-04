package com.iflytek.skillhub.service;

import com.iflytek.skillhub.domain.shared.exception.DomainBadRequestException;
import com.iflytek.skillhub.domain.shared.exception.DomainNotFoundException;
import com.iflytek.skillhub.domain.system.SysDept;
import com.iflytek.skillhub.domain.system.SysDeptRepository;
import com.iflytek.skillhub.domain.system.SysPost;
import com.iflytek.skillhub.domain.system.SysPostRepository;
import com.iflytek.skillhub.dto.PageResponse;
import com.iflytek.skillhub.dto.SysDeptRequest;
import com.iflytek.skillhub.dto.SysPostRequest;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class SysOrgServiceTest {

    private final SysDeptRepository deptRepository = mock(SysDeptRepository.class);
    private final SysPostRepository postRepository = mock(SysPostRepository.class);
    private final SysOrgService service = new SysOrgService(deptRepository, postRepository);

    @Test
    void deptTree_buildsNestedDepartmentHierarchy() {
        SysDept root = dept(1L, null, "HQ", "总部");
        SysDept child = dept(2L, "1", "DEV", "研发部");
        when(deptRepository.findAll(any(Sort.class))).thenReturn(List.of(root, child));

        var tree = service.deptTree();

        assertThat(tree).hasSize(1);
        assertThat(tree.get(0)).extracting("deptCode", "deptName").containsExactly("HQ", "总部");
        assertThat(tree.get(0).children()).hasSize(1);
        assertThat(tree.get(0).children().get(0)).extracting("deptCode", "parentId")
                .containsExactly("DEV", "1");
    }

    @Test
    void deptTree_treatsUnknownParentAsRoot() {
        SysDept orphan = dept(3L, "999", "OPS", "运维部");
        when(deptRepository.findAll(any(Sort.class))).thenReturn(List.of(orphan));

        var tree = service.deptTree();

        assertThat(tree).hasSize(1);
        assertThat(tree.get(0).children()).isEmpty();
    }

    @Test
    void createDept_withDuplicateCode_throwsBadRequest() {
        when(deptRepository.findByDeptCode("HQ")).thenReturn(Optional.of(dept(1L, null, "HQ", "总部")));

        assertThrows(DomainBadRequestException.class,
                () -> service.createDept(new SysDeptRequest(null, "HQ", "总部", 1, null)));

        verify(deptRepository, never()).save(any(SysDept.class));
    }

    @Test
    void createDept_persistsDepartment() {
        when(deptRepository.findByDeptCode("DEV")).thenReturn(Optional.empty());
        when(deptRepository.save(any(SysDept.class))).thenAnswer(invocation -> {
            SysDept saved = invocation.getArgument(0);
            ReflectionTestUtils.setField(saved, "id", 9L);
            return saved;
        });

        var response = service.createDept(new SysDeptRequest(null, "DEV", "研发部", 2, null));

        assertThat(response.id()).isEqualTo(9L);
        assertThat(response.deptCode()).isEqualTo("DEV");
        assertThat(response.status()).isEqualTo("1");
    }

    @Test
    void updateDept_rejectsSelfParenting() {
        SysDept dept = dept(1L, null, "HQ", "总部");
        when(deptRepository.findById(1L)).thenReturn(Optional.of(dept));
        when(deptRepository.findByDeptCode("HQ")).thenReturn(Optional.of(dept));

        assertThrows(DomainBadRequestException.class,
                () -> service.updateDept(1L, new SysDeptRequest("1", "HQ", "总部", 1, null)));
    }

    @Test
    void deleteDept_withChildDepartments_throwsBadRequest() {
        SysDept dept = dept(1L, null, "HQ", "总部");
        when(deptRepository.findById(1L)).thenReturn(Optional.of(dept));
        when(deptRepository.findByParentId("1")).thenReturn(List.of(dept(2L, "1", "DEV", "研发部")));

        assertThrows(DomainBadRequestException.class, () -> service.deleteDept(1L));

        verify(deptRepository, never()).delete(any(SysDept.class));
    }

    @Test
    void deleteDept_removesLeafDepartment() {
        SysDept dept = dept(2L, "1", "DEV", "研发部");
        when(deptRepository.findById(2L)).thenReturn(Optional.of(dept));
        when(deptRepository.findByParentId("2")).thenReturn(List.of());

        service.deleteDept(2L);

        verify(deptRepository).delete(dept);
    }

    @Test
    void listPosts_returnsPagedPosts() {
        SysPost post = post(1L, "PM", "产品经理", 1);
        PageRequest pageable = PageRequest.of(0, 20, Sort.by(Sort.Direction.DESC, "createdAt"));
        when(postRepository.search("PM", pageable)).thenReturn(new PageImpl<>(List.of(post), pageable, 1));

        PageResponse<?> response = service.listPosts("PM", 0, 20);

        assertThat(response.total()).isEqualTo(1);
        assertThat(response.items().get(0)).extracting("id", "postCode", "postName", "orderNum")
                .containsExactly(1L, "PM", "产品经理", 1);
    }

    @Test
    void createPost_withDuplicateCode_throwsBadRequest() {
        when(postRepository.findByPostCode("PM")).thenReturn(Optional.of(post(1L, "PM", "产品经理", 1)));

        assertThrows(DomainBadRequestException.class,
                () -> service.createPost(new SysPostRequest("PM", "产品经理", 1, null, null)));
    }

    @Test
    void updatePost_withUnknownId_throwsNotFound() {
        when(postRepository.findById(9L)).thenReturn(Optional.empty());

        assertThrows(DomainNotFoundException.class,
                () -> service.updatePost(9L, new SysPostRequest("PM", "产品经理", 1, null, null)));
    }

    @Test
    void createPost_persistsPost() {
        when(postRepository.findByPostCode("DEV")).thenReturn(Optional.empty());
        when(postRepository.save(any(SysPost.class))).thenAnswer(invocation -> {
            SysPost saved = invocation.getArgument(0);
            ReflectionTestUtils.setField(saved, "id", 4L);
            return saved;
        });

        var response = service.createPost(new SysPostRequest("DEV", "开发工程师", 2, null, "备注"));

        assertThat(response.id()).isEqualTo(4L);
        assertThat(response.postName()).isEqualTo("开发工程师");
        assertThat(response.status()).isEqualTo("1");
    }

    private SysDept dept(Long id, String parentId, String code, String name) {
        SysDept entity = new SysDept(parentId, code, name, 1, "1");
        ReflectionTestUtils.setField(entity, "id", id);
        return entity;
    }

    private SysPost post(Long id, String code, String name, int orderNum) {
        SysPost entity = new SysPost(code, name, orderNum, "1", null);
        ReflectionTestUtils.setField(entity, "id", id);
        return entity;
    }
}
