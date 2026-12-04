package com.iflytek.skillhub.service;

import com.iflytek.skillhub.domain.document.SysDocumentRepository;
import com.iflytek.skillhub.domain.document.SysDocumentSequence;
import com.iflytek.skillhub.domain.document.SysDocumentSequenceRepository;
import com.iflytek.skillhub.domain.document.SysSequenceResetCycle;
import com.iflytek.skillhub.domain.shared.exception.DomainBadRequestException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/**
 * Allocates the business number of a document, for example {@code
 * PO202612040001}.
 *
 * <p>Concurrency safety: the numbering rule row is locked with {@code SELECT
 * ... FOR UPDATE}, so two concurrent allocations of the same document type are
 * serialized by the database. The candidate number is additionally verified to
 * be unused before it is handed out; on a collision the generator retries with
 * the next sequence value (at most {@value #MAX_ATTEMPTS} attempts).
 */
@Service
public class DocumentNoGenerator {

    /** Maximum number of attempts before giving up on a unique number. */
    public static final int MAX_ATTEMPTS = 3;

    private static final int DEFAULT_SEQ_LENGTH = 4;

    private final SysDocumentSequenceRepository sequenceRepository;
    private final SysDocumentRepository documentRepository;
    private final Clock clock;

    public DocumentNoGenerator(SysDocumentSequenceRepository sequenceRepository,
                               SysDocumentRepository documentRepository,
                               Clock clock) {
        this.sequenceRepository = sequenceRepository;
        this.documentRepository = documentRepository;
        this.clock = clock;
    }

    /**
     * Allocates the next unused document number of the given document type.
     *
     * @throws DomainBadRequestException when the document type has no
     *                                   numbering rule, or when no unique
     *                                   number could be allocated
     */
    @Transactional
    public String next(String docType) {
        String type = docType == null ? "" : docType.trim();
        for (int attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
            SysDocumentSequence sequence = sequenceRepository.findByDocTypeForUpdate(type)
                    .orElseThrow(() -> new DomainBadRequestException(
                            "document.error.sequence.notFound", type));

            LocalDate today = LocalDate.now(clock);
            String period = period(sequence.getResetCycle(), today);
            long value = shouldReset(sequence, period) ? 1L : sequence.getCurrentSeq() + 1L;

            sequence.setCurrentSeq(value);
            sequence.setLastPeriod(period);

            String candidate = format(sequence, today, value);
            if (!existsDocument(candidate)) {
                sequenceRepository.save(sequence);
                return candidate;
            }
        }
        throw new DomainBadRequestException("document.error.sequence.conflict", type);
    }

    /**
     * Tells whether the counter has to restart because the reset period
     * changed since the last allocation.
     */
    private boolean shouldReset(SysDocumentSequence sequence, String period) {
        if (sequence.getResetCycle() == SysSequenceResetCycle.NEVER) {
            return false;
        }
        String lastPeriod = sequence.getLastPeriod();
        return lastPeriod != null && !lastPeriod.equals(period);
    }

    /**
     * Builds the period bucket the counter belongs to.
     */
    private String period(SysSequenceResetCycle cycle, LocalDate date) {
        SysSequenceResetCycle effective = cycle == null ? SysSequenceResetCycle.DAY : cycle;
        return switch (effective) {
            case DAY -> date.format(DateTimeFormatter.ofPattern("yyyyMMdd", Locale.ROOT));
            case MONTH -> date.format(DateTimeFormatter.ofPattern("yyyyMM", Locale.ROOT));
            case YEAR -> date.format(DateTimeFormatter.ofPattern("yyyy", Locale.ROOT));
            case NEVER -> "";
        };
    }

    /**
     * Renders {@code prefix + datePart + zero padded sequence}.
     */
    private String format(SysDocumentSequence sequence, LocalDate date, long value) {
        StringBuilder builder = new StringBuilder();
        if (sequence.getPrefix() != null) {
            builder.append(sequence.getPrefix());
        }
        String dateFormat = sequence.getDateFormat();
        if (dateFormat != null && !dateFormat.isBlank()) {
            builder.append(date.format(DateTimeFormatter.ofPattern(dateFormat, Locale.ROOT)));
        }
        int length = sequence.getSeqLength() > 0 ? sequence.getSeqLength() : DEFAULT_SEQ_LENGTH;
        builder.append(String.format(Locale.ROOT, "%0" + length + "d", value));
        return builder.toString();
    }

    private boolean existsDocument(String docNo) {
        return documentRepository.existsByDocNo(docNo);
    }
}
