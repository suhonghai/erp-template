package com.iflytek.skillhub.service;

import com.iflytek.skillhub.domain.masterdata.SysMdWarehouse;
import com.iflytek.skillhub.domain.masterdata.SysMdWarehouseRepository;
import com.iflytek.skillhub.domain.shared.exception.DomainBadRequestException;
import com.iflytek.skillhub.domain.shared.exception.DomainNotFoundException;
import com.iflytek.skillhub.domain.system.SysStatus;
import com.iflytek.skillhub.dto.MasterDataWarehouseOption;
import com.iflytek.skillhub.dto.MasterDataWarehouseRequest;
import com.iflytek.skillhub.dto.MasterDataWarehouseResponse;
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
 * Application service backing the ERP master data warehouse console.
 */
@Service
public class MasterDataWarehouseService {

    private final SysMdWarehouseRepository warehouseRepository;
    private final MasterDataReferenceGuard referenceGuard;

    public MasterDataWarehouseService(SysMdWarehouseRepository warehouseRepository,
                                      MasterDataReferenceGuard referenceGuard) {
        this.warehouseRepository = warehouseRepository;
        this.referenceGuard = referenceGuard;
    }

    @Transactional(readOnly = true)
    public PageResponse<MasterDataWarehouseResponse> listWarehouses(String status, String search, int page, int size) {
        Pageable pageable = PageRequest.of(MasterDataValues.clampPage(page), MasterDataValues.clampSize(size),
                Sort.by(Sort.Direction.DESC, "createdAt").and(Sort.by(Sort.Direction.DESC, "id")));
        Page<SysMdWarehouse> result = warehouseRepository.search(search, normalizeStatusFilter(status), pageable);
        List<MasterDataWarehouseResponse> items = result.getContent().stream()
                .map(this::toResponse)
                .toList();
        return new PageResponse<>(items, result.getTotalElements(), result.getNumber(), result.getSize());
    }

    @Transactional(readOnly = true)
    public List<MasterDataWarehouseOption> listWarehouseOptions(String status) {
        return warehouseRepository.findOptions(normalizeStatusFilter(status == null ? SysStatus.ENABLED : status))
                .stream()
                .map(warehouse -> new MasterDataWarehouseOption(
                        warehouse.getId(), warehouse.getWarehouseCode(), warehouse.getWarehouseName()))
                .toList();
    }

    @Transactional
    public MasterDataWarehouseResponse createWarehouse(MasterDataWarehouseRequest request) {
        String warehouseCode = MasterDataValues.normalize(request.warehouseCode());
        if (warehouseRepository.findByWarehouseCode(warehouseCode).isPresent()) {
            throw new DomainBadRequestException("masterdata.error.warehouse.duplicate", warehouseCode);
        }
        SysMdWarehouse warehouse = new SysMdWarehouse(
                warehouseCode,
                MasterDataValues.normalize(request.warehouseName()),
                MasterDataValues.normalize(request.address()),
                MasterDataValues.normalize(request.manager()),
                MasterDataValues.normalize(request.phone()),
                MasterDataValues.resolveStatus(request.status(), SysStatus.ENABLED),
                request.remark()
        );
        return toResponse(warehouseRepository.save(warehouse));
    }

    @Transactional
    public MasterDataWarehouseResponse updateWarehouse(Long id, MasterDataWarehouseRequest request) {
        SysMdWarehouse warehouse = loadWarehouse(id);
        String warehouseCode = MasterDataValues.normalize(request.warehouseCode());
        warehouseRepository.findByWarehouseCode(warehouseCode)
                .filter(existing -> !existing.getId().equals(id))
                .ifPresent(existing -> {
                    throw new DomainBadRequestException("masterdata.error.warehouse.duplicate", warehouseCode);
                });
        warehouse.setWarehouseCode(warehouseCode);
        warehouse.setWarehouseName(MasterDataValues.normalize(request.warehouseName()));
        warehouse.setAddress(MasterDataValues.normalize(request.address()));
        warehouse.setManager(MasterDataValues.normalize(request.manager()));
        warehouse.setPhone(MasterDataValues.normalize(request.phone()));
        warehouse.setStatus(MasterDataValues.resolveStatus(request.status(), warehouse.getStatus()));
        warehouse.setRemark(request.remark());
        return toResponse(warehouseRepository.save(warehouse));
    }

    @Transactional
    public void deleteWarehouse(Long id) {
        SysMdWarehouse warehouse = loadWarehouse(id);
        referenceGuard.assertWarehouseNotReferenced(id, warehouse.getWarehouseCode());
        warehouseRepository.delete(warehouse);
    }

    private SysMdWarehouse loadWarehouse(Long id) {
        return warehouseRepository.findById(id)
                .orElseThrow(() -> new DomainNotFoundException("masterdata.error.warehouse.notFound", id));
    }

    private String normalizeStatusFilter(String status) {
        if (!StringUtils.hasText(status)) {
            return null;
        }
        return MasterDataValues.resolveStatus(status, SysStatus.ENABLED);
    }

    private MasterDataWarehouseResponse toResponse(SysMdWarehouse warehouse) {
        return new MasterDataWarehouseResponse(
                warehouse.getId(),
                warehouse.getWarehouseCode(),
                warehouse.getWarehouseName(),
                warehouse.getAddress(),
                warehouse.getManager(),
                warehouse.getPhone(),
                warehouse.getStatus(),
                warehouse.getRemark(),
                warehouse.getCreatedAt()
        );
    }
}
