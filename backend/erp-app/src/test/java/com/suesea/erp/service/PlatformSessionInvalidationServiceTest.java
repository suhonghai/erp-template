package com.suesea.erp.service;

import com.suesea.erp.auth.rbac.PlatformPrincipal;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.data.redis.core.Cursor;
import org.springframework.data.redis.core.ScanOptions;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.session.Session;
import org.springframework.session.SessionRepository;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/**
 * 覆盖 {@link PlatformSessionInvalidationService} 的对外行为：
 * 角色变更后，被改角色的用户的已有会话必须立刻作废，
 * 但操作者自己的会话、以及当前请求正在用的会话不能被误伤。
 */
class PlatformSessionInvalidationServiceTest {

    private static final String NAMESPACE = "erp:session";
    private static final String KEY_PREFIX = NAMESPACE + ":sessions:";
    private static final String PRINCIPAL_ATTRIBUTE = "platformPrincipal";
    private static final String SECURITY_CONTEXT_ATTRIBUTE = "SPRING_SECURITY_CONTEXT";

    @SuppressWarnings("unchecked")
    private final SessionRepository<Session> sessionRepository = mock(SessionRepository.class);
    private final StringRedisTemplate redisTemplate = mock(StringRedisTemplate.class);

    @AfterEach
    void tearDown() {
        RequestContextHolder.resetRequestAttributes();
    }

    // ---------------------------------------------------------------- 行为 1

    @Test
    void invalidateSessionsOf_deletesSessionsOwnedByTargetUser() {
        givenSessions(fixture("target-1", "user-1"), fixture("target-2", "user-1"));

        int invalidated = newService().invalidateSessionsOf("user-1");

        assertThat(invalidated).isEqualTo(2);
        verify(sessionRepository).deleteById("target-1");
        verify(sessionRepository).deleteById("target-2");
    }

    // ---------------------------------------------------------------- 行为 2

    @Test
    void invalidateSessionsOf_neverTouchesSessionsOfOtherUsers() {
        givenSessions(fixture("other-1", "user-2"), fixture("other-2", "user-3"));

        int invalidated = newService().invalidateSessionsOf("user-1");

        assertThat(invalidated).isZero();
        verify(sessionRepository, never()).deleteById(anyString());
    }

    @Test
    void invalidateSessionsOf_ignoresSessionsWithoutPrincipalOrMissingSession() {
        Session withoutPrincipal = mock(Session.class);
        when(withoutPrincipal.<Object>getAttribute(PRINCIPAL_ATTRIBUTE)).thenReturn(null);
        when(sessionRepository.findById("without-principal")).thenReturn(withoutPrincipal);
        when(sessionRepository.findById("ghost")).thenReturn(null);
        givenRedisKeys(List.of(KEY_PREFIX + "without-principal", KEY_PREFIX + "ghost"));

        int invalidated = newService().invalidateSessionsOf("user-1");

        assertThat(invalidated).isZero();
        verify(sessionRepository, never()).deleteById(anyString());
    }

    @Test
    void invalidateSessionsOf_skipsKeysOutsideSessionNamespace() {
        Session target = session("target-1", principalOf("user-1"));
        when(sessionRepository.findById("target-1")).thenReturn(target);
        givenRedisKeys(List.of("other:stuff:abc", KEY_PREFIX + "target-1"));

        int invalidated = newService().invalidateSessionsOf("user-1");

        assertThat(invalidated).isEqualTo(1);
        verify(sessionRepository).deleteById("target-1");
        verify(sessionRepository, never()).deleteById("abc");
    }

    // ---------------------------------------------------------------- 行为 3（回归重点）

    @Test
    void invalidateSessionsOf_doesNotInvalidateTheActorOwnSession() {
        // 操作者正在用 "actor-session"，其身份是 actor-user；被改角色的是 user-1。
        HttpSession actorHttpSession = mock(HttpSession.class);
        when(actorHttpSession.getId()).thenReturn("actor-session");
        givenCurrentRequest(actorHttpSession);
        givenSessions(fixture("actor-session", "actor-user"), fixture("target-1", "user-1"));

        int invalidated = newService().invalidateSessionsOf("user-1");

        assertThat(invalidated).isEqualTo(1);
        verify(sessionRepository).deleteById("target-1");
        // ★ 操作者自己的会话必须完好：既不能被销毁，也不能被摘掉身份
        verify(sessionRepository, never()).deleteById("actor-session");
        verify(actorHttpSession, never()).removeAttribute(anyString());
    }

