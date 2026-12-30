package com.suesea.erp.ratelimit;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * 单测：{@link ClientIpResolver} 从转发头里解析出来的客户端 IP 必须是真的那一个。
 *
 * <p>覆盖三件最容易出事的事：
 * <ol>
 *   <li>单跳：受信代理后面的唯一一跳就是要认的客户端地址；</li>
 *   <li>多跳链：客户端可以自己编最左边的值 —— 链要从右往左找第一个非受信地址；</li>
 *   <li>伪造：X-Forwarded-For 与 RFC 7239 的 Forwarded 都是客户端可控的头，
 *       对端不是受信代理时一个都不能采信。</li>
 * </ol>
 */
class ClientIpResolverTest {

    /**
     * 与代码默认（DEFAULT_TRUSTED_PROXIES）一致：回环 + 私网段。
     */
    private static final String TRUSTED_PROXIES =
            "127.0.0.1,::1,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16";

    private final ClientIpResolver resolver = new ClientIpResolver(TRUSTED_PROXIES);

    private static MockHttpServletRequest requestFrom(String remoteAddr) {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/v1/whoami");
        request.setRemoteAddr(remoteAddr);
        return request;
    }

    @Test
    void resolve_returnsOnlyUntrustedHop_whenPeerIsTrustedProxyAndChainHasOneHop() {
        MockHttpServletRequest request = requestFrom("10.0.0.5");
        request.addHeader("X-Forwarded-For", "203.0.113.10");

        assertThat(resolver.resolve(request)).isEqualTo("203.0.113.10");
    }

    @Test
    void resolve_skipsForgedLeftmostValue_whenXffChainHasMultipleHops() {
        MockHttpServletRequest request = requestFrom("10.0.0.5");
        // 最左的 198.51.100.7 是客户端自己编的 —— 从右往左找第一个非受信地址
        request.addHeader("X-Forwarded-For", "198.51.100.7, 203.0.113.20, 10.0.0.9");

        assertThat(resolver.resolve(request)).isEqualTo("203.0.113.20");
    }

    @Test
    void resolve_ignoresForgedXffAndForwarded_whenPeerIsNotTrustedProxy() {
        MockHttpServletRequest request = requestFrom("198.51.100.200");
        request.addHeader("X-Forwarded-For", "203.0.113.99");
        request.addHeader("Forwarded", "for=203.0.113.99");

        // 对端不可信 → 头全部不可信，只能用 TCP 对端地址
        assertThat(resolver.resolve(request)).isEqualTo("198.51.100.200");
    }

    @Test
    void resolve_prefersForwardedChainAndSkipsForgedLeftmostHop_whenBothHeadersPresent() {
        MockHttpServletRequest request = requestFrom("10.0.0.5");
        // X-Forwarded-For 与 Forwarded 同时存在时，实现以 Forwarded 为准（RFC 7239 的链更可信），
        // 客户端可控的最左值 198.51.100.7 同样要被跳过 —— 结果必须是真实客户端 203.0.113.30
        request.addHeader("X-Forwarded-For", "203.0.113.99");
        request.addHeader("Forwarded", "for=198.51.100.7, for=203.0.113.30, for=10.0.0.9");

        assertThat(resolver.resolve(request)).isEqualTo("203.0.113.30");
    }
}
