package com.suesea.erp.service;

import com.suesea.erp.auth.entity.Role;
import com.suesea.erp.auth.entity.UserRoleBinding;
import com.suesea.erp.auth.local.LocalCredential;
import com.suesea.erp.auth.local.LocalCredentialRepository;
import com.suesea.erp.auth.local.PasswordPolicyValidator;
import com.suesea.erp.auth.repository.RoleRepository;
import com.suesea.erp.auth.repository.UserRoleBindingRepository;
import com.suesea.erp.domain.namespace.GlobalNamespaceMembershipService;
import com.suesea.erp.domain.shared.exception.DomainBadRequestException;
import com.suesea.erp.domain.shared.exception.DomainForbiddenException;
import com.suesea.erp.domain.shared.exception.DomainNotFoundException;
import com.suesea.erp.domain.user.UserAccount;
import com.suesea.erp.domain.user.UserAccountRepository;
import com.suesea.erp.domain.user.UserStatus;
import com.suesea.erp.dto.AdminUserCreateRequest;
import com.suesea.erp.dto.AdminUserMutationResponse;
import com.suesea.erp.dto.AdminUserSummaryResponse;
import com.suesea.erp.dto.PageResponse;
import com.suesea.erp.repository.AdminUserSearchRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeSet;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Administrative user-management application service built around the main
 * search and mutation use cases exposed by the admin API.
 */
@Service
public class AdminUserAppService {

    private static final Set<UserStatus> MANAGEABLE_STATUSES = Set.of(UserStatus.ACTIVE, UserStatus.DISABLED);
    private static final Pattern USERNAME_PATTERN = Pattern.compile("^[A-Za-z0-9_]{3,64}$");
    private static final String DEFAULT_ROLE_CODE = "USER";

    private final AdminUserSearchRepository adminUserSearchRepository;
    private final UserAccountRepository userAccountRepository;
    private final UserRoleBindingRepository userRoleBindingRepository;
    private final RoleRepository roleRepository;
    private final LocalCredentialRepository localCredentialRepository;
    private final PasswordPolicyValidator passwordPolicyValidator;
    private final PasswordEncoder passwordEncoder;
    private final GlobalNamespaceMembershipService globalNamespaceMembershipService;
    private final PlatformSessionInvalidationService sessionInvalidationService;

    public AdminUserAppService(
            AdminUserSearchRepository adminUserSearchRepository,
            UserAccountRepository userAccountRepository,
            UserRoleBindingRepository userRoleBindingRepository,
            RoleRepository roleRepository,
            LocalCredentialRepository localCredentialRepository,
            PasswordPolicyValidator passwordPolicyValidator,
            PasswordEncoder passwordEncoder,
            GlobalNamespaceMembershipService globalNamespaceMembershipService) {
        this(adminUserSearchRepository,
                userAccountRepository,
                userRoleBindingRepository,
                roleRepository,
                localCredentialRepository,
                passwordPolicyValidator,
                passwordEncoder,
                globalNamespaceMembershipService,
                new PlatformSessionInvalidationService());
    }

    @Autowired
    public AdminUserAppService(
            AdminUserSearchRepository adminUserSearchRepository,
            UserAccountRepository userAccountRepository,
            UserRoleBindingRepository userRoleBindingRepository,
            RoleRepository roleRepository,
            LocalCredentialRepository localCredentialRepository,
            PasswordPolicyValidator passwordPolicyValidator,
            PasswordEncoder passwordEncoder,
            GlobalNamespaceMembershipService globalNamespaceMembershipService,
            PlatformSessionInvalidationService sessionInvalidationService) {
        this.adminUserSearchRepository = adminUserSearchRepository;
        this.userAccountRepository = userAccountRepository;
        this.userRoleBindingRepository = userRoleBindingRepository;
        this.roleRepository = roleRepository;
        this.localCredentialRepository = localCredentialRepository;
        this.passwordPolicyValidator = passwordPolicyValidator;
        this.passwordEncoder = passwordEncoder;
        this.globalNamespaceMembershipService = globalNamespaceMembershipService;
        this.sessionInvalidationService = sessionInvalidationService;
    }