    @Test
    void invalidateSessionsOf_doesNotInvalidateTheActorOwnSessionEvenWhenActorIsAlsoTarget() {
        HttpSession actorHttpSession = mock(HttpSession.class);
        when(actorHttpSession.getId()).thenReturn("actor-session");
        givenCurrentRequest(actorHttpSession);
        givenSessions(fixture("actor-session", "user-1"));

        int invalidated = newService().invalidateSessionsOf("user-1");

        assertThat(invalidated).isZero();
        verify(sessionRepository, never()).deleteById(anyString());
    }

    // ---------------------------------------------------------------- 行为 4

    @Test
    void invalidateSessionsOf_doesNotDestroyTheCurrentSession_justDetachesIdentity() {
        HttpSession currentHttpSession = mock(HttpSession.class);
        when(currentHttpSession.getId()).thenReturn("self-session");
        givenCurrentRequest(currentHttpSession);
        givenSessions(fixture("self-session", "user-1"));

        int invalidated = newService().invalidateSessionsOf("user-1");

        // 会话不能销毁（销毁会把本次响应顶掉）
        assertThat(invalidated).isZero();
        verify(sessionRepository, never()).deleteById(anyString());
        // 只摘掉身份
        verify(currentHttpSession).removeAttribute(PRINCIPAL_ATTRIBUTE);
        verify(currentHttpSession).removeAttribute(SECURITY_CONTEXT_ATTRIBUTE);
    }

    @Test
    void invalidateSessionsOf_detachIdentityFailure_isSwallowed() {
        HttpSession currentHttpSession = mock(HttpSession.class);
        when(currentHttpSession.getId()).thenReturn("self-session");
        doThrow(new IllegalStateException("boom")).when(currentHttpSession).removeAttribute(anyString());
        givenCurrentRequest(currentHttpSession);
        givenSessions(fixture("self-session", "user-1"));

        assertThatCode(() -> newService().invalidateSessionsOf("user-1")).doesNotThrowAnyException();
    }

    // ---------------------------------------------------------------- 行为 5

    @Test
    void invalidateSessionsOf_withoutSessionRepository_doesNothing() {
        PlatformSessionInvalidationService service =
                new PlatformSessionInvalidationService(null, redisTemplate, NAMESPACE);

        assertThatCode(() -> service.invalidateSessionsOf("user-1")).doesNotThrowAnyException();
        assertThat(service.invalidateSessionsOf("user-1")).isZero();
        verifyNoInteractions(redisTemplate);
    }

    @Test
    void invalidateSessionsOf_withoutRedisTemplate_doesNothing() {
        PlatformSessionInvalidationService service =
                new PlatformSessionInvalidationService(sessionRepository, null, NAMESPACE);

        assertThat(service.invalidateSessionsOf("user-1")).isZero();
        verifyNoInteractions(sessionRepository);
    }

    @Test
    void defaultConstructor_withoutSessionRepository_doesNothing() {
        PlatformSessionInvalidationService service = new PlatformSessionInvalidationService();

        assertThatCode(() -> service.invalidateSessionsOf("user-1")).doesNotThrowAnyException();
        assertThat(service.invalidateSessionsOf("user-1")).isZero();
    }

    @Test
    void objectProviderConstructor_usesProvidedDependencies() {
        @SuppressWarnings("unchecked")
        ObjectProvider<SessionRepository<? extends Session>> repositoryProvider = mock(ObjectProvider.class);
        @SuppressWarnings("unchecked")
        ObjectProvider<StringRedisTemplate> templateProvider = mock(ObjectProvider.class);
        doReturn(sessionRepository).when(repositoryProvider).getIfAvailable();
        when(templateProvider.getIfAvailable()).thenReturn(redisTemplate);
        givenSessions(fixture("target-1", "user-1"));

        PlatformSessionInvalidationService service =
                new PlatformSessionInvalidationService(repositoryProvider, templateProvider, NAMESPACE);

        assertThat(service.invalidateSessionsOf("user-1")).isEqualTo(1);
        verify(sessionRepository).deleteById("target-1");
    }

    @Test
    void objectProviderConstructor_withoutDependencies_doesNothing() {
        @SuppressWarnings("unchecked")
        ObjectProvider<SessionRepository<? extends Session>> repositoryProvider = mock(ObjectProvider.class);
        @SuppressWarnings("unchecked")
        ObjectProvider<StringRedisTemplate> templateProvider = mock(ObjectProvider.class);
        doReturn(null).when(repositoryProvider).getIfAvailable();
        when(templateProvider.getIfAvailable()).thenReturn(null);

        PlatformSessionInvalidationService service =
                new PlatformSessionInvalidationService(repositoryProvider, templateProvider, NAMESPACE);

        assertThat(service.invalidateSessionsOf("user-1")).isZero();
    }

