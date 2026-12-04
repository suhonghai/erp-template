package com.iflytek.skillhub.service;

import com.iflytek.skillhub.domain.document.SysDocumentSequence;
import com.iflytek.skillhub.domain.document.SysDocumentSequenceRepository;
import com.iflytek.skillhub.domain.document.SysSequenceResetCycle;
import com.iflytek.skillhub.domain.shared.exception.DomainBadRequestException;
import com.iflytek.skillhub.domain.shared.exception.DomainNotFoundException;
import com.iflytek.skillhub.dto.DocumentSequenceRequest;
import com.iflytek.skillhub.dto.DocumentSequenceResponse;
import com.iflytek.skillhub.dto.PageResponse;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.Clock;
import java.util.List;

/**
 * Application service managing the numbering rules of the document engine.
 */
@Service
public class DocumentSequenceService {

    private static final int MAX_PAGE_SIZE = 200;
    private static final int DEFAULT_SEQ_LENGTH = 4;
    private static final String DEFAULT_DATE_FORMAT = "yyyyMMdd";
    private static final int MAX_SEQ_LENGTH = 12;

    private final SysDocumentSequenceRepository sequenceRepository;
    private final Clock clock;

    public DocumentSequenceService(SysDocumentSequenceRepository sequenceRepository, Clock clock) {
        this.sequenceRepository = sequenceRepository;
        this.clock = clock;
    }

    /**
     * Lists the numbering rules.
     */
    @Transactional(readOnly = true)
    public PageResponse<DocumentSequenceResponse> listSequences(int page, int size) {
        Pageable pageable = PageRequest.of(
                Math.max(page, 0),
                Math.min(Math.max(size, 1), MAX_PAGE_SIZE),
                Sort.by(Sort.Direction.ASC, "docType"));
        Page<SysDocumentSequence> result = sequenceRepository.findPage(pageable);
        List<DocumentSequenceResponse> items = result.getContent().stream()
                .map(this::toResponse)
                .toList();
        return new PageResponse<>(items, result.getTotalElements(), result.getNumber(), result.getSize());
    }

    /**
     * Creates a numbering rule.
     */
    @Transactional
    public DocumentSequenceResponse createSequence(DocumentSequenceRequest request) {
        String docType = request.docType() == null ? "" : request.docType().trim();
        if (!StringUtils.hasText(docType)) {
            throw new DomainBadRequestException("document.error.docType.invalid", docType);
        }
        if (sequenceRepository.findByDocType(docType).isPresent()) {
            throw new DomainBadRequestException("document.error.sequence.duplicate", docType);
        }
        SysDocumentSequence sequence = new SysDocumentSequence(
                docType,
                request.prefix() == null ? "" : request.prefix().trim(),
                resolveDateFormat(request.dateFormat()),
                resolveSeqLength(request.seqLength()),
                resolveResetCycle(request.resetCycle()));
        sequence.setCreatedAt(clock.instant());
        sequence.setUpdatedAt(clock.instant());
        return toResponse(sequenceRepository.save(sequence));
    }

    /**
     * Amends a numbering rule. The allocated counter is never reset by an
     * amendment, otherwise numbers could be handed out twice.
     */
    @Transactional
    public DocumentSequenceResponse updateSequence(Long id, DocumentSequenceRequest request) {
        SysDocumentSequence sequence = loadSequence(id);
        String docType = StringUtils.hasText(request.docType())
                ? request.docType().trim()
                : sequence.getDocType();
        if (!docType.equals(sequence.getDocType())
                && sequenceRepository.findByDocType(docType).isPresent()) {
            throw new DomainBadRequestException("document.error.sequence.duplicate", docType);
        }
        sequence.setDocType(docType);
        sequence.setPrefix(request.prefix() == null ? sequence.getPrefix() : request.prefix().trim());
        if (StringUtils.hasText(request.dateFormat())) {
            sequence.setDateFormat(request.dateFormat().trim());
        }
        if (request.seqLength() != null) {
            sequence.setSeqLength(resolveSeqLength(request.seqLength()));
        }
        if (StringUtils.hasText(request.resetCycle())) {
            sequence.setResetCycle(resolveResetCycle(request.resetCycle()));
        }
        sequence.setUpdatedAt(clock.instant());
        return toResponse(sequenceRepository.save(sequence));
    }

    /**
     * Deletes a numbering rule.
     */
    @Transactional
    public void deleteSequence(Long id) {
        sequenceRepository.delete(loadSequence(id));
    }

    private SysDocumentSequence loadSequence(Long id) {
        return sequenceRepository.findById(id)
                .orElseThrow(() -> new DomainNotFoundException("document.error.sequence.notFound", id));
    }

    private String resolveDateFormat(String dateFormat) {
        return StringUtils.hasText(dateFormat) ? dateFormat.trim() : DEFAULT_DATE_FORMAT;
    }

    private int resolveSeqLength(Integer seqLength) {
        int length = seqLength == null ? DEFAULT_SEQ_LENGTH : seqLength;
        if (length < 1 || length > MAX_SEQ_LENGTH) {
            throw new DomainBadRequestException("document.error.seqLength.invalid", length);
        }
        return length;
    }

    private SysSequenceResetCycle resolveResetCycle(String resetCycle) {
        if (!StringUtils.hasText(resetCycle)) {
            return SysSequenceResetCycle.DAY;
        }
        SysSequenceResetCycle parsed = SysSequenceResetCycle.fromName(resetCycle);
        if (parsed == null) {
            throw new DomainBadRequestException("document.error.resetCycle.invalid", resetCycle.trim());
        }
        return parsed;
    }

    private DocumentSequenceResponse toResponse(SysDocumentSequence sequence) {
        return new DocumentSequenceResponse(
                sequence.getId(),
                sequence.getDocType(),
                sequence.getPrefix(),
                sequence.getDateFormat(),
                sequence.getSeqLength(),
                sequence.getResetCycle() == null ? null : sequence.getResetCycle().name(),
                sequence.getCurrentSeq(),
                sequence.getCreatedAt(),
                sequence.getUpdatedAt());
    }
}
