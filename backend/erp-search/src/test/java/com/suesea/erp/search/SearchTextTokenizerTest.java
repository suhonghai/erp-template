package com.suesea.erp.search;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class SearchTextTokenizerTest {

    private final SearchTextTokenizer tokenizer = new SearchTextTokenizer();

    @Test
    void enrichForIndexShouldKeepRawPhraseAndAddSegmentedTokens() {
        String enriched = tokenizer.enrichForIndex("中文订单搜索");

        assertThat(enriched).contains("中文订单搜索");
        assertThat(tokenizer.tokenizeForIndex("中文订单搜索")).contains("中文", "订单", "搜索");
    }

    @Test
    void tokenizeForQueryShouldNormalizeAsciiTerms() {
        assertThat(tokenizer.tokenizeForQuery("OpenAI Agent"))
                .containsExactly("openai", "agent");
    }
}
