package com.iflytek.skillhub.service;

import com.iflytek.skillhub.infra.jpa.SysMdReferenceJdbcRepository;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Verifies that the document reference probe degrades gracefully when the document
 * engine tables do not exist yet.
 */
class MasterDataReferenceCheckerTest {

    /**
     * Minimal JdbcTemplate stand-in that answers the information_schema probe and the
     * actual count query with canned numbers.
     */
    private static final class FakeJdbcTemplate extends JdbcTemplate {

        private long columnCount;
        private long rowCount;
        private final List<String> executedSql = new ArrayList<>();

        @Override
        public <T> T queryForObject(String sql, Class<T> requiredType, Object... args) {
            executedSql.add(sql);
            long value = sql.contains("information_schema") ? columnCount : rowCount;
            return requiredType.cast(Long.valueOf(value));
        }
    }

    @Test
    void countReferences_whenColumnMissing_treatsAsNoReference() {
        FakeJdbcTemplate jdbcTemplate = new FakeJdbcTemplate();
        jdbcTemplate.columnCount = 0L;
        SysMdReferenceJdbcRepository checker = new SysMdReferenceJdbcRepository(jdbcTemplate);

        long count = checker.countReferences("sys_document", "partner_id", 1L);

        assertThat(count).isZero();
        assertThat(jdbcTemplate.executedSql).hasSize(1);
        assertThat(jdbcTemplate.executedSql.get(0)).contains("information_schema");
    }

    @Test
    void countReferences_whenRowsExist_returnsRowCount() {
        FakeJdbcTemplate jdbcTemplate = new FakeJdbcTemplate();
        jdbcTemplate.columnCount = 1L;
        jdbcTemplate.rowCount = 4L;
        SysMdReferenceJdbcRepository checker = new SysMdReferenceJdbcRepository(jdbcTemplate);

        long count = checker.countReferences("sys_document_item", "item_id", 7L);

        assertThat(count).isEqualTo(4L);
        assertThat(jdbcTemplate.executedSql).hasSize(2);
        assertThat(jdbcTemplate.executedSql.get(1)).contains("sys_document_item").contains("item_id");
    }

    @Test
    void countReferences_withUnsafeIdentifier_isRejected() {
        FakeJdbcTemplate jdbcTemplate = new FakeJdbcTemplate();
        jdbcTemplate.columnCount = 1L;
        jdbcTemplate.rowCount = 9L;
        SysMdReferenceJdbcRepository checker = new SysMdReferenceJdbcRepository(jdbcTemplate);

        long count = checker.countReferences("sys_document; DROP TABLE sys_md_item", "partner_id", 1L);

        assertThat(count).isZero();
        assertThat(jdbcTemplate.executedSql).isEmpty();
    }
}
