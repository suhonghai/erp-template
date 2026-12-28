package com.suesea.erp.auth.local;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.suesea.erp.auth.exception.AuthFlowException;
import com.suesea.erp.auth.repository.UserRoleBindingRepository;
import com.suesea.erp.domain.namespace.GlobalNamespaceMembershipService;
import com.suesea.erp.domain.user.UserAccount;
import com.suesea.erp.domain.user.UserAccountRepository;
import java.lang.reflect.Field;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.aop.framework.Advised;
import org.springframework.aop.support.AopUtils;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.annotation.EnableTransactionManagement;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.SimpleTransactionStatus;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 验证登录失败计数走的是 {@code REQUIRES_NEW} 独立事务 ——
 * 外层登录事务回滚后，失败计数与锁定状态依然落库。
 *
 * <p>用一张「假表」模拟数据库的行可见性：已提交状态 + 每个事务自己的视图，
 * 提交才写回，回滚则丢弃。这样才能真正区分「内层独立提交」与「跟着外层一起回滚」。
 */
class LocalCredentialFailureServiceTransactionTest {

    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-03-18T06:00:00Z"), ZoneOffset.UTC);

    private AnnotationConfigApplicationContext context;
    private FakeCredentialTable table;
    private RecordingTransactionManager txManager;
    private LocalCredentialRepository credentialRepository;
    private PasswordEncoder passwordEncoder;
    private UserAccountRepository userAccountRepository;

    @BeforeEach
    void setUp() {
        context = new AnnotationConfigApplicationContext(TestConfig.class);
        table = context.getBean(FakeCredentialTable.class);
        txManager = context.getBean(RecordingTransactionManager.class);
        credentialRepository = context.getBean(LocalCredentialRepository.class);
        passwordEncoder = context.getBean(PasswordEncoder.class);
        userAccountRepository = context.getBean(UserAccountRepository.class);

        table.seed(new LocalCredential("usr_1", "alice", "encoded"));
        when(passwordEncoder.matches("bad", "encoded")).thenReturn(false);
        when(passwordEncoder.matches("Abcd123!", "encoded")).thenReturn(true);
        when(userAccountRepository.findById("usr_1"))
            .thenReturn(Optional.of(new UserAccount("usr_1", "alice", "alice@example.com", null)));
    }

    @AfterEach
    void tearDown() {
        if (context != null) {
            context.close();
        }
    }

    @Test
    void login_withInvalidPassword_keepsFailureCounterAfterLoginTransactionRollsBack() {
        LocalAuthService service = context.getBean(LocalAuthService.class);

        assertThatThrownBy(() -> service.login("alice", "bad"))
            .isInstanceOf(AuthFlowException.class);

        // 外层登录事务已回滚，但失败计数在内层 REQUIRES_NEW 事务里已提交 → 仍然存在
        assertThat(table.committed().getFailedAttempts()).isEqualTo(1);
        // 事件顺序：内层 REQUIRES_NEW 先提交，外层最后才回滚
        assertThat(txManager.events).containsSubsequence("begin:3", "commit", "rollback");
    }

    @Test
    void failureServiceNotBehindProxy_losesFailureCounterOnRollback() {
        // 对照组：绕过代理直接 new 出来的实例，写入落在外层事务里 → 回滚后计数丢失
        // （这正是修复前的 bug 形态，用来证明上面的断言不是「怎么都成立」）
        LocalCredentialFailureService raw = new LocalCredentialFailureService(credentialRepository, CLOCK);
        TransactionTemplate template = new TransactionTemplate(txManager);

        assertThatThrownBy(() -> template.executeWithoutResult(status -> {
            raw.recordFailedAttempt("usr_1", null);
            throw new IllegalStateException("simulated login rollback");
        })).isInstanceOf(IllegalStateException.class);

        assertThat(table.committed().getFailedAttempts()).isZero();
    }

