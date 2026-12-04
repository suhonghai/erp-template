package com.iflytek.skillhub.domain.document;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;

/**
 * Pure domain calculator for document money.
 *
 * <p>Rounding rules (identical for every business module):
 * <ul>
 *   <li>quantity: 3 decimals, {@code HALF_UP}</li>
 *   <li>unit price and line amount: 2 decimals, {@code HALF_UP}</li>
 *   <li>tax rate and discount: 4 decimals</li>
 *   <li>line amount = qty × price × discount, rounded to 2 decimals</li>
 *   <li>line tax = line amount × tax rate, rounded to 2 decimals</li>
 *   <li>document total = sum of the line amounts, rounded to 2 decimals</li>
 * </ul>
 */
public final class DocumentAmountCalculator {

    /** Scale used for quantities. */
    public static final int QTY_SCALE = 3;

    /** Scale used for prices, amounts and taxes. */
    public static final int AMOUNT_SCALE = 2;

    /** Scale used for tax rates and discounts. */
    public static final int RATE_SCALE = 4;

    private DocumentAmountCalculator() {
    }

    /**
     * Result of a single line calculation.
     *
     * @param amount   net line amount (discount applied, tax excluded)
     * @param taxAmount tax amount of the line
     */
    public record LineAmount(BigDecimal amount, BigDecimal taxAmount) {
    }

    /**
     * Result of a whole document calculation.
     *
     * @param totalAmount sum of the line amounts
     * @param taxAmount   sum of the line taxes
     */
    public record DocumentAmount(BigDecimal totalAmount, BigDecimal taxAmount) {
    }

    /**
     * Computes the net amount of one line: qty × price × discount.
     */
    public static BigDecimal lineAmount(BigDecimal qty, BigDecimal price, BigDecimal discount) {
        BigDecimal quantity = qty == null ? BigDecimal.ZERO : qty;
        BigDecimal unitPrice = price == null ? BigDecimal.ZERO : price;
        BigDecimal factor = discount == null ? BigDecimal.ONE : discount;
        return quantity.multiply(unitPrice).multiply(factor).setScale(AMOUNT_SCALE, RoundingMode.HALF_UP);
    }

    /**
     * Computes the tax of one line from its already rounded net amount.
     */
    public static BigDecimal taxAmount(BigDecimal amount, BigDecimal taxRate) {
        BigDecimal net = amount == null ? BigDecimal.ZERO : amount;
        BigDecimal rate = taxRate == null ? BigDecimal.ZERO : taxRate;
        return net.multiply(rate).setScale(AMOUNT_SCALE, RoundingMode.HALF_UP);
    }

    /**
     * Computes both the net amount and the tax of one line.
     */
    public static LineAmount calculateLine(BigDecimal qty, BigDecimal price, BigDecimal taxRate, BigDecimal discount) {
        BigDecimal amount = lineAmount(qty, price, discount);
        return new LineAmount(amount, taxAmount(amount, taxRate));
    }

    /**
     * Sums the line amounts into the document totals.
     */
    public static DocumentAmount total(List<LineAmount> lines) {
        BigDecimal totalAmount = BigDecimal.ZERO;
        BigDecimal taxAmount = BigDecimal.ZERO;
        if (lines != null) {
            for (LineAmount line : lines) {
                if (line == null) {
                    continue;
                }
                totalAmount = totalAmount.add(line.amount() == null ? BigDecimal.ZERO : line.amount());
                taxAmount = taxAmount.add(line.taxAmount() == null ? BigDecimal.ZERO : line.taxAmount());
            }
        }
        return new DocumentAmount(
                totalAmount.setScale(AMOUNT_SCALE, RoundingMode.HALF_UP),
                taxAmount.setScale(AMOUNT_SCALE, RoundingMode.HALF_UP));
    }

    /**
     * Normalizes a quantity to the quantity scale.
     */
    public static BigDecimal qty(BigDecimal quantity) {
        return (quantity == null ? BigDecimal.ZERO : quantity).setScale(QTY_SCALE, RoundingMode.HALF_UP);
    }

    /**
     * Normalizes a price to the amount scale.
     */
    public static BigDecimal price(BigDecimal unitPrice) {
        return (unitPrice == null ? BigDecimal.ZERO : unitPrice).setScale(AMOUNT_SCALE, RoundingMode.HALF_UP);
    }

    /**
     * Normalizes a tax rate to the rate scale.
     */
    public static BigDecimal taxRate(BigDecimal rate) {
        return (rate == null ? BigDecimal.ZERO : rate).setScale(RATE_SCALE, RoundingMode.HALF_UP);
    }

    /**
     * Normalizes a discount to the rate scale, defaulting to {@code 1} when the
     * caller did not provide one.
     */
    public static BigDecimal discount(BigDecimal discount) {
        return (discount == null ? BigDecimal.ONE : discount).setScale(RATE_SCALE, RoundingMode.HALF_UP);
    }
}
