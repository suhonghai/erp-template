package com.iflytek.skillhub.service;

import com.iflytek.skillhub.domain.document.DocumentAmountCalculator;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Verifies the money rules of the generic document engine.
 */
class DocumentAmountCalculatorTest {

    @Test
    void lineAmount_multipliesQuantityPriceAndDiscount() {
        BigDecimal amount = DocumentAmountCalculator.lineAmount(
                new BigDecimal("2.5"), new BigDecimal("10.00"), new BigDecimal("0.9"));

        assertThat(amount).isEqualByComparingTo("22.50");
        assertThat(amount.scale()).isEqualTo(2);
    }

    @Test
    void lineAmount_roundsHalfUpToTwoDecimals() {
        // 3 × 3.335 = 10.005 -> 10.01 (HALF_UP, not HALF_EVEN)
        BigDecimal amount = DocumentAmountCalculator.lineAmount(
                new BigDecimal("3"), new BigDecimal("3.335"), BigDecimal.ONE);

        assertThat(amount).isEqualByComparingTo("10.01");
    }

    @Test
    void lineAmount_defaultsMissingDiscountToOne() {
        BigDecimal amount = DocumentAmountCalculator.lineAmount(
                new BigDecimal("4"), new BigDecimal("2.50"), null);

        assertThat(amount).isEqualByComparingTo("10.00");
    }

    @Test
    void taxAmount_isComputedFromTheRoundedLineAmount() {
        BigDecimal tax = DocumentAmountCalculator.taxAmount(new BigDecimal("25.00"), new BigDecimal("0.13"));

        assertThat(tax).isEqualByComparingTo("3.25");
        assertThat(tax.scale()).isEqualTo(2);
    }

    @Test
    void total_sumsLineAmountsAndTaxes() {
        List<DocumentAmountCalculator.LineAmount> lines = List.of(
                new DocumentAmountCalculator.LineAmount(new BigDecimal("25.00"), new BigDecimal("3.25")),
                new DocumentAmountCalculator.LineAmount(new BigDecimal("10.005"), new BigDecimal("1.30")));

        DocumentAmountCalculator.DocumentAmount total = DocumentAmountCalculator.total(lines);

        assertThat(total.totalAmount()).isEqualByComparingTo("35.01");
        assertThat(total.taxAmount()).isEqualByComparingTo("4.55");
        assertThat(total.totalAmount().scale()).isEqualTo(2);
    }

    @Test
    void total_ofEmptyDocumentIsZero() {
        DocumentAmountCalculator.DocumentAmount total = DocumentAmountCalculator.total(List.of());

        assertThat(total.totalAmount()).isEqualByComparingTo("0.00");
        assertThat(total.taxAmount()).isEqualByComparingTo("0.00");
    }

    @Test
    void normalize_keepsTheDeclaredScales() {
        assertThat(DocumentAmountCalculator.qty(new BigDecimal("1.23456")).scale()).isEqualTo(3);
        assertThat(DocumentAmountCalculator.price(new BigDecimal("1.23456")).scale()).isEqualTo(2);
        assertThat(DocumentAmountCalculator.taxRate(new BigDecimal("0.123456")).scale()).isEqualTo(4);
        assertThat(DocumentAmountCalculator.discount(null)).isEqualByComparingTo("1.0000");
        assertThat(DocumentAmountCalculator.discount(null).scale()).isEqualTo(4);
    }
}
