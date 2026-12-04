package com.iflytek.skillhub.service;

import com.iflytek.skillhub.domain.shared.exception.DomainBadRequestException;
import com.iflytek.skillhub.domain.shared.exception.DomainNotFoundException;
import com.iflytek.skillhub.domain.system.SysDictItem;
import com.iflytek.skillhub.domain.system.SysDictItemRepository;
import com.iflytek.skillhub.domain.system.SysDictType;
import com.iflytek.skillhub.domain.system.SysDictTypeRepository;
import com.iflytek.skillhub.dto.PageResponse;
import com.iflytek.skillhub.dto.SysDictItemRequest;
import com.iflytek.skillhub.dto.SysDictTypeRequest;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class SysDictServiceTest {

    private final SysDictTypeRepository dictTypeRepository = mock(SysDictTypeRepository.class);
    private final SysDictItemRepository dictItemRepository = mock(SysDictItemRepository.class);
    private final SysDictService service = new SysDictService(dictTypeRepository, dictItemRepository);

    @Test
    void listTypes_returnsPagedDictTypes() {
        SysDictType dictType = dictType(1L, "order_status", "订单状态");
        PageRequest pageable = PageRequest.of(0, 20, Sort.by(Sort.Direction.DESC, "createdAt"));
        when(dictTypeRepository.search("order", null, pageable))
                .thenReturn(new PageImpl<>(List.of(dictType), pageable, 1));

        PageResponse<?> response = service.listTypes("order", 0, 20);

        assertThat(response.total()).isEqualTo(1);
        assertThat(response.items()).hasSize(1);
        assertThat(response.items().get(0)).extracting("id", "dictType", "dictName", "status")
                .containsExactly(1L, "order_status", "订单状态", "1");
    }

    @Test
    void createType_persistsNewDictType() {
        when(dictTypeRepository.findByDictType("order_status")).thenReturn(Optional.empty());
        when(dictTypeRepository.save(any(SysDictType.class))).thenAnswer(invocation -> {
            SysDictType saved = invocation.getArgument(0);
            ReflectionTestUtils.setField(saved, "id", 7L);
            return saved;
        });

        var response = service.createType(new SysDictTypeRequest(" order_status ", "订单状态", "备注", null));

        assertThat(response.id()).isEqualTo(7L);
        assertThat(response.dictType()).isEqualTo("order_status");
        assertThat(response.dictName()).isEqualTo("订单状态");
        assertThat(response.status()).isEqualTo("1");
    }

    @Test
    void createType_withDuplicateCode_throwsBadRequest() {
        when(dictTypeRepository.findByDictType("order_status"))
                .thenReturn(Optional.of(dictType(1L, "order_status", "订单状态")));

        assertThrows(DomainBadRequestException.class,
                () -> service.createType(new SysDictTypeRequest("order_status", "订单状态", null, null)));

        verify(dictTypeRepository, never()).save(any(SysDictType.class));
    }

    @Test
    void updateType_withUnknownId_throwsNotFound() {
        when(dictTypeRepository.findById(99L)).thenReturn(Optional.empty());

        assertThrows(DomainNotFoundException.class,
                () -> service.updateType(99L, new SysDictTypeRequest("order_status", "订单状态", null, null)));
    }

    @Test
    void updateType_keepsExistingStatusWhenRequestOmitsIt() {
        SysDictType dictType = dictType(1L, "order_status", "订单状态");
        dictType.setStatus("0");
        when(dictTypeRepository.findById(1L)).thenReturn(Optional.of(dictType));
        when(dictTypeRepository.findByDictType("order_status")).thenReturn(Optional.of(dictType));
        when(dictTypeRepository.save(dictType)).thenReturn(dictType);

        var response = service.updateType(1L, new SysDictTypeRequest("order_status", "新名称", null, null));

        assertThat(response.dictName()).isEqualTo("新名称");
        assertThat(response.status()).isEqualTo("0");
    }

    @Test
    void listItemsByType_returnsItemsOrderedBySortOrder() {
        SysDictItem first = dictItem(1L, "order_status", "待付款", "PENDING", 1);
        SysDictItem second = dictItem(2L, "order_status", "已付款", "PAID", 2);
        when(dictItemRepository.findByDictTypeOrderBySortOrderAscIdAsc("order_status"))
                .thenReturn(List.of(first, second));

        var response = service.listItemsByType("order_status");

        assertThat(response).hasSize(2);
        assertThat(response.get(0)).extracting("dictLabel", "dictValue", "sortOrder")
                .containsExactly("待付款", "PENDING", 1);
    }

    @Test
    void deleteType_alsoDeletesRelatedDictItems() {
        SysDictType dictType = dictType(1L, "order_status", "订单状态");
        SysDictItem item = dictItem(2L, "order_status", "待付款", "PENDING", 1);
        when(dictTypeRepository.findById(1L)).thenReturn(Optional.of(dictType));
        when(dictItemRepository.findByDictTypeOrderBySortOrderAscIdAsc("order_status")).thenReturn(List.of(item));

        service.deleteType(1L);

        verify(dictItemRepository).delete(item);
        verify(dictTypeRepository).delete(dictType);
    }

    @Test
    void deleteItem_withUnknownId_throwsNotFound() {
        when(dictItemRepository.findById(5L)).thenReturn(Optional.empty());

        assertThrows(DomainNotFoundException.class, () -> service.deleteItem(5L));
    }

    @Test
    void createItem_defaultsSortOrderAndStatus() {
        when(dictItemRepository.save(any(SysDictItem.class))).thenAnswer(invocation -> invocation.getArgument(0));

        var response = service.createItem(
                new SysDictItemRequest("order_status", "待付款", "PENDING", null, null, null));

        assertThat(response.sortOrder()).isZero();
        assertThat(response.status()).isEqualTo("1");
    }

    private SysDictType dictType(Long id, String dictType, String dictName) {
        SysDictType entity = new SysDictType(dictType, dictName, null, "1");
        ReflectionTestUtils.setField(entity, "id", id);
        ReflectionTestUtils.setField(entity, "createdAt", Instant.parse("2026-12-04T09:00:00Z"));
        ReflectionTestUtils.setField(entity, "updatedAt", Instant.parse("2026-12-04T09:00:00Z"));
        return entity;
    }

    private SysDictItem dictItem(Long id, String dictType, String label, String value, int sortOrder) {
        SysDictItem entity = new SysDictItem(dictType, label, value, sortOrder, null, "1");
        ReflectionTestUtils.setField(entity, "id", id);
        return entity;
    }
}
