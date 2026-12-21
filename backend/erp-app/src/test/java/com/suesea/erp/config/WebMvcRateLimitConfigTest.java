package com.suesea.erp.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import com.suesea.erp.notification.sse.SseEmitterManager;
import com.suesea.erp.ratelimit.RateLimitInterceptor;
import org.junit.jupiter.api.Test;
import org.springframework.web.servlet.config.annotation.AsyncSupportConfigurer;

class WebMvcRateLimitConfigTest {

    @Test
    void configureAsyncSupport_shouldSetTimeoutToMatchSseTimeout() {
        WebMvcRateLimitConfig config = new WebMvcRateLimitConfig(mock(RateLimitInterceptor.class));
        TestAsyncSupportConfigurer asyncSupportConfigurer = new TestAsyncSupportConfigurer();

        config.configureAsyncSupport(asyncSupportConfigurer);

        assertThat(asyncSupportConfigurer.timeout()).isEqualTo(SseEmitterManager.defaultTimeoutMillis());
    }

    private static final class TestAsyncSupportConfigurer extends AsyncSupportConfigurer {
        private Long timeout() {
            return getTimeout();
        }
    }
}
