package com.iflytek.skillhub.service;

import com.iflytek.skillhub.domain.document.DocumentAmountCalculator;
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
import com.iflytek.skillhub.dto.DocumentItemResponse;
import com.iflytek.skillhub.dto.DocumentLogResponse;
import com.iflytek.skillhub.dto.DocumentRequest;
import com.iflytek.skillhub.dto.DocumentResponse;
import com.iflytek.skillhub.dto.PageResponse;
import org.springframework.context.MessageSource;
import org.springframework.context.i18n.LocaleContextHolder;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

/**
 * Application service of the generic document engine.
 *
 * <p>The service owns three responsibilities that no caller is allowed to
 * bypass:
 * <ul>
 *   <li>the lifecycle state machine (status changes always go through
 *       {@link #changeStatus(Long, SysDocumentStatus, SysDocumentAction,
 *       String, String, String)}),</li>
 *   <li>the money rules (amounts are computed in the domain layer, never in
 *       SQL),</li>
 *   <li>the ledger (every business action appends one entry).</li>
 * </ul>
 */
@Service
public class DocumentService {

    private static final int MAX_PAGE_SIZE = 200;

    private final SysDocumentRepository documentRepository;
    private final SysDocumentItemRepository itemRepository;
    private final SysDocumentLogRepository logRepository;
    private final DocumentNoGenerator documentNoGenerator;
    private final MessageSource messageSource;
    private final Clock clock;

    public DocumentService(SysDocumentRepository documentRepository,
                           SysDocumentItemRepository itemRepository,
                           SysDocumentLogRepository logRepository,
                           DocumentNoGenerator documentNoGenerator,
                           MessageSource messageSource,
                           Clock clock) {
        this.documentRepository = documentRepository;
        this.itemRepository = itemRepository;
        this.logRepository = logRepository;
        this.documentNoGenerator = documentNoGenerator;
        this.messageSource = messageSource;
        this.clock = clock;
    }

    /**
     * Lists documents filtered by type, status and free text.
     */
    @Transactional(readOnly = true)
    public PageResponse<DocumentResponse> listDocuments(String docType,
                                                        String status,
                                                        String search,
                                                        int page,
                                                        int size) {
        SysDocumentStatus statusFilter = parseStatus(status);
        Pageable pageable = PageRequest.of(
                Math.max(page, 0),
                Math.min(Math.max(size, 1), MAX_PAGE_SIZE),
                Sort.by(Sort.Direction.DESC, "id"));
        Page<SysDocument> result = documentRepository.search(docType, statusFilter, search, pageable);
        List<DocumentResponse> items = result.getContent().stream()
                .map(this::toResponse)
                .toList();
        return new PageResponse<>(items, result.getTotalElements(), result.getNumber(), result.getSize());
    }

    /**
     * Returns a single document header.
     */
    @Transactional(readOnly = true)
    public DocumentResponse getDocument(Long id) {
        return toResponse(loadDocument(id));
    }

    /**
     * Returns the line items of a document, ordered by line number.
     */
    @Transactional(readOnly = true)
    public List<DocumentItemResponse> listItems(Long id) {
        loadDocument(id);
        return itemRepository.findByDocumentId(id).stream()
                .map(this::toItemResponse)
                .toList();
    }

    /**
     * Returns the ledger of a document, oldest entry first.
     */
    @Transactional(readOnly = true)
    public List<DocumentLogResponse> listLogs(Long id) {
        loadDocument(id);
        return logRepository.findByDocumentId(id).stream()
                .map(this::toLogResponse)
                .toList();
    }

    /**
     * Creates a draft document: allocates the business number, computes the
     * amounts and writes the {@code CREATE} ledger entry.
     */
    @Transactional
    public DocumentResponse createDocument(DocumentRequest request, String operatorId, String operatorName) {
        String docType = request.docType() == null ? "" : request.docType().trim();
        if (!StringUtils.hasText(docType)) {
            throw new DomainBadRequestException("document.error.docType.invalid", docType);
        }
        LocalDate docDate = request.docDate() == null ? LocalDate.now(clock) : request.docDate();

        PreparedItems prepared = prepareItems(request.items());
        String docNo = documentNoGenerator.next(docType);

        SysDocument document = new SysDocument(docType, docNo, docDate);
        document.setPartnerId(request.partnerId());
        document.setPartnerName(request.partnerName());
        document.setTotalAmount(prepared.totals().totalAmount());
        document.setTaxAmount(prepared.totals().taxAmount());
        document.setStatus(SysDocumentStatus.DRAFT);
        document.setRemark(request.remark());
        document.setCreatedBy(operatorId);
        document.setCreatedAt(clock.instant());
        document.setUpdatedAt(clock.instant());

        SysDocument saved = documentRepository.save(document);
        persistItems(saved.getId(), prepared);
        writeLog(saved.getId(), SysDocumentAction.CREATE, null, SysDocumentStatus.DRAFT,
                operatorId, operatorName, request.remark());
        return toResponse(saved);
    }

