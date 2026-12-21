package com.suesea.erp.service;

import com.suesea.erp.auth.entity.Role;
import com.suesea.erp.auth.entity.UserRoleBinding;
import com.suesea.erp.auth.local.LocalCredentialRepository;
import com.suesea.erp.auth.local.PasswordPolicyValidator;
import com.suesea.erp.auth.repository.RoleRepository;
import com.suesea.erp.auth.repository.UserRoleBindingRepository;
import com.suesea.erp.domain.namespace.GlobalNamespaceMembershipService;
import com.suesea.erp.domain.shared.exception.DomainForbiddenException;
import com.suesea.erp.domain.shared.exception.DomainNotFoundException;
import com.suesea.erp.domain.user.UserAccount;
import com.suesea.erp.domain.user.UserAccountRepository;
import com.suesea.erp.domain.user.UserStatus;
import com.suesea.erp.repository.AdminUserSearchRepository;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * 覆盖 {@link AdminUserAppService} 的「角色变更 → 已有会话立刻作废」这条链路。
 *
 * <p>这里刻意用 **9 参构造器**注入 mock 的 {@link PlatformSessionInvalidationService}，
 * 以便验证「角色改完之后」确实调用了会话作废，且参数就是被改角色的那个 userId。
 */
class AdminUserAppServiceSessionInvalidationTest {

    private final AdminUserSearchRepository adminUserSearchRepository = mock(AdminUserSearchRepository.class);
    private final UserRoleBindingRepository userRoleBindingRepository = mock(UserRoleBindingRepository.class);
    private final RoleRepository roleRepository = mock(RoleRepository.class);
    private final UserAccountRepository userAccountRepository = mock(UserAccountRepository.class);
    private final LocalCredentialRepository localCredentialRepository = mock(LocalCredentialRepository.class);
    private final PasswordPolicyValidator passwordPolicyValidator = new PasswordPolicyValidator();
    private final PasswordEncoder passwordEncoder = mock(PasswordEncoder.class);
    private final GlobalNamespaceMembershipService globalNamespaceMembershipService =
            mock(GlobalNamespaceMembershipService.class);
    private final PlatformSessionInvalidationService sessionInvalidationService =
            mock(PlatformSessionInvalidationService.class);

    private final AdminUserAppService service = new AdminUserAppService(
            adminUserSearchRepository,
            userAccountRepository,
            userRoleBindingRepository,
            roleRepository,
            localCredentialRepository,
            passwordPolicyValidator,
            passwordEncoder,
            globalNamespaceMembershipService,
            sessionInvalidationService
    );

    @Test
    void updateUserRole_invalidatesSessionsOfTheChangedUser() {
        givenUser("user-1");
        when(roleRepository.findByCode("AUDITOR")).thenReturn(Optional.of(role("AUDITOR")));

        service.updateUserRole("user-1", "AUDITOR", Set.of("SUPER_ADMIN"));

        verify(sessionInvalidationService).invalidateSessionsOf("user-1");
    }

    @Test
    void updateUserRole_invalidatesSessionsAfterTheRoleHasBeenChanged() {
        givenUser("user-1");
        when(roleRepository.findByCode("AUDITOR")).thenReturn(Optional.of(role("AUDITOR")));

        service.updateUserRole("user-1", "AUDITOR", Set.of("SUPER_ADMIN"));

        InOrder order = inOrder(userRoleBindingRepository, sessionInvalidationService);
        order.verify(userRoleBindingRepository).deleteByUserId("user-1");
        order.verify(userRoleBindingRepository).save(any(UserRoleBinding.class));
        order.verify(sessionInvalidationService).invalidateSessionsOf("user-1");
    }

    @Test
    void updateUserRole_toDefaultUserRole_stillInvalidatesSessions() {
        givenUser("user-1");

        service.updateUserRole("user-1", "USER", Set.of("SUPER_ADMIN"));

        verify(sessionInvalidationService).invalidateSessionsOf("user-1");
    }

    @Test
    void updateUserRole_invalidatesSessionsOfExactlyTheChangedUserOnly() {
        givenUser("user-1");

        service.updateUserRole("user-1", "USER", Set.of("SUPER_ADMIN"));

        verify(sessionInvalidationService, times(1)).invalidateSessionsOf("user-1");
        verify(sessionInvalidationService, never()).invalidateSessionsOf(eq("other-user"));
    }

