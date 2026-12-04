package com.iflytek.skillhub.service;

import com.iflytek.skillhub.domain.shared.exception.DomainBadRequestException;
import com.iflytek.skillhub.domain.shared.exception.DomainNotFoundException;
import com.iflytek.skillhub.domain.system.SysDictItem;
import com.iflytek.skillhub.domain.system.SysDictItemRepository;
import com.iflytek.skillhub.domain.system.SysDictType;
import com.iflytek.skillhub.domain.system.SysDictTypeRepository;
import com.iflytek.skillhub.domain.system.SysStatus;
import com.iflytek.skillhub.dto.PageResponse;
import com.iflytek.skillhub.dto.SysDictItemRequest;
import com.iflytek.skillhub.dto.SysDictItemResponse;
import com.iflytek.skillhub.dto.SysDictTypeRequest;
import com.iflytek.skillhub.dto.SysDictTypeResponse;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.List;

/**
 * Application service backing the ERP dictionary management console.
 */
@Service
public class SysDictService {

    private final SysDictTypeRepository dictTypeRepository;
    private final SysDictItemRepository dictItemRepository;

    public SysDictService(SysDictTypeRepository dictTypeRepository,
                          SysDictItemRepository dictItemRepository) {
        this.dictTypeRepository = dictTypeRepository;
        this.dictItemRepository = dictItemRepository;
    }

    @Transactional(readOnly = true)
    public PageResponse<SysDictTypeResponse> listTypes(String search, int page, int size) {
        Pageable pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"));
        Page<SysDictType> result = dictTypeRepository.search(search, null, pageable);
        List<SysDictTypeResponse> items = result.getContent().stream()
                .map(this::toTypeResponse)
                .toList();
        return new PageResponse<>(items, result.getTotalElements(), result.getNumber(), result.getSize());
    }

    @Transactional
    public SysDictTypeResponse createType(SysDictTypeRequest request) {
        String dictType = request.dictType().trim();
        if (dictTypeRepository.findByDictType(dictType).isPresent()) {
            throw new DomainBadRequestException("error.sys.dictType.duplicate", dictType);
        }
        SysDictType dictTypeEntity = new SysDictType(
                dictType,
                request.dictName().trim(),
                request.remark(),
                resolveStatus(request.status(), SysStatus.ENABLED)
        );
        return toTypeResponse(dictTypeRepository.save(dictTypeEntity));
    }

    @Transactional
    public SysDictTypeResponse updateType(Long id, SysDictTypeRequest request) {
        SysDictType dictType = loadType(id);
        String dictTypeCode = request.dictType().trim();
        dictTypeRepository.findByDictType(dictTypeCode)
                .filter(existing -> !existing.getId().equals(id))
                .ifPresent(existing -> {
                    throw new DomainBadRequestException("error.sys.dictType.duplicate", dictTypeCode);
                });
        dictType.setDictType(dictTypeCode);
        dictType.setDictName(request.dictName().trim());
        dictType.setRemark(request.remark());
        dictType.setStatus(resolveStatus(request.status(), dictType.getStatus()));
        return toTypeResponse(dictTypeRepository.save(dictType));
    }

    @Transactional
    public void deleteType(Long id) {
        SysDictType dictType = loadType(id);
        dictItemRepository.findByDictTypeOrderBySortOrderAscIdAsc(dictType.getDictType())
                .forEach(dictItemRepository::delete);
        dictTypeRepository.delete(dictType);
    }

    @Transactional(readOnly = true)
    public PageResponse<SysDictItemResponse> listItems(String dictType, String search, int page, int size) {
        Pageable pageable = PageRequest.of(page, size,
                Sort.by(Sort.Direction.ASC, "sortOrder").and(Sort.by(Sort.Direction.ASC, "id")));
        Page<SysDictItem> result = dictItemRepository.search(dictType, search, pageable);
        List<SysDictItemResponse> items = result.getContent().stream()
                .map(this::toItemResponse)
                .toList();
        return new PageResponse<>(items, result.getTotalElements(), result.getNumber(), result.getSize());
    }

    @Transactional(readOnly = true)
    public List<SysDictItemResponse> listItemsByType(String dictType) {
        return dictItemRepository.findByDictTypeOrderBySortOrderAscIdAsc(dictType).stream()
                .map(this::toItemResponse)
                .toList();
    }

    @Transactional
    public SysDictItemResponse createItem(SysDictItemRequest request) {
        SysDictItem dictItem = new SysDictItem(
                request.dictType().trim(),
                request.dictLabel().trim(),
                request.dictValue().trim(),
                request.sortOrder(),
                request.remark(),
                resolveStatus(request.status(), SysStatus.ENABLED)
        );
        return toItemResponse(dictItemRepository.save(dictItem));
    }

    @Transactional
    public SysDictItemResponse updateItem(Long id, SysDictItemRequest request) {
        SysDictItem dictItem = loadItem(id);
        dictItem.setDictType(request.dictType().trim());
        dictItem.setDictLabel(request.dictLabel().trim());
        dictItem.setDictValue(request.dictValue().trim());
        dictItem.setSortOrder(request.sortOrder());
        dictItem.setRemark(request.remark());
        dictItem.setStatus(resolveStatus(request.status(), dictItem.getStatus()));
        return toItemResponse(dictItemRepository.save(dictItem));
    }

    @Transactional
    public void deleteItem(Long id) {
        dictItemRepository.delete(loadItem(id));
    }

    private SysDictType loadType(Long id) {
        return dictTypeRepository.findById(id)
                .orElseThrow(() -> new DomainNotFoundException("error.sys.dictType.notFound", id));
    }

    private SysDictItem loadItem(Long id) {
        return dictItemRepository.findById(id)
                .orElseThrow(() -> new DomainNotFoundException("error.sys.dictItem.notFound", id));
    }

    private String resolveStatus(String requested, String fallback) {
        return StringUtils.hasText(requested) ? requested.trim() : fallback;
    }

    private SysDictTypeResponse toTypeResponse(SysDictType dictType) {
        return new SysDictTypeResponse(
                dictType.getId(),
                dictType.getDictType(),
                dictType.getDictName(),
                dictType.getRemark(),
                dictType.getStatus(),
                dictType.getCreatedAt()
        );
    }

    private SysDictItemResponse toItemResponse(SysDictItem dictItem) {
        return new SysDictItemResponse(
                dictItem.getId(),
                dictItem.getDictType(),
                dictItem.getDictLabel(),
                dictItem.getDictValue(),
                dictItem.getSortOrder(),
                dictItem.getStatus(),
                dictItem.getRemark()
        );
    }
}