    /**
     * Amends a draft document. Only drafts may be edited.
     */
    @Transactional
    public DocumentResponse updateDocument(Long id,
                                           DocumentRequest request,
                                           String operatorId,
                                           String operatorName) {
        SysDocument document = loadDocument(id);
        requireDraft(document);

        PreparedItems prepared = prepareItems(request.items());
        String docType = StringUtils.hasText(request.docType())
                ? request.docType().trim()
                : document.getDocType();

        document.setDocType(docType);
        document.setDocDate(request.docDate() == null ? document.getDocDate() : request.docDate());
        document.setPartnerId(request.partnerId());
        document.setPartnerName(request.partnerName());
        document.setTotalAmount(prepared.totals().totalAmount());
        document.setTaxAmount(prepared.totals().taxAmount());
        document.setRemark(request.remark());
        document.setUpdatedAt(clock.instant());

        SysDocument saved = documentRepository.save(document);
        itemRepository.deleteByDocumentId(id);
        persistItems(id, prepared);
        writeLog(id, SysDocumentAction.AMEND, document.getStatus(), document.getStatus(),
                operatorId, operatorName, request.remark());
        return toResponse(saved);
    }

    /**
     * Deletes a draft document together with its lines and ledger entries.
     * Only drafts may be deleted.
     */
    @Transactional
    public void deleteDocument(Long id, String operatorId, String operatorName) {
        SysDocument document = loadDocument(id);
        requireDraft(document);
        itemRepository.deleteByDocumentId(id);
        logRepository.deleteByDocumentId(id);
        documentRepository.delete(document);
    }

    /**
     * Moves a document to another status. This is the only place where the
     * status of a document may change.
     *
     * @throws DomainBadRequestException when the transition is not allowed
     */
    @Transactional
    public DocumentResponse changeStatus(Long id,
                                         SysDocumentStatus target,
                                         SysDocumentAction action,
                                         String remark,
                                         String operatorId,
                                         String operatorName) {
        SysDocument document = loadDocument(id);
        SysDocumentStatus current = document.getStatus();
        if (target == null) {
            throw new DomainBadRequestException("document.error.status.invalid",
                    current == null ? "null" : current.name(), "null");
        }
        if (current == null || !current.canTransitionTo(target)) {
            throw new DomainBadRequestException("document.error.status.invalid",
                    current == null ? "null" : current.name(), target.name());
        }
        document.setStatus(target);
        document.setUpdatedAt(clock.instant());
        SysDocument saved = documentRepository.save(document);
        writeLog(id, action, current, target, operatorId, operatorName, remark);
        return toResponse(saved);
    }

    /**
     * Submits a draft for review.
     */
    @Transactional
    public DocumentResponse submit(Long id, String operatorId, String operatorName) {
        return changeStatus(id, SysDocumentStatus.SUBMITTED, SysDocumentAction.SUBMIT,
                null, operatorId, operatorName);
    }

    /**
     * Picks a submitted document up for review.
     */
    @Transactional
    public DocumentResponse startReview(Long id, String operatorId, String operatorName) {
        return changeStatus(id, SysDocumentStatus.APPROVING, SysDocumentAction.START_REVIEW,
                null, operatorId, operatorName);
    }

    /**
     * Approves a submitted or under-review document.
     */
    @Transactional
    public DocumentResponse approve(Long id, String remark, String operatorId, String operatorName) {
        return changeStatus(id, SysDocumentStatus.APPROVED, SysDocumentAction.APPROVE,
                remark, operatorId, operatorName);
    }

    /**
     * Rejects a document and sends it back to draft.
     */
    @Transactional
    public DocumentResponse reject(Long id, String remark, String operatorId, String operatorName) {
        return changeStatus(id, SysDocumentStatus.DRAFT, SysDocumentAction.REJECT,
                remark, operatorId, operatorName);
    }

    /**
     * Makes an approved document effective.
     */
    @Transactional
    public DocumentResponse makeEffective(Long id, String remark, String operatorId, String operatorName) {
        return changeStatus(id, SysDocumentStatus.EFFECTIVE, SysDocumentAction.EFFECTIVE,
                remark, operatorId, operatorName);
    }

    /**
     * Voids an approved or effective document.
     */
    @Transactional
    public DocumentResponse voidDocument(Long id, String remark, String operatorId, String operatorName) {
        return changeStatus(id, SysDocumentStatus.VOIDED, SysDocumentAction.VOID,
                remark, operatorId, operatorName);
    }

    private SysDocument loadDocument(Long id) {
        return documentRepository.findById(id)
                .orElseThrow(() -> new DomainNotFoundException("document.error.notFound", id));
    }

