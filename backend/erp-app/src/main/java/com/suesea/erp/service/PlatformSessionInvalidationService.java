package com.suesea.erp.service;

import com.suesea.erp.auth.rbac.PlatformPrincipal;
import jakarta.servlet.http.HttpSession;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.Cursor;
import org.springframework.data.redis.core.ScanOptions;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.session.Session;
import org.springframework.session.SessionRepository;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/**
 * 让某个用户的登录会话在角色变更后立刻失效。
 *
 * <p><b>为什么需要它：</b>
 * 本项目是 <b>Session 鉴权</b>（浏览器登录没有 token）。登录时把当时的角色与权限码
 * 算好存进会话的 {@code SPRING_SECURITY_CONTEXT}（见
 * {@code PlatformSessionService#establishSession}）。之后角色被改动，
 * <strong>已存在的会话不会自动同步</strong> —— 它们会一直带着旧权限：
 * <ul>
 *   <li>被降权的人 → 该访问的接口返回 403，前端跳 {@code /401}，但他并没做错什么；</li>
 *   <li>被提权的人 → 新权限要等下次登录才生效。</li>
 * </ul>
 * 所以角色一变，就必须把该用户的会话作废。
 *
 * <p><b>怎么找到某个用户的会话：</b>
 * 会话存在 Redis（{@code <namespace>:sessions:<sessionId>}），每个会话 hash 里存着
 * {@code sessionAttr:platformPrincipal}，里面带 userId。
 * <p>
 * ★ Spring Session 的公开接口里<b>没有</b>「列出全部会话」的方法，
 * {@code findByPrincipalName} 又依赖 principal 索引 —— 本项目没建这个索引
 * （Redis 里只有裸的会话 hash）。所以这里的做法是：
 * <b>扫 Redis 的会话键拿到 sessionId → findById 读出身份 → 匹配 userId → deleteById</b>。
 * <p>
 * ★ 扫描代价与「当前在线会话数」成正比 —— 角色变更是低频管理操作，可以接受；
 * 会话数涨到几千以后应该改成按 userId 建会话索引。
 */
@Service
public class PlatformSessionInvalidationService {

    private static final Logger log = LoggerFactory.getLogger(PlatformSessionInvalidationService.class);

    /** 会话里存放 {@link PlatformPrincipal} 的属性名（与 PlatformSessionService 一致）。 */
    private static final String PRINCIPAL_ATTRIBUTE = "platformPrincipal";

    private final SessionRepository<? extends Session> sessionRepository;
    private final StringRedisTemplate redisTemplate;
    private final String sessionNamespace;

    /**
     * ★ 会话仓储与 Redis 模板都是**可选依赖**：
     *   测试环境把 Redis 与 Session 的自动配置排除了（application-test.yml），
     *   必需注入会让整个 Spring 上下文起不来。
     *   拿不到就退化成「不做任何会话作废」，不影响其它功能。
     */
    @Autowired
    public PlatformSessionInvalidationService(ObjectProvider<SessionRepository<? extends Session>> sessionRepositoryProvider,
                                              ObjectProvider<StringRedisTemplate> redisTemplateProvider,
                                              @Value("${spring.session.data.redis.namespace:erp:session}")
                                              String sessionNamespace) {
        this(sessionRepositoryProvider.getIfAvailable(),
                redisTemplateProvider.getIfAvailable(),
                sessionNamespace);
    }

    /**
     * 包内可见：让同包的单元测试能直接注入假的会话仓储与 Redis 模板。
     */
    PlatformSessionInvalidationService(SessionRepository<? extends Session> sessionRepository,
                                      StringRedisTemplate redisTemplate,
                                      String sessionNamespace) {
        this.sessionRepository = sessionRepository;
        this.redisTemplate = redisTemplate;
        this.sessionNamespace = sessionNamespace;
    }

    /**
     * 供单元测试直接 new 出服务时使用：没有会话仓储 → 什么都不做。
     */
    PlatformSessionInvalidationService() {
        // 显式转型消歧：下面还有一个 (ObjectProvider, ObjectProvider, String) 构造器
        this((SessionRepository<? extends Session>) null, (StringRedisTemplate) null, "erp:session");
    }

    /**
     * 角色变更后调用：作废该用户的会话。
     *
     * <p>★ 当前请求正在用的那个会话<strong>不销毁</strong>（销毁会把本次响应顶掉，
     * 管理端保存时直接报错），只把它身上的身份摘掉 —— 下一次请求就变成未登录，
     * 前端自然回到登录页。
     *
     * @return 实际作废的会话数
     */
    public int invalidateSessionsOf(String userId) {
        return invalidateUserSessions(userId, true);
    }

