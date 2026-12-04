package com.iflytek.skillhub.infra.jpa;

import com.iflytek.skillhub.domain.masterdata.MasterDataReferenceChecker;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.util.StringUtils;

import java.util.regex.Pattern;

/**
 * Reference checker that counts document rows pointing at a master data record.
 *
 * <p>The document engine owns the {@code sys_document} / {@code sys_document_item}
 * tables and may not have created them yet, so the implementation first probes
 * {@code information_schema} before running the actual count query. This keeps the
 * surrounding transaction healthy when the table simply does not exist.
 */
@Repository
public class SysMdReferenceJdbcRepository implements MasterDataReferenceChecker {

    private static final Pattern SAFE_IDENTIFIER = Pattern.compile("[A-Za-z_][A-Za-z0-9_]*");

    private final JdbcTemplate jdbcTemplate;

    public SysMdReferenceJdbcRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Override
    public long countReferences(String table, String column, Long id) {
        if (id == null || !isSafeIdentifier(table) || !isSafeIdentifier(column)) {
            return 0L;
        }
        if (!columnExists(table, column)) {
            return 0L;
        }
        String sql = "SELECT COUNT(1) FROM " + table + " WHERE " + column + " = ?";
        try {
            Long count = jdbcTemplate.queryForObject(sql, Long.class, id);
            return count == null ? 0L : count;
        } catch (DataAccessException ex) {
            return 0L;
        }
    }

    @Override
    public long countReferencesByCode(String table, String column, String code) {
        if (!StringUtils.hasText(code) || !isSafeIdentifier(table) || !isSafeIdentifier(column)) {
            return 0L;
        }
        if (!columnExists(table, column)) {
            return 0L;
        }
        String sql = "SELECT COUNT(1) FROM " + table + " WHERE " + column + " = ?";
        try {
            Long count = jdbcTemplate.queryForObject(sql, Long.class, code);
            return count == null ? 0L : count;
        } catch (DataAccessException ex) {
            return 0L;
        }
    }

    private boolean columnExists(String table, String column) {
        String sql = "SELECT COUNT(1) FROM information_schema.columns "
                + "WHERE table_name = ? AND column_name = ?";
        try {
            Long count = jdbcTemplate.queryForObject(sql, Long.class, table, column);
            return count != null && count > 0;
        } catch (DataAccessException ex) {
            return false;
        }
    }

    private boolean isSafeIdentifier(String value) {
        return StringUtils.hasText(value) && SAFE_IDENTIFIER.matcher(value).matches();
    }
}