    @Test
    void updateUserRole_forSystemAccount_doesNotInvalidateSessions() {
        when(userAccountRepository.findById("builtin-skill-publisher"))
                .thenReturn(Optional.of(systemUser()));

        assertThatThrownBy(() -> service.updateUserRole("builtin-skill-publisher", "AUDITOR", Set.of("SUPER_ADMIN")))
                .isInstanceOf(DomainForbiddenException.class);

        verify(sessionInvalidationService, never()).invalidateSessionsOf(anyString());
    }

    @Test
    void updateUserRole_forUnknownUser_doesNotInvalidateSessions() {
        when(userAccountRepository.findById("missing")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.updateUserRole("missing", "AUDITOR", Set.of("SUPER_ADMIN")))
                .isInstanceOf(DomainNotFoundException.class);

        verify(sessionInvalidationService, never()).invalidateSessionsOf(anyString());
    }

    @Test
    void updateUserRole_nonSuperAdminCannotAssignSuperAdmin_doesNotInvalidateSessions() {
        givenUser("user-1");

        assertThatThrownBy(() -> service.updateUserRole("user-1", "SUPER_ADMIN", Set.of("USER_ADMIN")))
                .isInstanceOf(DomainForbiddenException.class);

        verify(sessionInvalidationService, never()).invalidateSessionsOf(anyString());
    }

    @Test
    void updateUserStatus_doesNotInvalidateSessions() {
        UserAccount user = user("user-1");
        when(userAccountRepository.findById("user-1")).thenReturn(Optional.of(user));
        when(userAccountRepository.save(user)).thenReturn(user);

        var response = service.updateUserStatus("user-1", "DISABLED");

        assertThat(response.status()).isEqualTo("DISABLED");
        verify(sessionInvalidationService, never()).invalidateSessionsOf(anyString());
    }

    @Test
    void legacyConstructor_stillWorksAndDoesNothingToSessions() {
        AdminUserAppService legacy = new AdminUserAppService(
                adminUserSearchRepository,
                userAccountRepository,
                userRoleBindingRepository,
                roleRepository,
                localCredentialRepository,
                passwordPolicyValidator,
                passwordEncoder,
                globalNamespaceMembershipService
        );
        givenUser("user-1");
        when(roleRepository.findByCode("AUDITOR")).thenReturn(Optional.of(role("AUDITOR")));

        var response = legacy.updateUserRole("user-1", "AUDITOR", Set.of("SUPER_ADMIN"));

        assertThat(response.role()).isEqualTo("AUDITOR");
        // 8 参构造器走的是「没有会话仓储」的作废服务 → 什么都不做，但也不能抛异常
        verify(sessionInvalidationService, never()).invalidateSessionsOf(anyString());
    }

    // ---------------------------------------------------------------- helpers

    private void givenUser(String id) {
        when(userAccountRepository.findById(id)).thenReturn(Optional.of(user(id)));
    }

    private UserAccount user(String id) {
        UserAccount user = new UserAccount(id, id, id + "@example.com", null);
        user.setStatus(UserStatus.ACTIVE);
        ReflectionTestUtils.setField(user, "createdAt", Instant.parse("2026-03-13T09:00:00Z"));
        ReflectionTestUtils.setField(user, "updatedAt", Instant.parse("2026-03-13T09:00:00Z"));
        return user;
    }

    private UserAccount systemUser() {
        UserAccount user = UserAccount.systemAccount(
                "builtin-skill-publisher",
                "Built-in Skill Publisher",
                null,
                null
        );
        ReflectionTestUtils.setField(user, "createdAt", Instant.parse("2026-03-13T09:00:00Z"));
        ReflectionTestUtils.setField(user, "updatedAt", Instant.parse("2026-03-13T09:00:00Z"));
        return user;
    }

    private Role role(String code) {
        Role role = new Role();
        ReflectionTestUtils.setField(role, "code", code);
        ReflectionTestUtils.setField(role, "name", code);
        return role;
    }
}
