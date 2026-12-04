package com.iflytek.skillhub.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

/**
 * Create / update payload for a master data unit of measure.
 */
public record MasterDataUnitRequest(
        @NotBlank(message = "{validation.masterdata.unitCode.notBlank}")
        String unitCode,
        @NotBlank(message = "{validation.masterdata.unitName.notBlank}")
        String unitName,
        @Pattern(regexp = "^[01]$", message = "{validation.masterdata.status.pattern}")
        String status
) {
}