    @Test
    void failureServiceBean_isSpringProxy_andPublicEntryPointsUseRequiresNew() throws Exception {
        assertThat(AopUtils.isAopProxy(context.getBean(LocalCredentialFailureService.class))).isTrue();

        Transactional twoArgs = LocalCredentialFailureService.class
            .getMethod("recordFailedAttempt", String.class, LocalCredential.class)
            .getAnnotation(Transactional.class);
        Transactional oneArg = LocalCredentialFailureService.class
            .getMethod("recordFailedAttempt", String.class)
            .getAnnotation(Transactional.class);

        assertThat(twoArgs).isNotNull();
        assertThat(twoArgs.propagation()).isEqualTo(Propagation.REQUIRES_NEW);
        assertThat(oneArg).isNotNull();
        assertThat(oneArg.propagation()).isEqualTo(Propagation.REQUIRES_NEW);
    }

    @Test
    void localAuthService_injectsProxiedFailureService_insteadOfHandNewedInstance() throws Exception {
        LocalAuthService service = context.getBean(LocalAuthService.class);
        Object target = ((Advised) service).getTargetSource().getTarget();
        Field field = LocalAuthService.class.getDeclaredField("credentialFailureService");
        field.setAccessible(true);
        Object injected = field.get(target);

        assertThat(injected).isSameAs(context.getBean(LocalCredentialFailureService.class));
        assertThat(AopUtils.isAopProxy(injected)).isTrue();
        assertThat(AopUtils.isAopProxy(new LocalCredentialFailureService(credentialRepository, CLOCK))).isFalse();
    }

    @Test
    void singleArgumentOverload_alsoOpensItsOwnTransaction() {
        LocalCredentialFailureService service = context.getBean(LocalCredentialFailureService.class);

        service.recordFailedAttempt("usr_1");

        assertThat(table.committed().getFailedAttempts()).isEqualTo(1);
        assertThat(txManager.events).containsSubsequence("begin:3", "commit");
    }

    @Test
    void fifthFailure_locksAccount_andCorrectPasswordIsRejectedWhileLocked() {
        LocalCredential credential = new LocalCredential("usr_1", "alice", "encoded");
        credential.setFailedAttempts(4);
        table.seed(credential);
        LocalAuthService service = context.getBean(LocalAuthService.class);

        assertThatThrownBy(() -> service.login("alice", "bad"))
            .isInstanceOf(AuthFlowException.class);

        assertThat(table.committed().getFailedAttempts()).isEqualTo(5);
        assertThat(table.committed().getLockedUntil()).isEqualTo(Instant.now(CLOCK).plusSeconds(15 * 60));

        // 锁定期间即使密码正确也被拒
        assertThatThrownBy(() -> service.login("alice", "Abcd123!"))
            .isInstanceOf(AuthFlowException.class)
            .hasMessageContaining("error.auth.local.locked");
    }

    /**
     * 极简的「数据库」：一份已提交状态 + 每个事务自己的视图。
     * 提交才写回已提交状态，回滚直接丢弃事务内的改动。
     */
    static final class FakeCredentialTable {

        private LocalCredential committed;
        private final Deque<Tx> stack = new ArrayDeque<>();

        private static final class Tx {
            private final LocalCredential view;
            private boolean dirty;

            private Tx(LocalCredential view) {
                this.view = view;
            }
        }

        void seed(LocalCredential credential) {
            this.committed = copyOf(credential);
        }

        LocalCredential committed() {
            return committed;
        }

        void begin() {
            stack.push(new Tx(copyOf(committed)));
        }

        void commit() {
            Tx tx = stack.pop();
            if (tx.dirty) {
                committed = tx.view;
            }
        }

        void rollback() {
            stack.pop();
        }

        /** 事务内可见的行；没有事务时就是已提交状态。 */
        LocalCredential read() {
            Tx tx = stack.peek();
            return tx == null ? committed : tx.view;
        }

        /** 事务内写入（不会立刻落到已提交状态）。 */
        void write(LocalCredential source) {
            Tx tx = stack.peek();
            if (tx == null) {
                committed = copyOf(source);
                return;
            }
            tx.view.setFailedAttempts(source.getFailedAttempts());
            tx.view.setLockedUntil(source.getLockedUntil());
            tx.dirty = true;
        }

