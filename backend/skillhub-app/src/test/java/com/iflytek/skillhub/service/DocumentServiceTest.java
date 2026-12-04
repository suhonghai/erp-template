package com.iflytek.skillhub.service;

import com.iflytek.skillhub.domain.document.SysDocument;
import com.iflytek.skillhub.domain.document.SysDocumentAction;
import com.iflytek.skillhub.domain.document.SysDocumentItem;
import com.iflytek.skillhub.domain.document.SysDocumentItemRepository;
import com.iflytek.skillhub.domain.document.SysDocumentLog;
import com.iflytek.skillhub.domain.document.SysDocumentLogRepository;
import com.iflytek.skillhub.domain.document.SysDocumentRepository;
import com.iflytek.skillhub.domain.document.SysDocumentStatus;
import com.iflytek.skillhub.domain.shared.exception.DomainBadRequestException;
import com.iflytek.skillhub.domain.shared.exception.DomainNotFoundException;
import com.iflytek.skillhub.dto.DocumentItemRequest;
import com.iflytek.skillhub.dto.DocumentRequest;
import com.iflytek.skillhub.dto.DocumentResponse;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.context.MessageSource;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Verifies the generic document engine: numbering hand-off, money rules, the
 * lifecycle state machine, the draft-only rule and the ledger.
 */
class DocumentServiceTest {

    private static final Instant FIXED_NOW = Instant.parse("2026-12-04T10:00:00Z");
    private static final LocalDate DOC_DATE = LocalDate.of(2026, 12, 4);

    private final SysDocumentRepository documentRepository = mock(SysDocumentRepository.class);
    private final SysDocumentItemRepository itemRepository = mock(SysDocumentItemRepository.class);
    private final SysDocumentLogRepository logRepository = mock(SysDocumentLogRepository.class);
    private final DocumentNoGenerator documentNoGenerator = mock(DocumentNoGenerator.class);
    private final MessageSource messageSource = mock(MessageSource.class);

    private final DocumentService service = new DocumentService(
            documentRepository,
            itemRepository,
            logRepository,
            documentNoGenerator,
            messageSource,
            Clock.fixed(FIXED_NOW, ZoneOffset.UTC));

    @Test
    void createDocument_generatesNumberComputesAmountsAndWritesTheLedger() {
        when(documentNoGenerator.next("PURCHASE_ORDER")).thenReturn("PO202612040001");
        when(documentRepository.save(any(SysDocument.class))).thenAnswer(invocation -> {
            SysDocument saved = invocation.getArgument(0);
            ReflectionTestUtils.setField(saved, "id", 7L);
            return saved;
        });

        DocumentResponse response = service.createDocument(request(), "u-1", "Alice");

        assertThat(response.id()).isEqualTo(7L);
        assertThat(response.docNo()).isEqualTo("PO202612040001");
        assertThat(response.docType()).isEqualTo("PURCHASE_ORDER");
        assertThat(response.status()).isEqualTo("DRAFT");
        assertThat(response.totalAmount()).isEqualByComparingTo("25.00");
        assertThat(response.taxAmount()).isEqualByComparingTo("3.25");
        assertThat(response.createdBy()).isEqualTo("u-1");

        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<SysDocumentItem>> itemCaptor = ArgumentCaptor.forClass(List.class);
        verify(itemRepository).saveAllItems(itemCaptor.capture());
        SysDocumentItem firstLine = itemCaptor.getValue().get(0);
        assertThat(firstLine.getAmount()).isEqualByComparingTo("25.00");
        assertThat(firstLine.getDocumentId()).isEqualTo(7L);
        assertThat(firstLine.getLineNo()).isEqualTo(1);
        assertThat(firstLine.getQty()).isEqualByComparingTo("2.500");
        assertThat(firstLine.getDiscount()).isEqualByComparingTo("1.0000");

        ArgumentCaptor<SysDocumentLog> entry = ArgumentCaptor.forClass(SysDocumentLog.class);
        verify(logRepository).save(entry.capture());
        assertThat(entry.getValue().getAction()).isEqualTo(SysDocumentAction.CREATE);
        assertThat(entry.getValue().getToStatus()).isEqualTo(SysDocumentStatus.DRAFT);
        assertThat(entry.getValue().getOperatorName()).isEqualTo("Alice");
    }

    @Test
    void createDocument_withoutLineItemsIsRejected() {
        DocumentRequest empty = new DocumentRequest("PURCHASE_ORDER", DOC_DATE, 3L, "ACME", List.of(), "remark");

        assertThrows(DomainBadRequestException.class, () -> service.createDocument(empty, "u-1", "Alice"));
        verify(documentNoGenerator, never()).next(anyString());
    }

    @Test
    void submit_movesADraftToSubmittedAndWritesTheLedger() {
        SysDocument document = document(SysDocumentStatus.DRAFT);
        when(documentRepository.findById(7L)).thenReturn(Optional.of(document));
        when(documentRepository.save(document)).thenReturn(document);

        DocumentResponse response = service.submit(7L, "u-1", "Alice");

        assertThat(response.status()).isEqualTo("SUBMITTED");

        ArgumentCaptor<SysDocumentLog> entry = ArgumentCaptor.forClass(SysDocumentLog.class);
        verify(logRepository).save(entry.capture());
        assertThat(entry.getValue().getAction()).isEqualTo(SysDocumentAction.SUBMIT);
        assertThat(entry.getValue().getFromStatus()).isEqualTo(SysDocumentStatus.DRAFT);
        assertThat(entry.getValue().getToStatus()).isEqualTo(SysDocumentStatus.SUBMITTED);
    }

