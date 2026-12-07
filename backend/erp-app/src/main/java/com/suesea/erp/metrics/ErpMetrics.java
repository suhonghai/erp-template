package com.suesea.erp.metrics;

import io.micrometer.core.instrument.MeterRegistry;
import org.springframework.stereotype.Component;

/**
 * Small facade over Micrometer that centralizes metric names and tags used by backend flows.
 */
@Component
public class ErpMetrics {

    private final MeterRegistry meterRegistry;

    public ErpMetrics(MeterRegistry meterRegistry) {
        this.meterRegistry = meterRegistry;
    }

    public void incrementUserRegister() {
        meterRegistry.counter("erp.user.register").increment();
    }

    public void recordLocalLogin(boolean success) {
        meterRegistry.counter(
            "erp.auth.login",
            "method", "local",
            "result", success ? "success" : "failure"
        ).increment();
    }

    public void incrementSkillPublish(String namespace, String status) {
        meterRegistry.counter(
            "erp.skill.publish",
            "namespace", namespace,
            "status", status
        ).increment();
    }

    public void recordDownloadDelivery(String mode, boolean fallbackBundle) {
        meterRegistry.counter(
            "erp.skill.download.delivery",
            "mode", mode,
            "fallback_bundle", Boolean.toString(fallbackBundle)
        ).increment();
    }

    public void incrementBundleMissingFallback() {
        meterRegistry.counter("erp.skill.download.bundle_missing_fallback").increment();
    }

    public void incrementRateLimitExceeded(String category) {
        meterRegistry.counter(
            "erp.ratelimit.exceeded",
            "category", category
        ).increment();
    }

    public void incrementStorageAccessFailure(String operation) {
        meterRegistry.counter(
            "erp.storage.failure",
            "operation", operation
        ).increment();
    }
}
