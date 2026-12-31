package com.suesea.erp.config;

import com.suesea.erp.filter.IdempotencyInterceptor;
import com.suesea.erp.notification.sse.SseEmitterManager;
import com.suesea.erp.ratelimit.RateLimitInterceptor;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.AsyncSupportConfigurer;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * Registers MVC interceptors related to request rate limiting and idempotency.
 */
@Configuration
public class WebMvcRateLimitConfig implements WebMvcConfigurer {

    private final RateLimitInterceptor rateLimitInterceptor;
    private final IdempotencyInterceptor idempotencyInterceptor;

    public WebMvcRateLimitConfig(RateLimitInterceptor rateLimitInterceptor,
                                 IdempotencyInterceptor idempotencyInterceptor) {
        this.rateLimitInterceptor = rateLimitInterceptor;
        this.idempotencyInterceptor = idempotencyInterceptor;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(rateLimitInterceptor)
                .addPathPatterns("/api/**");
        // ★ 幂等拦截器必须显式注册 —— 曾经只注册了 RateLimitInterceptor，
        //   导致 X-Request-Id 防重完全失效（见 code-review-2026-12-31.md #1）。
        //   它只对携带 X-Request-Id 的 POST/PUT/DELETE 生效，无该头时直接放行，无副作用。
        registry.addInterceptor(idempotencyInterceptor)
                .addPathPatterns("/api/**");
    }

    @Override
    public void configureAsyncSupport(AsyncSupportConfigurer configurer) {
        // Keep MVC async timeouts above the SSE emitter timeout so EventSource
        // connections are not forcibly torn down every few seconds.
        configurer.setDefaultTimeout(SseEmitterManager.defaultTimeoutMillis());
    }
}