    @Transactional(readOnly = true)
    public PageResponse<AdminUserSummaryResponse> listUsers(String search, String status, int page, int size) {
        Pageable pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"));
        Page<UserAccount> result = adminUserSearchRepository.search(
                search,
                StringUtils.hasText(status) ? parseStatus(status) : null,
                pageable
        );
        Map<String, List<String>> rolesByUserId = loadRolesByUserId(
                result.getContent().stream().map(UserAccount::getId).toList());

        List<AdminUserSummaryResponse> items = result.getContent().stream()
                .map(user -> new AdminUserSummaryResponse(
                        user.getId(),
                        resolveDisplayName(user),
                        user.getEmail(),
                        user.getAvatarUrl(),
                        rolesByUserId.getOrDefault(user.getId(), List.of()),
                        user.getStatus().name(),
                        user.getCreatedAt()))
                .toList();

        return new PageResponse<>(items, result.getTotalElements(), result.getNumber(), result.getSize());
    }

    /**
     * Creates a local user account together with its credential and platform role.
     */
    @Transactional
    public AdminUserSummaryResponse createUser(AdminUserCreateRequest request, Set<String> actorPlatformRoles) {
        String username = normalizeUsername(request.username());
        validateUsername(username);
        if (localCredentialRepository.existsByUsernameIgnoreCase(username)) {
            throw new DomainBadRequestException("error.auth.local.username.exists");
        }

        String email = normalizeEmail(request.email());
        if (email != null && userAccountRepository.findByEmailIgnoreCase(email).isPresent()) {
            throw new DomainBadRequestException("error.auth.local.email.exists");
        }

        var passwordErrors = passwordPolicyValidator.validate(request.password());
        if (!passwordErrors.isEmpty()) {
            throw new DomainBadRequestException(passwordErrors.getFirst());
        }

        String roleCode = normalizeAssignableRoleCode(request.role());
        if ("SUPER_ADMIN".equals(roleCode)
                && (actorPlatformRoles == null || !actorPlatformRoles.contains("SUPER_ADMIN"))) {
            throw new DomainForbiddenException("error.admin.user.role.superAdmin.assignDenied");
        }
        Role role = null;
        if (!DEFAULT_ROLE_CODE.equals(roleCode)) {
            role = roleRepository.findByCode(roleCode)
                    .orElseThrow(() -> new DomainBadRequestException("error.admin.user.role.invalid", roleCode));
        }

        String displayName = StringUtils.hasText(request.displayName())
                ? request.displayName().trim()
                : username;
        UserAccount user = new UserAccount("usr_" + UUID.randomUUID(), displayName, email, null);
        user.setStatus(UserStatus.ACTIVE);
        userAccountRepository.saveAndFlush(user);

        localCredentialRepository.save(new LocalCredential(
                user.getId(),
                username,
                passwordEncoder.encode(request.password())
        ));
        if (role != null) {
            userRoleBindingRepository.save(new UserRoleBinding(user.getId(), role));
        }
        globalNamespaceMembershipService.ensureMember(user.getId());

        UserAccount persisted = userAccountRepository.findById(user.getId()).orElse(user);
        return new AdminUserSummaryResponse(
                persisted.getId(),
                persisted.getDisplayName(),
                persisted.getEmail(),
                persisted.getAvatarUrl(),
                role == null ? List.of(DEFAULT_ROLE_CODE) : List.of(roleCode),
                persisted.getStatus().name(),
                persisted.getCreatedAt()
        );
    }

    /**
     * Soft-deletes a user by disabling the account so that historical data stays intact.
     */
    @Transactional
    public AdminUserMutationResponse deleteUser(String userId) {
        return updateUserStatus(userId, "DISABLED");
    }

    @Transactional
    public AdminUserMutationResponse updateUserRole(String userId, String roleCode, Set<String> actorPlatformRoles) {
        UserAccount user = loadUser(userId);
        rejectSystemAccountMutation(user);
        String normalizedRoleCode = normalizeRoleCode(roleCode);

        if ("SUPER_ADMIN".equals(normalizedRoleCode)
                && (actorPlatformRoles == null || !actorPlatformRoles.contains("SUPER_ADMIN"))) {
            throw new DomainForbiddenException("error.admin.user.role.superAdmin.assignDenied");
        }

        userRoleBindingRepository.deleteByUserId(user.getId());

        if (!"USER".equals(normalizedRoleCode)) {
            Role role = roleRepository.findByCode(normalizedRoleCode)
                    .orElseThrow(() -> new DomainBadRequestException("error.admin.user.role.invalid", roleCode));
            userRoleBindingRepository.save(new UserRoleBinding(user.getId(), role));
        }

        /*
         * ★ 角色变了 → 该用户的旧会话必须作废。
         *   会话里存的是**登录那一刻**的角色与权限码快照，角色改动不会自动同步过去；
         *   不作废的话，被降权的人会拿着旧权限继续用（该拒的没拒），
         *   被提权的人要等重新登录才生效 —— 表现就是「权限改了却没反应」或者
         *   莫名其妙的 403 / 401。
         */
        sessionInvalidationService.invalidateSessionsOf(user.getId());

        return new AdminUserMutationResponse(user.getId(), normalizedRoleCode, user.getStatus().name());
    }