    /**
     * 改密码后调用：作废该用户的**其他**会话，保留当前请求正在用的会话
     * （不销毁也不摘身份 —— 当前用户刚改完密码，应该继续停留在系统里）。
     */
    public int invalidateOtherSessionsOf(String userId) {
        return invalidateUserSessions(userId, false);
    }

    private int invalidateUserSessions(String userId, boolean detachCurrent) {
        if (!StringUtils.hasText(userId) || sessionRepository == null || redisTemplate == null) {
            return 0;
        }
        HttpSession currentHttpSession = currentHttpSession();
        String currentSessionId = currentHttpSession == null ? null : currentHttpSession.getId();

        int invalidated = 0;
        int scanned = 0;
        // 扫出 Redis 里所有会话的键（只看键名，不读值），再逐个读身份、比对 userId
        String keyPrefix = sessionNamespace + ":sessions:";
        ScanOptions options = ScanOptions.scanOptions().match(keyPrefix + "*").count(200).build();
        try (Cursor<String> cursor = redisTemplate.scan(options)) {
            while (cursor.hasNext()) {
                // ★ scan 返回的是**完整键名**（erp:session:sessions:<uuid>），
                //   不是 sessionId 本身 —— 要把前缀去掉才能拿去 findById。
                String key = cursor.next();
                if (!key.startsWith(keyPrefix)) {
                    continue;
                }
                String sessionId = key.substring(keyPrefix.length());
                scanned++;
                Session session = findSession(sessionId);
                if (session == null || !isOwnedBy(session, userId)) {
                    // 不是这个用户的会话 → 不碰
                    // ★ 归属判断必须在「当前会话」判断之前：
                    //   当前会话往往是**操作者**的会话（给别人改角色时），
                    //   先判当前会话会把操作者自己踢下线。
                    continue;
                }
                if (sessionId.equals(currentSessionId)) {
                    if (detachCurrent) {
                        // 目标就是操作者自己（管理员给自己降权）：
                        // 只摘身份，不销毁会话 —— 销毁会把本次响应顶掉。
                        detachIdentity(currentHttpSession);
                    }
                    // 改密码场景：当前会话原样保留
                    continue;
                }
                try {
                    sessionRepository.deleteById(sessionId);
                    invalidated++;
                } catch (RuntimeException ex) {
                    log.warn("作废会话失败 userId={} sessionId={}", userId, sessionId, ex);
                }
            }
        } catch (RuntimeException ex) {
            // Redis 不可达时不让会话扫描异常拖垮调用方（如改密码已落库）
            log.warn("扫描会话失败 userId={}", userId, ex);
        }
        log.info("处理用户会话 userId={} detachCurrent={} scanned={} invalidated={}",
                userId, detachCurrent, scanned, invalidated);
        return invalidated;
    }

    private Session findSession(String sessionId) {
        try {
            return sessionRepository.findById(sessionId);
        } catch (RuntimeException ex) {
            return null;
        }
    }

    /**
     * 把会话里的身份信息摘掉（principal + SecurityContext），会话本身保留。
     * 下一次请求就没有身份了 → 401 → 前端回登录页。
     */
    private void detachIdentity(HttpSession httpSession) {
        if (httpSession == null) {
            return;
        }
        try {
            httpSession.removeAttribute(PRINCIPAL_ATTRIBUTE);
            httpSession.removeAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY);
        } catch (RuntimeException ex) {
            log.warn("摘除会话身份失败 sessionId={}", httpSession.getId(), ex);
        }
    }

    private boolean isOwnedBy(Session session, String userId) {
        try {
            Object principal = session.getAttribute(PRINCIPAL_ATTRIBUTE);
            return principal instanceof PlatformPrincipal platformPrincipal
                    && userId.equals(platformPrincipal.userId());
        } catch (RuntimeException ex) {
            // 会话可能刚好被别人作废
            return false;
        }
    }

    private HttpSession currentHttpSession() {
        ServletRequestAttributes attributes = currentRequestAttributes();
        if (attributes == null) {
            return null;
        }
        try {
            return attributes.getRequest().getSession(false);
        } catch (IllegalStateException ex) {
            return null;
        }
    }

    private ServletRequestAttributes currentRequestAttributes() {
        var attributes = RequestContextHolder.getRequestAttributes();
        return attributes instanceof ServletRequestAttributes servletAttributes ? servletAttributes : null;
    }
}
