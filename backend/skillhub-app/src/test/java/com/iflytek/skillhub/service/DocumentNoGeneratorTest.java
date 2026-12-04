package com.iflytek.skillhub.service;

import com.iflytek.skillhub.domain.document.SysDocumentRepository;
import com.iflytek.skillhub.domain.document.SysDocumentSequence;
import com.iflytek.skillhub.domain.document.SysDocumentSequenceRepository;
import com.iflytek.skillhub.domain.document.SysSequenceResetCycle;
import com.iflytek.skillhub.domain.shared.exception.DomainBadRequestException;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * Verifies the numbering rules of the generic document engine.
 */
class DocumentNoGeneratorTest {

    private static final Instant DEC_4 = Instant.parse("2026-12-04T10:00:00Z");
    private static final Instant DEC_5 = Instant.parse("2026-12-05T10:00:00Z");

    private final SysDocumentSequenceRepository sequenceRepository = mock(SysDocumentSequenceRepository.class);
    private final SysDocumentRepository documentRepository = mock(SysDocumentRepository.class);

    @Test
    void next_allocatesConsecutiveNumbers() {
        SysDocumentSequence sequence = sequence("PURCHASE_ORDER", "PO", "yyyyMMdd", 4, SysSequenceResetCycle.DAY);
        when(sequenceRepository.findByDocTypeForUpdate("PURCHASE_ORDER")).thenReturn(Optional.of(sequence));
        when(documentRepository.existsByDocNo(anyString())).thenReturn(false);

        DocumentNoGenerator generator = new DocumentNoGenerator(sequenceRepository, documentRepository,
                Clock.fixed(DEC_4, ZoneOffset.UTC));

        String first = generator.next("PURCHASE_ORDER");
        String second = generator.next("PURCHASE_ORDER");

        assertThat(first).isEqualTo("PO202612040001");
        assertThat(second).isEqualTo("PO202612040002");
        assertThat(first).isNotEqualTo(second);
    }

    @Test
    void next_resetsTheCounterWhenThePeriodChanges() {
        SysDocumentSequence sequence = sequence("PURCHASE_ORDER", "PO", "yyyyMMdd", 4, SysSequenceResetCycle.DAY);
        when(sequenceRepository.findByDocTypeForUpdate("PURCHASE_ORDER")).thenReturn(Optional.of(sequence));
        when(documentRepository.existsByDocNo(anyString())).thenReturn(false);

        new DocumentNoGenerator(sequenceRepository, documentRepository,
                Clock.fixed(DEC_4, ZoneOffset.UTC)).next("PURCHASE_ORDER");

        String nextDay = new DocumentNoGenerator(sequenceRepository, documentRepository,
                Clock.fixed(DEC_5, ZoneOffset.UTC)).next("PURCHASE_ORDER");

        assertThat(nextDay).isEqualTo("PO202612050001");
    }

    @Test
    void next_neverResetsTheCounterForTheNeverCycle() {
        SysDocumentSequence sequence = sequence("PURCHASE_ORDER", "PO", "yyyyMMdd", 4, SysSequenceResetCycle.NEVER);
        when(sequenceRepository.findByDocTypeForUpdate("PURCHASE_ORDER")).thenReturn(Optional.of(sequence));
        when(documentRepository.existsByDocNo(anyString())).thenReturn(false);

        new DocumentNoGenerator(sequenceRepository, documentRepository,
                Clock.fixed(DEC_4, ZoneOffset.UTC)).next("PURCHASE_ORDER");

        String nextDay = new DocumentNoGenerator(sequenceRepository, documentRepository,
                Clock.fixed(DEC_5, ZoneOffset.UTC)).next("PURCHASE_ORDER");

        assertThat(nextDay).isEqualTo("PO202612050002");
    }

    @Test
    void next_retriesWhenTheCandidateNumberIsAlreadyTaken() {
        SysDocumentSequence sequence = sequence("PURCHASE_ORDER", "PO", "yyyyMMdd", 4, SysSequenceResetCycle.DAY);
        when(sequenceRepository.findByDocTypeForUpdate("PURCHASE_ORDER")).thenReturn(Optional.of(sequence));
        when(documentRepository.existsByDocNo(anyString())).thenReturn(true, false);

        DocumentNoGenerator generator = new DocumentNoGenerator(sequenceRepository, documentRepository,
                Clock.fixed(DEC_4, ZoneOffset.UTC));

        assertThat(generator.next("PURCHASE_ORDER")).isEqualTo("PO202612040002");
    }

    @Test
    void next_withoutNumberingRuleFails() {
        when(sequenceRepository.findByDocTypeForUpdate("UNKNOWN")).thenReturn(Optional.empty());

        DocumentNoGenerator generator = new DocumentNoGenerator(sequenceRepository, documentRepository,
                Clock.fixed(DEC_4, ZoneOffset.UTC));

        assertThatThrownBy(() -> generator.next("UNKNOWN"))
                .isInstanceOf(DomainBadRequestException.class);
    }

    private SysDocumentSequence sequence(String docType,
                                         String prefix,
                                         String dateFormat,
                                         int seqLength,
                                         SysSequenceResetCycle cycle) {
        return new SysDocumentSequence(docType, prefix, dateFormat, seqLength, cycle);
    }
}
