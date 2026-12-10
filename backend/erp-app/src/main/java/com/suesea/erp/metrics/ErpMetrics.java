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
