package com.suesea.erp.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import com.suesea.erp.filter.IdempotencyInterceptor;
import com.suesea.erp.notification.sse.SseEmitterManager;
import com.suesea.erp.ratelimit.RateLimitInterceptor;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.AsyncSupportConfigurer;
import org.springframework.web.servlet.config.annotation.InterceptorRegistration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;

class WebMvcRateLimitConfigTest {

    @Test
    void configureAsyncSupport_shouldSetTimeoutToMatchSseTimeout() {
        WebMvcRateLimitConfig config = new WebMvcRateLimitConfig(mock(RateLimitInterceptor.class), mock(IdempotencyInterceptor.class));
        TestAsyncSupportConfigurer asyncSupportConfigurer = new TestAsyncSupportConfigurer();

        config.configureAsyncSupport(asyncSupportConfigurer);

        assertThat(asyncSupportConfigurer.timeout()).isEqualTo(SseEmitterManager.defaultTimeoutMillis());
    }

    /**
     * ★ 回归守护：幂等拦截器曾经只在 @Component 上标了注解、却从未 addInterceptor，
     *   导致 X-Request-Id 防重完全失效（见 code-review-2026-12-31.md #1）。
     *   这里断言 addInterceptors 注册的拦截器里**同时包含** RateLimitInterceptor 和
     *   IdempotencyInterceptor，防止以后再被删掉。
     */
    @Test
    void addInterceptors_shouldRegisterBothRateLimitAndIdempotency() {
        RateLimitInterceptor rateLimit = mock(RateLimitInterceptor.class);
        IdempotencyInterceptor idempotency = mock(IdempotencyInterceptor.class);
        WebMvcRateLimitConfig config = new WebMvcRateLimitConfig(rateLimit, idempotency);
        CapturingRegistry registry = new CapturingRegistry();

        config.addInterceptors(registry);

        List<HandlerInterceptor> registered = registry.registeredInterceptors();
        assertThat(registered).contains(rateLimit, idempotency);
    }

    /** 拦截器注册表的最小实现，只收集被注册的拦截器。 */
    private static final class CapturingRegistry extends InterceptorRegistry {
        private final java.util.ArrayList<HandlerInterceptor> interceptors = new java.util.ArrayList<>();

        @Override
        public InterceptorRegistration addInterceptor(HandlerInterceptor interceptor) {
            interceptors.add(interceptor);
            return new InterceptorRegistration(interceptor);
        }

        List<HandlerInterceptor> registeredInterceptors() {
            return interceptors;
        }
    }

    private static final class TestAsyncSupportConfigurer extends AsyncSupportConfigurer {
        private Long timeout() {
            return getTimeout();
        }
    }
}