        private static LocalCredential copyOf(LocalCredential source) {
            LocalCredential copy = new LocalCredential(source.getUserId(), source.getUsername(), source.getPasswordHash());
            copy.setFailedAttempts(source.getFailedAttempts());
            copy.setLockedUntil(source.getLockedUntil());
            return copy;
        }
    }

    /**
     * 只记录事务事件、把「行状态」交给 {@link FakeCredentialTable} 维护的事务管理器。
     */
    static final class RecordingTransactionManager implements PlatformTransactionManager {

        private final FakeCredentialTable table;
        private final List<String> events = new ArrayList<>();

        RecordingTransactionManager(FakeCredentialTable table) {
            this.table = table;
        }

        @Override
        public TransactionStatus getTransaction(TransactionDefinition definition) {
            events.add("begin:" + definition.getPropagationBehavior());
            table.begin();
            return new SimpleTransactionStatus(true);
        }

        @Override
        public void commit(TransactionStatus status) {
            table.commit();
            events.add("commit");
        }

        @Override
        public void rollback(TransactionStatus status) {
            table.rollback();
            events.add("rollback");
        }
    }

    @Configuration
    @EnableTransactionManagement
    static class TestConfig {

        @Bean
        FakeCredentialTable credentialTable() {
            return new FakeCredentialTable();
        }

        @Bean
        RecordingTransactionManager transactionManager(FakeCredentialTable table) {
            return new RecordingTransactionManager(table);
        }

        @Bean
        LocalCredentialRepository localCredentialRepository(FakeCredentialTable table) {
            LocalCredentialRepository repository = mock(LocalCredentialRepository.class);
            when(repository.findByUserId(anyString()))
                .thenAnswer(invocation -> Optional.ofNullable(table.read()));
            when(repository.findByUsernameIgnoreCase(anyString()))
                .thenAnswer(invocation -> {
                    LocalCredential row = table.read();
                    if (row == null || !row.getUsername().equalsIgnoreCase(invocation.getArgument(0))) {
                        return Optional.empty();
                    }
                    return Optional.of(row);
                });
            when(repository.save(any(LocalCredential.class))).thenAnswer(invocation -> {
                LocalCredential credential = invocation.getArgument(0);
                table.write(credential);
                return credential;
            });
            return repository;
        }

        @Bean
        UserAccountRepository userAccountRepository() {
            return mock(UserAccountRepository.class);
        }

        @Bean
        UserRoleBindingRepository userRoleBindingRepository() {
            return mock(UserRoleBindingRepository.class);
        }

        @Bean
        GlobalNamespaceMembershipService globalNamespaceMembershipService() {
            return mock(GlobalNamespaceMembershipService.class);
        }

        @Bean
        PasswordEncoder passwordEncoder() {
            return mock(PasswordEncoder.class);
        }

        @Bean
        PasswordPolicyValidator passwordPolicyValidator() {
            return new PasswordPolicyValidator();
        }

        @Bean
        Clock clock() {
            return CLOCK;
        }

        @Bean
        LocalCredentialFailureService localCredentialFailureService(LocalCredentialRepository credentialRepository,
                                                                    Clock clock) {
            return new LocalCredentialFailureService(credentialRepository, clock);
        }

        @Bean
        LocalAuthService localAuthService(LocalCredentialRepository credentialRepository,
                                         UserAccountRepository userAccountRepository,
                                         UserRoleBindingRepository userRoleBindingRepository,
                                         GlobalNamespaceMembershipService globalNamespaceMembershipService,
                                         PasswordPolicyValidator passwordPolicyValidator,
                                         PasswordEncoder passwordEncoder,
                                         LocalCredentialFailureService localCredentialFailureService,
                                         Clock clock) {
            return new LocalAuthService(
                credentialRepository,
                userAccountRepository,
                userRoleBindingRepository,
                globalNamespaceMembershipService,
                passwordPolicyValidator,
                passwordEncoder,
                localCredentialFailureService,
                clock
            );
        }
    }
}
