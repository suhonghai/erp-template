package com.iflytek.skillhub.service;

import com.iflytek.skillhub.auth.entity.Role;
import com.iflytek.skillhub.auth.entity.UserRoleBinding;
import com.iflytek.skillhub.auth.local.LocalCredential;
import com.iflytek.skillhub.auth.local.LocalCredentialRepository;
import com.iflytek.skillhub.auth.local.PasswordPolicyValidator;
import com.iflytek.skillhub.auth.repository.RoleRepository;
import com.iflytek.skillhub.auth.repository.UserRoleBindingRepository;
import com.iflytek.skillhub.domain.namespace.GlobalNamespaceMembershipService;
import com.iflytek.skillhub.domain.shared.exception.DomainBadRequestException;
import com.iflytek.skillhub.domain.shared.exception.DomainForbiddenException;
import com.iflytek.skillhub.domain.shared.exception.DomainNotFoundException;
import com.iflytek.skillhub.domain.user.UserAccount;
import com.iflytek.skillhub.domain.user.UserAccountRepository;
import com.iflytek.skillhub.domain.user.UserStatus;
import com.iflytek.skillhub.dto.AdminUserCreateRequest;
import com.iflytek.skillhub.dto.PageResponse;
import com.iflytek.skillhub.repository.AdminUserSearchRepository;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class AdminUserAppServiceTest {

    private final AdminUserSearchRepository adminUserSearchRepository = mock(AdminUserSearchRepository.class);
    private final UserRoleBindingRepository userRoleBindingRepository = mock(UserRoleBindingRepository.class);
    private final RoleRepository roleRepository = mock(RoleRepository.class);
    private final UserAccountRepository userAccountRepository = mock(UserAccountRepository.class);
    private final LocalCredentialRepository localCredentialRepository = mock(LocalCredentialRepository.class);
    private final PasswordPolicyValidator passwordPolicyValidator = new PasswordPolicyValidator();
    private final PasswordEncoder passwordEncoder = mock(PasswordEncoder.class);
    private final GlobalNamespaceMembershipService globalNamespaceMembershipService =
            mock(GlobalNamespaceMembershipService.class);
    private final AdminUserAppService service = new AdminUserAppService(
            adminUserSearchRepository,
            userAccountRepository,
            userRoleBindingRepository,
            roleRepository,
            localCredentialRepository,
            passwordPolicyValidator,
            passwordEncoder,
            globalNamespaceMembershipService
    );

    @Test
    void listUsers_returnsPagedUsersFromRepository() {
        UserAccount user = user("user-1", "alice", "alice@example.com", UserStatus.ACTIVE);
        PageRequest pageable = PageRequest.of(0, 20, Sort.by(Sort.Direction.DESC, "createdAt"));
        when(adminUserSearchRepository.search("ali", UserStatus.ACTIVE, pageable))
                .thenReturn(new PageImpl<>(List.of(user), pageable, 1));
        when(userRoleBindingRepository.findByUserIdIn(List.of("user-1")))
                .thenReturn(List.of(new UserRoleBinding("user-1", role("AUDITOR"))));

        PageResponse<?> response = service.listUsers("ali", "ACTIVE", 0, 20);

        assertThat(response.total()).isEqualTo(1);
        assertThat(response.items()).hasSize(1);
        assertThat(response.items().get(0)).extracting("userId", "displayName", "email", "status")
                .containsExactly("user-1", "alice", "alice@example.com", "ACTIVE");
        assertThat(response.items().get(0)).extracting("platformRoles")
                .isEqualTo(List.of("AUDITOR"));
    }

    @Test
    void listUsers_defaultsToUserRoleWhenNoExplicitBindingExists() {
        UserAccount user = user("user-1", "alice", "alice@example.com", UserStatus.ACTIVE);
        PageRequest pageable = PageRequest.of(0, 20, Sort.by(Sort.Direction.DESC, "createdAt"));
        when(adminUserSearchRepository.search(null, null, pageable))
                .thenReturn(new PageImpl<>(List.of(user), pageable, 1));
        when(userRoleBindingRepository.findByUserIdIn(List.of("user-1"))).thenReturn(List.of());

        PageResponse<?> response = service.listUsers(null, null, 0, 20);

        assertThat(response.items().get(0)).extracting("platformRoles")
                .isEqualTo(List.of("USER"));
    }

    @Test
    void listUsers_withInvalidStatus_throwsBadRequest() {
        assertThrows(DomainBadRequestException.class, () -> service.listUsers(null, "BANNED", 0, 20));
    }

    @Test
    void updateUserRole_nonSuperAdminCannotAssignSuperAdmin() {
        when(userAccountRepository.findById("user-1"))
                .thenReturn(Optional.of(user("user-1", "alice", "alice@example.com", UserStatus.ACTIVE)));

        assertThrows(DomainForbiddenException.class,
                () -> service.updateUserRole("user-1", "SUPER_ADMIN", Set.of("USER_ADMIN")));
    }

    @Test
    void updateUserRole_rejectsSystemAccount() {
        when(userAccountRepository.findById("builtin-skill-publisher"))
                .thenReturn(Optional.of(systemUser()));

        assertThrows(DomainForbiddenException.class,
                () -> service.updateUserRole("builtin-skill-publisher", "AUDITOR", Set.of("SUPER_ADMIN")));

        verify(userRoleBindingRepository, never()).deleteByUserId(any());
        verify(userRoleBindingRepository, never()).save(any(UserRoleBinding.class));
    }

    @Test
    void updateUserRole_replacesExistingBindings() {
        when(userAccountRepository.findById("user-1"))
                .thenReturn(Optional.of(user("user-1", "alice", "alice@example.com", UserStatus.ACTIVE)));
        when(roleRepository.findByCode("AUDITOR")).thenReturn(Optional.of(role("AUDITOR")));

        var response = service.updateUserRole("user-1", "AUDITOR", Set.of("SUPER_ADMIN"));

        verify(userRoleBindingRepository).deleteByUserId("user-1");
        verify(userRoleBindingRepository).save(any(UserRoleBinding.class));
        assertThat(response.userId()).isEqualTo("user-1");
        assertThat(response.role()).isEqualTo("AUDITOR");
        assertThat(response.status()).isEqualTo("ACTIVE");
    }

    @Test
    void updateUserRole_userPseudoRoleClearsBindingsWithoutSavingNewRole() {
        when(userAccountRepository.findById("user-1"))
                .thenReturn(Optional.of(user("user-1", "alice", "alice@example.com", UserStatus.ACTIVE)));

        var response = service.updateUserRole("user-1", "USER", Set.of("SUPER_ADMIN"));

        verify(userRoleBindingRepository).deleteByUserId("user-1");
        verify(userRoleBindingRepository, never()).save(any(UserRoleBinding.class));
        assertThat(response.role()).isEqualTo("USER");
    }

    @Test
    void updateUserStatus_rejectsUnsupportedStatuses() {
        when(userAccountRepository.findById("user-1"))
                .thenReturn(Optional.of(user("user-1", "alice", "alice@example.com", UserStatus.ACTIVE)));

        assertThrows(DomainBadRequestException.class, () -> service.updateUserStatus("user-1", "MERGED"));
    }

    @Test
    void updateUserStatus_updatesPersistedStatus() {
        UserAccount user = user("user-1", "alice", "alice@example.com", UserStatus.ACTIVE);
        when(userAccountRepository.findById("user-1")).thenReturn(Optional.of(user));
        when(userAccountRepository.save(user)).thenReturn(user);

        var response = service.updateUserStatus("user-1", "DISABLED");

        verify(userAccountRepository).save(user);
        assertThat(user.getStatus()).isEqualTo(UserStatus.DISABLED);
        assertThat(response.status()).isEqualTo("DISABLED");
    }

    @Test
    void updateUserStatus_rejectsSystemAccount() {
        when(userAccountRepository.findById("builtin-skill-publisher"))
                .thenReturn(Optional.of(systemUser()));

        assertThrows(DomainForbiddenException.class,
                () -> service.updateUserStatus("builtin-skill-publisher", "DISABLED"));

        verify(userAccountRepository, never()).save(any(UserAccount.class));
    }

    @Test
    void updateUserStatus_withUnknownUser_throwsNotFound() {
        when(userAccountRepository.findById("missing")).thenReturn(Optional.empty());

        assertThrows(DomainNotFoundException.class, () -> service.updateUserStatus("missing", "DISABLED"));
    }

    private UserAccount user(String id, String displayName, String email, UserStatus status) {
        UserAccount user = new UserAccount(id, displayName, email, null);
        user.setStatus(status);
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

    @Test
    void createUser_persistsAccountCredentialAndRole() {
        when(localCredentialRepository.existsByUsernameIgnoreCase("alice")).thenReturn(false);
        when(userAccountRepository.findByEmailIgnoreCase("alice@example.com")).thenReturn(Optional.empty());
        when(roleRepository.findByCode("USER_ADMIN")).thenReturn(Optional.of(role("USER_ADMIN")));
        when(passwordEncoder.encode("Alice#2026x")).thenReturn("hashed");
        when(userAccountRepository.saveAndFlush(any(UserAccount.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        var response = service.createUser(
                new AdminUserCreateRequest("Alice", "alice@example.com", "Alice#2026x", "USER_ADMIN", null),
                Set.of("USER_ADMIN"));

        assertThat(response.userId()).startsWith("usr_");
        assertThat(response.displayName()).isEqualTo("alice");
        assertThat(response.email()).isEqualTo("alice@example.com");
        assertThat(response.status()).isEqualTo("ACTIVE");
        assertThat(response.platformRoles()).containsExactly("USER_ADMIN");
        verify(localCredentialRepository).save(any(LocalCredential.class));
        verify(userRoleBindingRepository).save(any(UserRoleBinding.class));
        verify(globalNamespaceMembershipService).ensureMember(response.userId());
    }

    @Test
    void createUser_withWeakPassword_throwsBadRequest() {
        when(localCredentialRepository.existsByUsernameIgnoreCase("alice")).thenReturn(false);

        assertThrows(DomainBadRequestException.class, () -> service.createUser(
                new AdminUserCreateRequest("alice", "alice@example.com", "weak", "USER", null),
                Set.of("USER_ADMIN")));
    }

    @Test
    void createUser_withDuplicateUsername_throwsBadRequest() {
        when(localCredentialRepository.existsByUsernameIgnoreCase("alice")).thenReturn(true);

        assertThrows(DomainBadRequestException.class, () -> service.createUser(
                new AdminUserCreateRequest("alice", "alice@example.com", "Alice#2026x", "USER", null),
                Set.of("USER_ADMIN")));
    }

    @Test
    void createUser_nonSuperAdminCannotAssignSuperAdmin() {
        when(localCredentialRepository.existsByUsernameIgnoreCase("alice")).thenReturn(false);
        when(userAccountRepository.findByEmailIgnoreCase("alice@example.com")).thenReturn(Optional.empty());

        assertThrows(DomainForbiddenException.class, () -> service.createUser(
                new AdminUserCreateRequest("alice", "alice@example.com", "Alice#2026x", "SUPER_ADMIN", null),
                Set.of("USER_ADMIN")));
    }

    @Test
    void deleteUser_disablesTheAccountInsteadOfRemovingIt() {
        UserAccount user = user("user-1", "alice", "alice@example.com", UserStatus.ACTIVE);
        when(userAccountRepository.findById("user-1")).thenReturn(Optional.of(user));
        when(userAccountRepository.save(user)).thenReturn(user);

        var response = service.deleteUser("user-1");

        assertThat(response.status()).isEqualTo("DISABLED");
        assertThat(user.getStatus()).isEqualTo(UserStatus.DISABLED);
    }

    @Test
    void deleteUser_rejectsSystemAccount() {
        when(userAccountRepository.findById("builtin-skill-publisher"))
                .thenReturn(Optional.of(systemUser()));

        assertThrows(DomainForbiddenException.class, () -> service.deleteUser("builtin-skill-publisher"));
    }
}
