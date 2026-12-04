package com.iflytek.skillhub.service;

import com.iflytek.skillhub.domain.masterdata.MasterDataReferenceChecker;
import com.iflytek.skillhub.domain.masterdata.SysMdCurrency;
import com.iflytek.skillhub.domain.masterdata.SysMdCurrencyRepository;
import com.iflytek.skillhub.domain.masterdata.SysMdItem;
import com.iflytek.skillhub.domain.masterdata.SysMdItemRepository;
import com.iflytek.skillhub.domain.masterdata.SysMdPartner;
import com.iflytek.skillhub.domain.masterdata.SysMdPartnerRepository;
import com.iflytek.skillhub.domain.masterdata.SysMdUnit;
import com.iflytek.skillhub.domain.masterdata.SysMdUnitRepository;
import com.iflytek.skillhub.domain.masterdata.SysMdWarehouse;
import com.iflytek.skillhub.domain.masterdata.SysMdWarehouseRepository;
import com.iflytek.skillhub.domain.shared.exception.DomainBadRequestException;
import com.iflytek.skillhub.domain.shared.exception.DomainNotFoundException;
import com.iflytek.skillhub.dto.MasterDataCurrencyRequest;
import com.iflytek.skillhub.dto.MasterDataItemRequest;
import com.iflytek.skillhub.dto.MasterDataPartnerRequest;
import com.iflytek.skillhub.dto.MasterDataUnitRequest;
import com.iflytek.skillhub.dto.MasterDataWarehouseRequest;
import com.iflytek.skillhub.dto.PageResponse;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class MasterDataServiceTest {

    private final SysMdPartnerRepository partnerRepository = mock(SysMdPartnerRepository.class);
    private final SysMdItemRepository itemRepository = mock(SysMdItemRepository.class);
    private final SysMdWarehouseRepository warehouseRepository = mock(SysMdWarehouseRepository.class);
    private final SysMdUnitRepository unitRepository = mock(SysMdUnitRepository.class);
    private final SysMdCurrencyRepository currencyRepository = mock(SysMdCurrencyRepository.class);
    private final MasterDataReferenceChecker checker = mock(MasterDataReferenceChecker.class);

    private final MasterDataReferenceGuard referenceGuard = new MasterDataReferenceGuard(checker);
    private final MasterDataPartnerService partnerService =
            new MasterDataPartnerService(partnerRepository, referenceGuard);
    private final MasterDataItemService itemService = new MasterDataItemService(itemRepository, referenceGuard);
    private final MasterDataWarehouseService warehouseService =
            new MasterDataWarehouseService(warehouseRepository, referenceGuard);
    private final MasterDataUnitService unitService = new MasterDataUnitService(unitRepository, referenceGuard);
    private final MasterDataCurrencyService currencyService =
            new MasterDataCurrencyService(currencyRepository, referenceGuard);

    @Test
    void listPartners_filtersByTypeAndSearch() {
        SysMdPartner partner = partner(1L, "CUST-0001", "示例客户甲");
        when(partnerRepository.search(eq("C"), eq("客户"), isNull(), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(partner), Pageable.unpaged(), 1));

        PageResponse<?> response = partnerService.listPartners("C", null, "客户", 0, 20);

        assertThat(response.total()).isEqualTo(1);
        assertThat(response.items()).hasSize(1);
        assertThat(response.items().get(0)).extracting("id", "partnerCode", "partnerName", "partnerType", "status")
                .containsExactly(1L, "CUST-0001", "示例客户甲", "C", "1");
    }

    @Test
    void createPartner_withDuplicateCode_throwsBadRequest() {
        when(partnerRepository.findByPartnerCode("CUST-0001"))
                .thenReturn(Optional.of(partner(1L, "CUST-0001", "示例客户甲")));

        assertThrows(DomainBadRequestException.class,
                () -> partnerService.createPartner(partnerRequest("CUST-0001", "C")));

        verify(partnerRepository, never()).save(any(SysMdPartner.class));
    }

    @Test
    void createPartner_withInvalidType_throwsBadRequest() {
        assertThrows(DomainBadRequestException.class,
                () -> partnerService.createPartner(partnerRequest("CUST-0002", "X")));
    }

    @Test
    void createPartner_withInvalidStatus_throwsBadRequest() {
        MasterDataPartnerRequest request = new MasterDataPartnerRequest(
                "CUST-0003", "示例客户丙", "C", null, null, null, null, null, BigDecimal.TEN, "9", null);

        assertThrows(DomainBadRequestException.class, () -> partnerService.createPartner(request));
    }

    @Test
    void createPartner_persistsNewPartner() {
        when(partnerRepository.findByPartnerCode("CUST-0004")).thenReturn(Optional.empty());
        when(partnerRepository.save(any(SysMdPartner.class))).thenAnswer(invocation -> {
            SysMdPartner saved = invocation.getArgument(0);
            ReflectionTestUtils.setField(saved, "id", 42L);
            return saved;
        });

        var response = partnerService.createPartner(partnerRequest("CUST-0004", "S"));

        assertThat(response.id()).isEqualTo(42L);
        assertThat(response.partnerType()).isEqualTo("S");
        assertThat(response.status()).isEqualTo("1");
    }

    @Test
    void updatePartner_withUnknownId_throwsNotFound() {
        when(partnerRepository.findById(99L)).thenReturn(Optional.empty());

        assertThrows(DomainNotFoundException.class,
                () -> partnerService.updatePartner(99L, partnerRequest("CUST-0001", "C")));
    }

    @Test
    void deletePartner_whenReferencedByDocument_throwsBadRequest() {
        SysMdPartner partner = partner(1L, "CUST-0001", "示例客户甲");
        when(partnerRepository.findById(1L)).thenReturn(Optional.of(partner));
        when(checker.countReferences(anyString(), anyString(), eq(1L))).thenReturn(3L);

        assertThrows(DomainBadRequestException.class, () -> partnerService.deletePartner(1L));

        verify(partnerRepository, never()).delete(any(SysMdPartner.class));
    }

    @Test
    void deletePartner_whenDocumentTableMissing_deletesRecord() {
        SysMdPartner partner = partner(1L, "CUST-0001", "示例客户甲");
        when(partnerRepository.findById(1L)).thenReturn(Optional.of(partner));
        when(checker.countReferences(anyString(), anyString(), eq(1L))).thenReturn(0L);

        partnerService.deletePartner(1L);

        verify(partnerRepository).delete(partner);
    }

    @Test
    void createItem_persistsNewItem() {
        when(itemRepository.findByItemCode("ITEM-0001")).thenReturn(Optional.empty());
        when(itemRepository.save(any(SysMdItem.class))).thenAnswer(invocation -> invocation.getArgument(0));

        var response = itemService.createItem(new MasterDataItemRequest(
                "ITEM-0001", "示例商品A", "示例分类", "PCS", "标准装",
                new BigDecimal("99.00"), new BigDecimal("0.1300"), "6900000000001", null, null));

        assertThat(response.itemCode()).isEqualTo("ITEM-0001");
        assertThat(response.price()).isEqualByComparingTo(new BigDecimal("99.00"));
        assertThat(response.status()).isEqualTo("1");
    }

    @Test
    void deleteItem_whenReferencedByDocument_throwsBadRequest() {
        SysMdItem item = item(5L, "ITEM-0005");
        when(itemRepository.findById(5L)).thenReturn(Optional.of(item));
        when(checker.countReferences(anyString(), anyString(), eq(5L))).thenReturn(1L);

        assertThrows(DomainBadRequestException.class, () -> itemService.deleteItem(5L));

        verify(itemRepository, never()).delete(any(SysMdItem.class));
    }

    @Test
    void createWarehouse_persistsNewWarehouse() {
        when(warehouseRepository.findByWarehouseCode("MAIN")).thenReturn(Optional.empty());
        when(warehouseRepository.save(any(SysMdWarehouse.class))).thenAnswer(invocation -> invocation.getArgument(0));

        var response = warehouseService.createWarehouse(
                new MasterDataWarehouseRequest("MAIN", "主仓库", null, null, null, null, null));

        assertThat(response.warehouseCode()).isEqualTo("MAIN");
        assertThat(response.warehouseName()).isEqualTo("主仓库");
        assertThat(response.status()).isEqualTo("1");
    }

    @Test
    void deleteWarehouse_withoutReference_deletesRecord() {
        SysMdWarehouse warehouse = warehouse(3L, "MAIN");
        when(warehouseRepository.findById(3L)).thenReturn(Optional.of(warehouse));
        when(checker.countReferences(anyString(), anyString(), eq(3L))).thenReturn(0L);

        warehouseService.deleteWarehouse(3L);

        verify(warehouseRepository).delete(warehouse);
    }

    @Test
    void createUnit_persistsNewUnit() {
        when(unitRepository.findByUnitCode("PCS")).thenReturn(Optional.empty());
        when(unitRepository.save(any(SysMdUnit.class))).thenAnswer(invocation -> invocation.getArgument(0));

        var response = unitService.createUnit(new MasterDataUnitRequest("PCS", "个", null));

        assertThat(response.unitCode()).isEqualTo("PCS");
        assertThat(response.unitName()).isEqualTo("个");
        assertThat(response.status()).isEqualTo("1");
    }

    @Test
    void deleteUnit_withoutReference_deletesRecord() {
        SysMdUnit unit = unit(7L, "PCS");
        when(unitRepository.findById(7L)).thenReturn(Optional.of(unit));
        when(checker.countReferences(anyString(), anyString(), eq(7L))).thenReturn(0L);

        unitService.deleteUnit(7L);

        verify(unitRepository).delete(unit);
    }

    @Test
    void deleteUnit_whenUnitCodeReferencedByDocumentLine_throwsBadRequest() {
        SysMdUnit unit = unit(7L, "PCS");
        when(unitRepository.findById(7L)).thenReturn(Optional.of(unit));
        when(checker.countReferencesByCode(eq("sys_document_item"), eq("unit"), eq("PCS"))).thenReturn(2L);

        assertThrows(DomainBadRequestException.class, () -> unitService.deleteUnit(7L));

        verify(unitRepository, never()).delete(any(SysMdUnit.class));
    }

    @Test
    void createCurrency_persistsNewCurrency() {
        when(currencyRepository.findByCurrencyCode("CNY")).thenReturn(Optional.empty());
        when(currencyRepository.save(any(SysMdCurrency.class))).thenAnswer(invocation -> invocation.getArgument(0));

        var response = currencyService.createCurrency(
                new MasterDataCurrencyRequest("CNY", "人民币", "¥", BigDecimal.ONE, null));

        assertThat(response.currencyCode()).isEqualTo("CNY");
        assertThat(response.exchangeRate()).isEqualByComparingTo(BigDecimal.ONE);
        assertThat(response.status()).isEqualTo("1");
    }

    @Test
    void deleteCurrency_withoutReference_deletesRecord() {
        SysMdCurrency currency = currency(11L, "CNY");
        when(currencyRepository.findById(11L)).thenReturn(Optional.of(currency));
        when(checker.countReferences(anyString(), anyString(), eq(11L))).thenReturn(0L);

        currencyService.deleteCurrency(11L);

        verify(currencyRepository).delete(currency);
    }

    @Test
    void listPartnerOptions_returnsEnabledPartnersOnly() {
        SysMdPartner partner = partner(1L, "CUST-0001", "示例客户甲");
        when(partnerRepository.findOptions(eq("C"), eq("1"))).thenReturn(List.of(partner));

        var options = partnerService.listPartnerOptions("C", null);

        assertThat(options).hasSize(1);
        assertThat(options.get(0)).extracting("id", "partnerCode", "partnerName")
                .containsExactly(1L, "CUST-0001", "示例客户甲");
    }

    private MasterDataPartnerRequest partnerRequest(String code, String type) {
        return new MasterDataPartnerRequest(
                code, "示例客户甲", type, null, null, null, null, null, BigDecimal.ZERO, null, null);
    }

    private SysMdPartner partner(Long id, String code, String name) {
        SysMdPartner entity = new SysMdPartner(code, name, "C", null, null, null, null, null,
                BigDecimal.ZERO, "1", null);
        ReflectionTestUtils.setField(entity, "id", id);
        ReflectionTestUtils.setField(entity, "createdAt", Instant.parse("2026-12-04T09:00:00Z"));
        ReflectionTestUtils.setField(entity, "updatedAt", Instant.parse("2026-12-04T09:00:00Z"));
        return entity;
    }

    private SysMdItem item(Long id, String code) {
        SysMdItem entity = new SysMdItem(code, "示例商品A", "示例分类", "PCS", "标准装",
                BigDecimal.ZERO, BigDecimal.ZERO, null, "1", null);
        ReflectionTestUtils.setField(entity, "id", id);
        return entity;
    }

    private SysMdWarehouse warehouse(Long id, String code) {
        SysMdWarehouse entity = new SysMdWarehouse(code, "主仓库", null, null, null, "1", null);
        ReflectionTestUtils.setField(entity, "id", id);
        return entity;
    }

    private SysMdUnit unit(Long id, String code) {
        SysMdUnit entity = new SysMdUnit(code, "个", "1");
        ReflectionTestUtils.setField(entity, "id", id);
        return entity;
    }

    private SysMdCurrency currency(Long id, String code) {
        SysMdCurrency entity = new SysMdCurrency(code, "人民币", "¥", BigDecimal.ONE, "1");
        ReflectionTestUtils.setField(entity, "id", id);
        return entity;
    }
}
