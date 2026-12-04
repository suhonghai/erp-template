package com.iflytek.skillhub.service;

import com.iflytek.skillhub.domain.masterdata.SysMdItem;
import com.iflytek.skillhub.domain.masterdata.SysMdItemRepository;
import com.iflytek.skillhub.domain.shared.exception.DomainBadRequestException;
import com.iflytek.skillhub.domain.shared.exception.DomainNotFoundException;
import com.iflytek.skillhub.domain.system.SysStatus;
import com.iflytek.skillhub.dto.MasterDataItemOption;
import com.iflytek.skillhub.dto.MasterDataItemRequest;
import com.iflytek.skillhub.dto.MasterDataItemResponse;
import com.iflytek.skillhub.dto.PageResponse;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.List;

/**
 * Application service backing the ERP master data item (goods / material) console.
 */
@Service
public class MasterDataItemService {

    private final SysMdItemRepository itemRepository;
    private final MasterDataReferenceGuard referenceGuard;

    public MasterDataItemService(SysMdItemRepository itemRepository, MasterDataReferenceGuard referenceGuard) {
        this.itemRepository = itemRepository;
        this.referenceGuard = referenceGuard;
    }

    @Transactional(readOnly = true)
    public PageResponse<MasterDataItemResponse> listItems(String category, String status, String search,
                                                          int page, int size) {
        Pageable pageable = PageRequest.of(MasterDataValues.clampPage(page), MasterDataValues.clampSize(size),
                Sort.by(Sort.Direction.DESC, "createdAt").and(Sort.by(Sort.Direction.DESC, "id")));
        Page<SysMdItem> result = itemRepository.search(
                normalizeText(category), search, normalizeStatusFilter(status), pageable);
        List<MasterDataItemResponse> items = result.getContent().stream()
                .map(this::toResponse)
                .toList();
        return new PageResponse<>(items, result.getTotalElements(), result.getNumber(), result.getSize());
    }

    @Transactional(readOnly = true)
    public List<MasterDataItemOption> listItemOptions(String category, String status) {
        return itemRepository.findOptions(
                        normalizeText(category),
                        normalizeStatusFilter(status == null ? SysStatus.ENABLED : status))
                .stream()
                .map(item -> new MasterDataItemOption(
                        item.getId(), item.getItemCode(), item.getItemName(), item.getUnit(), item.getPrice()))
                .toList();
    }

    @Transactional
    public MasterDataItemResponse createItem(MasterDataItemRequest request) {
        String itemCode = MasterDataValues.normalize(request.itemCode());
        if (itemRepository.findByItemCode(itemCode).isPresent()) {
            throw new DomainBadRequestException("masterdata.error.item.duplicate", itemCode);
        }
        SysMdItem item = new SysMdItem(
                itemCode,
                MasterDataValues.normalize(request.itemName()),
                MasterDataValues.normalize(request.category()),
                MasterDataValues.normalize(request.unit()),
                MasterDataValues.normalize(request.spec()),
                request.price(),
                request.taxRate(),
                MasterDataValues.normalize(request.barcode()),
                MasterDataValues.resolveStatus(request.status(), SysStatus.ENABLED),
                request.remark()
        );
        return toResponse(itemRepository.save(item));
    }

    @Transactional
    public MasterDataItemResponse updateItem(Long id, MasterDataItemRequest request) {
        SysMdItem item = loadItem(id);
        String itemCode = MasterDataValues.normalize(request.itemCode());
        itemRepository.findByItemCode(itemCode)
                .filter(existing -> !existing.getId().equals(id))
                .ifPresent(existing -> {
                    throw new DomainBadRequestException("masterdata.error.item.duplicate", itemCode);
                });
        item.setItemCode(itemCode);
        item.setItemName(MasterDataValues.normalize(request.itemName()));
        item.setCategory(MasterDataValues.normalize(request.category()));
        item.setUnit(MasterDataValues.normalize(request.unit()));
        item.setSpec(MasterDataValues.normalize(request.spec()));
        item.setPrice(request.price());
        item.setTaxRate(request.taxRate());
        item.setBarcode(MasterDataValues.normalize(request.barcode()));
        item.setStatus(MasterDataValues.resolveStatus(request.status(), item.getStatus()));
        item.setRemark(request.remark());
        return toResponse(itemRepository.save(item));
    }

    @Transactional
    public void deleteItem(Long id) {
        SysMdItem item = loadItem(id);
        referenceGuard.assertItemNotReferenced(id, item.getItemCode());
        itemRepository.delete(item);
    }

    private SysMdItem loadItem(Long id) {
        return itemRepository.findById(id)
                .orElseThrow(() -> new DomainNotFoundException("masterdata.error.item.notFound", id));
    }

    private String normalizeText(String value) {
        return StringUtils.hasText(value) ? value.trim() : null;
    }

    private String normalizeStatusFilter(String status) {
        if (!StringUtils.hasText(status)) {
            return null;
        }
        return MasterDataValues.resolveStatus(status, SysStatus.ENABLED);
    }

    private MasterDataItemResponse toResponse(SysMdItem item) {
        return new MasterDataItemResponse(
                item.getId(),
                item.getItemCode(),
                item.getItemName(),
                item.getCategory(),
                item.getUnit(),
                item.getSpec(),
                item.getPrice(),
                item.getTaxRate(),
                item.getBarcode(),
                item.getStatus(),
                item.getRemark(),
                item.getCreatedAt()
        );
    }
}