    @Transactional
    public AdminUserMutationResponse updateUserStatus(String userId, String status) {
        UserAccount user = loadUser(userId);
        rejectSystemAccountMutation(user);
        UserStatus nextStatus = parseManageableStatus(status);
        user.setStatus(nextStatus);
        userAccountRepository.save(user);
        return new AdminUserMutationResponse(user.getId(), null, nextStatus.name());
    }

    private UserStatus parseManageableStatus(String status) {
        UserStatus parsedStatus = parseStatus(status);
        if (!MANAGEABLE_STATUSES.contains(parsedStatus)) {
            throw new DomainBadRequestException("error.admin.user.status.unsupported");
        }
        return parsedStatus;
    }

    private UserStatus parseStatus(String status) {
        try {
            return UserStatus.valueOf(status.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new DomainBadRequestException("error.admin.user.status.invalid", status);
        }
    }

    private String normalizeRoleCode(String roleCode) {
        if (!StringUtils.hasText(roleCode)) {
            throw new DomainBadRequestException("error.admin.user.role.invalid", roleCode);
        }
        return roleCode.trim().toUpperCase(Locale.ROOT);
    }

    private String normalizeAssignableRoleCode(String roleCode) {
        if (!StringUtils.hasText(roleCode)) {
            return DEFAULT_ROLE_CODE;
        }
        return roleCode.trim().toUpperCase(Locale.ROOT);
    }

    private String normalizeUsername(String username) {
        return username == null ? "" : username.trim().toLowerCase(Locale.ROOT);
    }

    private String normalizeEmail(String email) {
        if (!StringUtils.hasText(email)) {
            return null;
        }
        return email.trim().toLowerCase(Locale.ROOT);
    }

    private void validateUsername(String username) {
        if (!USERNAME_PATTERN.matcher(username).matches()) {
            throw new DomainBadRequestException("error.auth.local.username.invalid");
        }
    }

    /**
     * Falls back to the local credential username when the account has no display name.
     */
    private String resolveDisplayName(UserAccount user) {
        if (StringUtils.hasText(user.getDisplayName())) {
            return user.getDisplayName();
        }
        return localCredentialRepository.findByUserId(user.getId())
                .map(LocalCredential::getUsername)
                .orElse(user.getId());
    }

    private Map<String, List<String>> loadRolesByUserId(List<String> userIds) {
        if (userIds.isEmpty()) {
            return Map.of();
        }
        Map<String, List<String>> explicitRolesByUserId = userRoleBindingRepository.findByUserIdIn(userIds).stream()
                .collect(Collectors.groupingBy(
                        UserRoleBinding::getUserId,
                        Collectors.mapping(binding -> binding.getRole().getCode(),
                                Collectors.collectingAndThen(Collectors.toList(),
                                        roles -> roles.stream().sorted().toList()))));
        return userIds.stream().collect(Collectors.toMap(
                userId -> userId,
                userId -> withDefaultUserRole(explicitRolesByUserId.getOrDefault(userId, List.of())).stream()
                        .sorted()
                        .toList()
        ));
    }

    private Set<String> withDefaultUserRole(List<String> roles) {
        Set<String> resolvedRoles = new TreeSet<>();
        if (roles != null) {
            resolvedRoles.addAll(roles);
        }
        if (resolvedRoles.isEmpty()) {
            resolvedRoles.add("USER");
        }
        return Set.copyOf(resolvedRoles);
    }

    private UserAccount loadUser(String userId) {
        return userAccountRepository.findById(userId)
                .orElseThrow(() -> new DomainNotFoundException("error.admin.user.notFound", userId));
    }

    private void rejectSystemAccountMutation(UserAccount user) {
        if (user.isSystemAccount()) {
            throw new DomainForbiddenException("error.admin.user.systemAccount.immutable");
        }
    }
}
