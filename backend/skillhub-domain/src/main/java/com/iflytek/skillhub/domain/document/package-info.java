/**
 * Generic document engine domain model.
 *
 * <p>Every business module in the ERP (purchase orders, sales orders, stock
 * in/out vouchers, ...) reuses the same document skeleton: a header, its line
 * items, an immutable ledger of business actions and a per-type numbering
 * rule. The types declared here are deliberately generic so that a concrete
 * business module only has to supply its own metadata, not its own persistence
 * and workflow code.
 */
package com.iflytek.skillhub.domain.document;