    private void requireDraft(SysDocument document) {
        SysDocumentStatus status = document.getStatus();
        if (status == null || !status.isEditable()) {
            throw new DomainBadRequestException("document.error.notDraft",
                    document.getDocNo() == null ? String.valueOf(document.getId()) : document.getDocNo());
        }
    }

    /**
     * Parses the requested status filter, rejecting unknown values.
     */
    private SysDocumentStatus parseStatus(String status) {
        if (!StringUtils.hasText(status)) {
            return null;
        }
        SysDocumentStatus parsed = SysDocumentStatus.fromName(status);
        if (parsed == null) {
            throw new DomainBadRequestException("document.error.status.invalid", status.trim(), "*");
        }
        return parsed;
    }

    /**
     * Computes the line items and the document totals of a request.
     */
    private PreparedItems prepareItems(List<DocumentItemRequest> requests) {
        if (requests == null || requests.isEmpty()) {
            throw new DomainBadRequestException("document.error.items.empty");
        }
        List<SysDocumentItem> items = new ArrayList<>();
        List<DocumentAmountCalculator.LineAmount> computed = new ArrayList<>();
        int index = 0;
        for (DocumentItemRequest request : requests) {
            index++;
            int lineNo = request.lineNo() != null && request.lineNo() > 0 ? request.lineNo() : index;
            BigDecimal qty = DocumentAmountCalculator.qty(request.qty());
            BigDecimal price = DocumentAmountCalculator.price(request.price());
            BigDecimal taxRate = DocumentAmountCalculator.taxRate(request.taxRate());
            BigDecimal discount = DocumentAmountCalculator.discount(request.discount());

            DocumentAmountCalculator.LineAmount lineAmount =
                    DocumentAmountCalculator.calculateLine(qty, price, taxRate, discount);

            SysDocumentItem item = new SysDocumentItem(null, lineNo);
            item.setItemId(request.itemId());
            item.setItemCode(request.itemCode());
            item.setItemName(request.itemName());
            item.setUnit(request.unit());
            item.setQty(qty);
            item.setPrice(price);
            item.setTaxRate(taxRate);
            item.setDiscount(discount);
            item.setAmount(lineAmount.amount());
            item.setRemark(request.remark());
            items.add(item);
            computed.add(lineAmount);
        }
        return new PreparedItems(items, DocumentAmountCalculator.total(computed));
    }

    private void persistItems(Long documentId, PreparedItems prepared) {
        for (SysDocumentItem item : prepared.items()) {
            item.setDocumentId(documentId);
        }
        itemRepository.saveAllItems(prepared.items());
    }

    private void writeLog(Long documentId,
                          SysDocumentAction action,
                          SysDocumentStatus fromStatus,
                          SysDocumentStatus toStatus,
                          String operatorId,
                          String operatorName,
                          String remark) {
        SysDocumentLog entry = new SysDocumentLog(documentId, action, fromStatus, toStatus,
                operatorId, operatorName, remark, clock.instant());
        logRepository.save(entry);
    }

    private DocumentResponse toResponse(SysDocument document) {
        SysDocumentStatus status = document.getStatus();
        return new DocumentResponse(
                document.getId(),
                document.getDocType(),
                document.getDocNo(),
                document.getDocDate(),
                document.getPartnerId(),
                document.getPartnerName(),
                document.getTotalAmount(),
                document.getTaxAmount(),
                status == null ? null : status.name(),
                statusText(status),
                document.getRemark(),
                document.getCreatedBy(),
                document.getCreatedAt(),
                document.getUpdatedAt());
    }

    private DocumentItemResponse toItemResponse(SysDocumentItem item) {
        return new DocumentItemResponse(
                item.getId(),
                item.getLineNo(),
                item.getItemId(),
                item.getItemCode(),
                item.getItemName(),
                item.getUnit(),
                item.getQty(),
                item.getPrice(),
                item.getTaxRate(),
                item.getDiscount(),
                item.getAmount(),
                item.getRemark());
    }

    private DocumentLogResponse toLogResponse(SysDocumentLog entry) {
        return new DocumentLogResponse(
                entry.getId(),
                entry.getAction() == null ? null : entry.getAction().name(),
                entry.getFromStatus() == null ? null : entry.getFromStatus().name(),
                entry.getToStatus() == null ? null : entry.getToStatus().name(),
                entry.getOperatorName(),
                entry.getRemark(),
                entry.getOperatedAt());
    }

    /**
     * Resolves the localized label of a status.
     */
    private String statusText(SysDocumentStatus status) {
        if (status == null) {
            return null;
        }
        return messageSource.getMessage("document.status." + status.name(), null, status.name(),
                LocaleContextHolder.getLocale());
    }

    /**
     * Line items prepared for a document together with their totals.
     */
    private record PreparedItems(List<SysDocumentItem> items,
                                 DocumentAmountCalculator.DocumentAmount totals) {
    }
}