    // ---------------------------------------------------------------- 行为 6

    @Test
    void invalidateSessionsOf_withBlankUserId_returnsZero() {
        givenSessions(fixture("target-1", "user-1"));

        PlatformSessionInvalidationService service = newService();

        assertThat(service.invalidateSessionsOf(null)).isZero();
        assertThat(service.invalidateSessionsOf("")).isZero();
        assertThat(service.invalidateSessionsOf("   ")).isZero();
        verify(sessionRepository, never()).deleteById(anyString());
    }

    // ---------------------------------------------------------------- 健壮性

    @Test
    void invalidateSessionsOf_sessionLookupFailure_isSwallowed() {
        when(sessionRepository.findById("target-1")).thenThrow(new IllegalStateException("redis down"));
        givenRedisKeys(List.of(KEY_PREFIX + "target-1"));

        assertThatCode(() -> newService().invalidateSessionsOf("user-1")).doesNotThrowAnyException();
        verify(sessionRepository, never()).deleteById(anyString());
    }

    @Test
    void invalidateSessionsOf_principalLookupFailure_isSwallowed() {
        Session broken = mock(Session.class);
        when(broken.<Object>getAttribute(PRINCIPAL_ATTRIBUTE)).thenThrow(new IllegalStateException("boom"));
        when(sessionRepository.findById("target-1")).thenReturn(broken);
        givenRedisKeys(List.of(KEY_PREFIX + "target-1"));

        assertThatCode(() -> newService().invalidateSessionsOf("user-1")).doesNotThrowAnyException();
        verify(sessionRepository, never()).deleteById(anyString());
    }

    @Test
    void invalidateSessionsOf_deleteFailure_doesNotAffectOtherSessions() {
        doThrow(new IllegalStateException("boom")).when(sessionRepository).deleteById("target-1");
        givenSessions(fixture("target-1", "user-1"), fixture("target-2", "user-1"));

        int invalidated = newService().invalidateSessionsOf("user-1");

        assertThat(invalidated).isEqualTo(1);
        verify(sessionRepository).deleteById("target-2");
    }

    @Test
    void invalidateSessionsOf_currentSessionLookupFailure_fallsBackToNull() {
        HttpServletRequest request = mock(HttpServletRequest.class);
        when(request.getSession(false)).thenThrow(new IllegalStateException("no request"));
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
        givenSessions(fixture("target-1", "user-1"));

        int invalidated = newService().invalidateSessionsOf("user-1");

        assertThat(invalidated).isEqualTo(1);
        verify(sessionRepository).deleteById("target-1");
    }

    // ---------------------------------------------------------------- helpers

    private PlatformSessionInvalidationService newService() {
        return new PlatformSessionInvalidationService(sessionRepository, redisTemplate, NAMESPACE);
    }

    private void givenCurrentRequest(HttpSession httpSession) {
        HttpServletRequest request = mock(HttpServletRequest.class);
        when(request.getSession(false)).thenReturn(httpSession);
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
    }

    private void givenSessions(SessionFixture... fixtures) {
        List<String> keys = new ArrayList<>();
        for (SessionFixture fixture : fixtures) {
            when(sessionRepository.findById(fixture.sessionId())).thenReturn(fixture.session());
            keys.add(KEY_PREFIX + fixture.sessionId());
        }
        givenRedisKeys(keys);
    }

    private void givenRedisKeys(List<String> keys) {
        Cursor<String> cursor = cursorOf(keys);
        when(redisTemplate.scan(any(ScanOptions.class))).thenReturn(cursor);
    }

    @SuppressWarnings("unchecked")
    private Cursor<String> cursorOf(List<String> keys) {
        Cursor<String> cursor = mock(Cursor.class);
        Iterator<String> iterator = keys.iterator();
        when(cursor.hasNext()).thenAnswer(invocation -> iterator.hasNext());
        when(cursor.next()).thenAnswer(invocation -> iterator.next());
        return cursor;
    }

    private static SessionFixture fixture(String sessionId, String userId) {
        return new SessionFixture(sessionId, session(sessionId, principalOf(userId)));
    }

    private static Session session(String sessionId, PlatformPrincipal principal) {
        Session session = mock(Session.class);
        when(session.<Object>getAttribute(PRINCIPAL_ATTRIBUTE)).thenReturn(principal);
        return session;
    }

    private static PlatformPrincipal principalOf(String userId) {
        return new PlatformPrincipal(userId, userId, userId + "@example.com", null, null, Set.of("USER"));
    }

    private record SessionFixture(String sessionId, Session session) {
    }
}
