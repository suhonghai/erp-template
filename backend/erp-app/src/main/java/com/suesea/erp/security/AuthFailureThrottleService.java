package com.suesea.erp.security;

import com.suesea.erp.auth.exception.AuthFlowException;
import java.time.Duration;
import java.util.Locale;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

/**
 * Tracks repeated authentication failures and throttles abusive identifiers or client addresses.
 */
@Service
public class AuthFailureThrottleService {

    private static final Duration WINDOW = Duration.ofMinutes(15);
    private static final int IDENTIFIER_LIMIT = 8;
    private static final int IP_LIMIT = 30;

    private final StringRedisTemplate redisTemplate;

    public AuthFailureThrottleService(StringRedisTemplate redisTemplate) {
        this.redisTemplate = redisTemplate;
    }

    public void assertAllowed(String category, String identifier, String clientIp) {
        if (isLimited(identifierKey(category, identifier), IDENTIFIER_LIMIT)
                || isLimited(ipKey(category, clientIp), IP_LIMIT)) {
            throw new AuthFlowException(HttpStatus.TOO_MANY_REQUESTS, "error.auth.login.throttled", remainingMinutes(category, identifier, clientIp));
        }
    }

    public void recordFailure(String category, String identifier, String clientIp) {
        increment(identifierKey(category, identifier));
        increment(ipKey(category, clientIp));
    }

    public void resetIdentifier(String category, String identifier) {
        String key = identifierKey(category, identifier);
        if (key != null) {
            try {
                redisTemplate.delete(key);
            } catch (RuntimeException ignored) {
                // Redis 不可达：重置失败无碍（计数本身也会失效）
            }
        }
    }

    private boolean isLimited(String key, int limit) {
        if (key == null) {
            return false;
        }
        // ★ Redis 不可达时降级为「不限制」而不是抛异常 —— 否则登录接口直接 500、全站登不进
        //   （对比 CaptchaService 有内存 fallback，登录节流这条链不能没有降级）。
        try {
            String value = redisTemplate.opsForValue().get(key);
            if (value == null) {
                return false;
            }
            try {
                return Integer.parseInt(value) >= limit;
            } catch (NumberFormatException ignored) {
                redisTemplate.delete(key);
                return false;
            }
        } catch (RuntimeException ignored) {
            return false;
        }
    }

    private void increment(String key) {
        if (key == null) {
            return;
        }
        try {
            Long count = redisTemplate.opsForValue().increment(key);
            if (count != null && count == 1L) {
                redisTemplate.expire(key, WINDOW);
            }
        } catch (RuntimeException ignored) {
            // Redis 不可达：放弃记录失败次数（放行），登录仍可用
        }
    }

    private long remainingMinutes(String category, String identifier, String clientIp) {
        long identifierMinutes = remainingMinutes(identifierKey(category, identifier));
        long ipMinutes = remainingMinutes(ipKey(category, clientIp));
        return Math.max(1, Math.max(identifierMinutes, ipMinutes));
    }

    private long remainingMinutes(String key) {
        if (key == null) {
            return 1;
        }
        try {
            Long seconds = redisTemplate.getExpire(key);
            if (seconds == null || seconds <= 0) {
                return 1;
            }
            return Math.max(1, (seconds + 59) / 60);
        } catch (RuntimeException ignored) {
            return 1;
        }
    }

    private String identifierKey(String category, String identifier) {
        if (!StringUtils.hasText(identifier)) {
            return null;
        }
        return "auth-failure:" + category + ":id:" + identifier.trim().toLowerCase(Locale.ROOT);
    }

    private String ipKey(String category, String clientIp) {
        if (!StringUtils.hasText(clientIp)) {
            return null;
        }
        return "auth-failure:" + category + ":ip:" + clientIp.trim();
    }
}
