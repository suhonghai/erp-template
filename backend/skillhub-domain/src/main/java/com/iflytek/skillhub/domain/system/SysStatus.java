package com.iflytek.skillhub.domain.system;

/**
 * Shared status constants used by the ERP system base tables.
 *
 * <p>The platform stores these as strings so that management consoles can map
 * them onto their own toggle conventions without numeric conversion.
 */
public final class SysStatus {

    /** Enabled / usable. */
    public static final String ENABLED = "1";

    /** Disabled / hidden. */
    public static final String DISABLED = "0";

    private SysStatus() {
    }
}