    @Test
    void approve_afterSubmitMovesTheDocumentToApproved() {
        SysDocument document = document(SysDocumentStatus.SUBMITTED);
        when(documentRepository.findById(7L)).thenReturn(Optional.of(document));
        when(documentRepository.save(document)).thenReturn(document);

        DocumentResponse response = service.approve(7L, "ok", "u-1", "Alice");

        assertThat(response.status()).isEqualTo("APPROVED");
    }

    @Test
    void approve_fromApprovingMovesTheDocumentToApproved() {
        SysDocument document = document(SysDocumentStatus.APPROVING);
        when(documentRepository.findById(7L)).thenReturn(Optional.of(document));
        when(documentRepository.save(document)).thenReturn(document);

        assertThat(service.approve(7L, null, "u-1", "Alice").status()).isEqualTo("APPROVED");
    }

    @Test
    void reject_sendsAnApprovingDocumentBackToDraft() {
        SysDocument document = document(SysDocumentStatus.APPROVING);
        when(documentRepository.findById(7L)).thenReturn(Optional.of(document));
        when(documentRepository.save(document)).thenReturn(document);

        DocumentResponse response = service.reject(7L, "missing invoice", "u-1", "Alice");

        assertThat(response.status()).isEqualTo("DRAFT");

        ArgumentCaptor<SysDocumentLog> entry = ArgumentCaptor.forClass(SysDocumentLog.class);
        verify(logRepository).save(entry.capture());
        assertThat(entry.getValue().getAction()).isEqualTo(SysDocumentAction.REJECT);
        assertThat(entry.getValue().getRemark()).isEqualTo("missing invoice");
    }

    @Test
    void approve_onADraftIsAnIllegalTransition() {
        SysDocument document = document(SysDocumentStatus.DRAFT);
        when(documentRepository.findById(7L)).thenReturn(Optional.of(document));

        assertThrows(DomainBadRequestException.class, () -> service.approve(7L, null, "u-1", "Alice"));
        verify(logRepository, never()).save(any(SysDocumentLog.class));
    }

    @Test
    void void_afterApprovalIsAllowedButVoidingTwiceIsNot() {
        SysDocument document = document(SysDocumentStatus.APPROVED);
        when(documentRepository.findById(7L)).thenReturn(Optional.of(document));
        when(documentRepository.save(document)).thenReturn(document);

        assertThat(service.voidDocument(7L, "cancelled", "u-1", "Alice").status()).isEqualTo("VOIDED");
        assertThrows(DomainBadRequestException.class,
                () -> service.voidDocument(7L, "again", "u-1", "Alice"));
    }

    @Test
    void updateDocument_onlyWorksOnDrafts() {
        SysDocument submitted = document(SysDocumentStatus.SUBMITTED);
        when(documentRepository.findById(7L)).thenReturn(Optional.of(submitted));

        assertThrows(DomainBadRequestException.class,
                () -> service.updateDocument(7L, request(), "u-1", "Alice"));
        verify(documentRepository, never()).save(any(SysDocument.class));
    }

    @Test
    void deleteDocument_onlyWorksOnDrafts() {
        SysDocument submitted = document(SysDocumentStatus.SUBMITTED);
        when(documentRepository.findById(7L)).thenReturn(Optional.of(submitted));

        assertThrows(DomainBadRequestException.class, () -> service.deleteDocument(7L, "u-1", "Alice"));
        verify(documentRepository, never()).delete(any(SysDocument.class));
    }

    @Test
    void deleteDocument_removesTheDraftWithItsLinesAndLedger() {
        SysDocument draft = document(SysDocumentStatus.DRAFT);
        when(documentRepository.findById(7L)).thenReturn(Optional.of(draft));

        service.deleteDocument(7L, "u-1", "Alice");

        verify(itemRepository).deleteByDocumentId(7L);
        verify(logRepository).deleteByDocumentId(7L);
        verify(documentRepository).delete(draft);
    }

    @Test
    void getDocument_withUnknownIdIsNotFound() {
        when(documentRepository.findById(99L)).thenReturn(Optional.empty());

        assertThrows(DomainNotFoundException.class, () -> service.getDocument(99L));
    }

    @Test
    void listDocuments_rejectsAnUnknownStatusFilter() {
        assertThrows(DomainBadRequestException.class,
                () -> service.listDocuments(null, "NOT_A_STATUS", null, 0, 20));
    }

    private DocumentRequest request() {
        return new DocumentRequest(
                "PURCHASE_ORDER",
                DOC_DATE,
                3L,
                "ACME",
                List.of(new DocumentItemRequest(
                        null,
                        100L,
                        "SKU-1",
                        "Widget",
                        "PCS",
                        new BigDecimal("2.5"),
                        new BigDecimal("10.00"),
                        new BigDecimal("0.13"),
                        null,
                        "first line")),
                "please deliver fast");
    }

    private SysDocument document(SysDocumentStatus status) {
        SysDocument document = new SysDocument("PURCHASE_ORDER", "PO202612040001", DOC_DATE);
        document.setStatus(status);
        document.setTotalAmount(new BigDecimal("25.00"));
        document.setTaxAmount(new BigDecimal("3.25"));
        ReflectionTestUtils.setField(document, "id", 7L);
        ReflectionTestUtils.setField(document, "createdAt", FIXED_NOW);
        ReflectionTestUtils.setField(document, "updatedAt", FIXED_NOW);
        return document;
    }
}
