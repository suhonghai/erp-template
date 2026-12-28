package com.suesea.erp.auth.local;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Persists failed-login counters and lock state in an independent
 * {@code REQUIRES_NEW} transaction.
 *
 * <p>Why a separate bean: {@link LocalAuthService#login} is transactional and
 * throws an {@link com.suesea.erp.auth.exception.AuthFlowException} (a
 * {@link RuntimeException}) on bad credentials. If the failure counter were
 * written inside that same transaction, Spring would roll it back together
 * with the exception and the account would never lock. Calling this bean opens
 * its own transaction that commits before the caller throws.
 *
 * <p>⚠️ 调用方必须通过 Spring 注入拿到**代理对象**（{@code @Transactional} 才会生效）。
 * 内部 {@code new} 出来的实例不是代理，失败计数会跟着外层登录事务一起回滚。
 */
@Service
public class LocalCredentialFailureService {

    static final int MAX_FAILED_ATTEMPTS = 5;
    static final Duration LOCK_DURATION = Duration.ofMinutes(15);

    private final LocalCredentialRepository credentialRepository;
    private final Clock clock;

    public LocalCredentialFailureService(LocalCredentialRepository credentialRepository, Clock clock) {
        this.credentialRepository = credentialRepository;
        this.clock = clock;
    }

    /**
     * Re-reads the credential inside a new transaction, increments the failure
     * counter and locks the account once the threshold is reached.
     *
     * @param userId   owner of the credential
     * @param fallback in-memory instance used when the repository lookup finds
     *                 nothing (only happens in unit tests with mocked repositories)
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordFailedAttempt(String userId, LocalCredential fallback) {
        applyFailedAttempt(userId, fallback);
    }

    /**
     * Same as {@link #recordFailedAttempt(String, LocalCredential)} but always
     * re-reads the credential from the repository.
     *
     * <p>⚠️ 本方法自己带 {@code REQUIRES_NEW} 注解，而不是转调另一个 public 方法：
     * 同一个类内部的自调用不会经过 Spring 代理，事务注解不生效，
     * 失败计数就会被外层登录事务一起回滚。注解必须落在「被外部调用」的方法上。
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordFailedAttempt(String userId) {
        applyFailedAttempt(userId, null);
    }

    /**
     * 实际写库逻辑。私有方法不需要事务注解 —— 调用方（两个 public 入口）
     * 已经各自开好了独立的 {@code REQUIRES_NEW} 事务。
     */
    private void applyFailedAttempt(String userId, LocalCredential fallback) {
        if (userId == null) {
            return;
        }
        LocalCredential credential = credentialRepository.findByUserId(userId).orElse(fallback);
        if (credential == null) {
            return;
        }
        int failedAttempts = credential.getFailedAttempts() + 1;
        credential.setFailedAttempts(failedAttempts);
        if (failedAttempts >= MAX_FAILED_ATTEMPTS) {
            credential.setLockedUntil(Instant.now(clock).plus(LOCK_DURATION));
        }
        credentialRepository.save(credential);
    }
}
