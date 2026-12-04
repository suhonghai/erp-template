package com.iflytek.skillhub.service;

import com.iflytek.skillhub.domain.masterdata.SysMdUnit;
import com.iflytek.skillhub.domain.masterdata.SysMdUnitRepository;
import com.iflytek.skillhub.domain.shared.exception.DomainBadRequestException;
import com.iflytek.skillhub.domain.shared.exception.DomainNotFoundException;
import com.iflytek.skillhub.domain.system.SysStatus;
import com.iflytek.skillhub.dto.MasterDataUnitOption;
import com.iflytek.skillhub.dto.MasterDataUnitRequest;
import com.iflytek.skillhub.dto.MasterDataUnitResponse;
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
 * Application service backing the ERP master data unit of measure console.
 */
@Service
public class MasterDataUnitService {

    private final SysMdUnitRepository unitRepository;
    private final MasterDataReferenceGuard referenceGuard;

    public MasterDataUnitService(SysMdUnitRepository unitRepository, MasterDataReferenceGuard referenceGuard) {
        this.unitRepository = unitRepository;
        this.referenceGuard = referenceGuard;
    }

    @Transactional(readOnly = true)
    public PageResponse<MasterDataUnitResponse> listUnits(String status, String search, int page, int size) {
        Pageable pageable = PageRequest.of(MasterDataValues.clampPage(page), MasterDataValues.clampSize(size),
                Sort.by(Sort.Direction.DESC, "createdAt").and(Sort.by(Sort.Direction.DESC, "id")));
        Page<SysMdUnit> result = unitRepository.search(search, normalizeStatusFilter(status), pageable);
        List<MasterDataUnitResponse> items = result.getContent().stream()
                .map(this::toResponse)
                .toList();
        return new PageResponse<>(items, result.getTotalElements(), result.getNumber(), result.getSize());
    }

    @Transactional(readOnly = true)
    public List<MasterDataUnitOption> listUnitOptions(String status) {
        return unitRepository.findOptions(normalizeStatusFilter(status == null ? SysStatus.ENABLED : status))
                .stream()
                .map(unit -> new MasterDataUnitOption(unit.getId(), unit.getUnitCode(), unit.getUnitName()))
                .toList();
    }

    @Transactional
    public MasterDataUnitResponse createUnit(MasterDataUnitRequest request) {
        String unitCode = MasterDataValues.normalize(request.unitCode());
        if (unitRepository.findByUnitCode(unitCode).isPresent()) {
            throw new DomainBadRequestException("masterdata.error.unit.duplicate", unitCode);
        }
        SysMdUnit unit = new SysMdUnit(
                unitCode,
                MasterDataValues.normalize(request.unitName()),
                MasterDataValues.resolveStatus(request.status(), SysStatus.ENABLED)
        );
        return toResponse(unitRepository.save(unit));
    }

    @Transactional
    public MasterDataUnitResponse updateUnit(Long id, MasterDataUnitRequest request) {
        SysMdUnit unit = loadUnit(id);
        String unitCode = MasterDataValues.normalize(request.unitCode());
        unitRepository.findByUnitCode(unitCode)
                .filter(existing -> !existing.getId().equals(id))
                .ifPresent(existing -> {
                    throw new DomainBadRequestException("masterdata.error.unit.duplicate", unitCode);
                });
        unit.setUnitCode(unitCode);
        unit.setUnitName(MasterDataValues.normalize(request.unitName()));
        unit.setStatus(MasterDataValues.resolveStatus(request.status(), unit.getStatus()));
        return toResponse(unitRepository.save(unit));
    }

    @Transactional
    public void deleteUnit(Long id) {
        SysMdUnit unit = loadUnit(id);
        referenceGuard.assertUnitNotReferenced(id, unit.getUnitCode(), unit.getUnitCode());
        unitRepository.delete(unit);
    }

    private SysMdUnit loadUnit(Long id) {
        return unitRepository.findById(id)
                .orElseThrow(() -> new DomainNotFoundException("masterdata.error.unit.notFound", id));
    }

    private String normalizeStatusFilter(String status) {
        if (!StringUtils.hasText(status)) {
            return null;
        }
        return MasterDataValues.resolveStatus(status, SysStatus.ENABLED);
    }

    private MasterDataUnitResponse toResponse(SysMdUnit unit) {
        return new MasterDataUnitResponse(
                unit.getId(),
                unit.getUnitCode(),
                unit.getUnitName(),
                unit.getStatus(),
                unit.getCreatedAt()
        );
    }
}
