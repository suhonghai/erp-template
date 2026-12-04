package com.iflytek.skillhub.service;

import com.iflytek.skillhub.domain.masterdata.SysMdPartner;
import com.iflytek.skillhub.domain.masterdata.SysMdPartnerRepository;
import com.iflytek.skillhub.domain.shared.exception.DomainBadRequestException;
import com.iflytek.skillhub.domain.shared.exception.DomainNotFoundException;
import com.iflytek.skillhub.domain.system.SysStatus;
import com.iflytek.skillhub.dto.MasterDataPartnerOption;
import com.iflytek.skillhub.dto.MasterDataPartnerRequest;
import com.iflytek.skillhub.dto.MasterDataPartnerResponse;
import com.iflytek.skillhub.dto.PageResponse;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.List;
import java.util.Locale;

/**
 * Application service backing the ERP master data partner (customer / supplier) console.
 */
@Service
public class MasterDataPartnerService {

    private final SysMdPartnerRepository partnerRepository;
    private final MasterDataReferenceGuard referenceGuard;

    public MasterDataPartnerService(SysMdPartnerRepository partnerRepository,
                                    MasterDataReferenceGuard referenceGuard) {
        this.partnerRepository = partnerRepository;
        this.referenceGuard = referenceGuard;
    }

    @Transactional(readOnly = true)
    public PageResponse<MasterDataPartnerResponse> listPartners(String partnerType, String status, String search,
                                                                int page, int size) {
        Pageable pageable = PageRequest.of(MasterDataValues.clampPage(page), MasterDataValues.clampSize(size),
                Sort.by(Sort.Direction.DESC, "createdAt").and(Sort.by(Sort.Direction.DESC, "id")));
        Page<SysMdPartner> result = partnerRepository.search(
                normalizePartnerTypeFilter(partnerType), search, normalizeStatusFilter(status), pageable);
        List<MasterDataPartnerResponse> items = result.getContent().stream()
                .map(this::toResponse)
                .toList();
        return new PageResponse<>(items, result.getTotalElements(), result.getNumber(), result.getSize());
    }

    @Transactional(readOnly = true)
    public List<MasterDataPartnerOption> listPartnerOptions(String partnerType, String status) {
        return partnerRepository.findOptions(
                        normalizePartnerTypeFilter(partnerType),
                        normalizeStatusFilter(status == null ? SysStatus.ENABLED : status))
                .stream()
                .map(partner -> new MasterDataPartnerOption(
                        partner.getId(), partner.getPartnerCode(), partner.getPartnerName()))
                .toList();
    }

    @Transactional
    public MasterDataPartnerResponse createPartner(MasterDataPartnerRequest request) {
        String partnerCode = MasterDataValues.normalize(request.partnerCode());
        if (partnerRepository.findByPartnerCode(partnerCode).isPresent()) {
            throw new DomainBadRequestException("masterdata.error.partner.duplicate", partnerCode);
        }
        SysMdPartner partner = new SysMdPartner(
                partnerCode,
                MasterDataValues.normalize(request.partnerName()),
                resolvePartnerType(request.partnerType()),
                MasterDataValues.normalize(request.contact()),
                MasterDataValues.normalize(request.phone()),
                MasterDataValues.normalize(request.email()),
                MasterDataValues.normalize(request.address()),
                MasterDataValues.normalize(request.taxNo()),
                request.creditLimit(),
                MasterDataValues.resolveStatus(request.status(), SysStatus.ENABLED),
                request.remark()
        );
        return toResponse(partnerRepository.save(partner));
    }

    @Transactional
    public MasterDataPartnerResponse updatePartner(Long id, MasterDataPartnerRequest request) {
        SysMdPartner partner = loadPartner(id);
        String partnerCode = MasterDataValues.normalize(request.partnerCode());
        partnerRepository.findByPartnerCode(partnerCode)
                .filter(existing -> !existing.getId().equals(id))
                .ifPresent(existing -> {
                    throw new DomainBadRequestException("masterdata.error.partner.duplicate", partnerCode);
                });
        partner.setPartnerCode(partnerCode);
        partner.setPartnerName(MasterDataValues.normalize(request.partnerName()));
        partner.setPartnerType(resolvePartnerType(request.partnerType()));
        partner.setContact(MasterDataValues.normalize(request.contact()));
        partner.setPhone(MasterDataValues.normalize(request.phone()));
        partner.setEmail(MasterDataValues.normalize(request.email()));
        partner.setAddress(MasterDataValues.normalize(request.address()));
        partner.setTaxNo(MasterDataValues.normalize(request.taxNo()));
        partner.setCreditLimit(request.creditLimit());
        partner.setStatus(MasterDataValues.resolveStatus(request.status(), partner.getStatus()));
        partner.setRemark(request.remark());
        return toResponse(partnerRepository.save(partner));
    }

    @Transactional
    public void deletePartner(Long id) {
        SysMdPartner partner = loadPartner(id);
        referenceGuard.assertPartnerNotReferenced(id, partner.getPartnerCode());
        partnerRepository.delete(partner);
    }

    private SysMdPartner loadPartner(Long id) {
        return partnerRepository.findById(id)
                .orElseThrow(() -> new DomainNotFoundException("masterdata.error.partner.notFound", id));
    }

    private String resolvePartnerType(String partnerType) {
        String value = MasterDataValues.normalize(partnerType).toUpperCase(Locale.ROOT);
        if (!SysMdPartner.TYPE_CUSTOMER.equals(value) && !SysMdPartner.TYPE_SUPPLIER.equals(value)) {
            throw new DomainBadRequestException("masterdata.error.partner.invalidType", partnerType);
        }
        return value;
    }

    private String normalizePartnerTypeFilter(String partnerType) {
        if (!StringUtils.hasText(partnerType)) {
            return null;
        }
        return resolvePartnerType(partnerType);
    }

    private String normalizeStatusFilter(String status) {
        if (!StringUtils.hasText(status)) {
            return null;
        }
        return MasterDataValues.resolveStatus(status, SysStatus.ENABLED);
    }

    private MasterDataPartnerResponse toResponse(SysMdPartner partner) {
        return new MasterDataPartnerResponse(
                partner.getId(),
                partner.getPartnerCode(),
                partner.getPartnerName(),
                partner.getPartnerType(),
                partner.getContact(),
                partner.getPhone(),
                partner.getEmail(),
                partner.getAddress(),
                partner.getTaxNo(),
                partner.getCreditLimit(),
                partner.getStatus(),
                partner.getRemark(),
                partner.getCreatedAt()
        );
    }
}
