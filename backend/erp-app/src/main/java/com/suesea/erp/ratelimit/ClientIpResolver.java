package com.suesea.erp.ratelimit;

import jakarta.servlet.http.HttpServletRequest;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Resolves the best-effort client IP address from proxy-aware request headers.
 *
 * <p>Only headers coming from a trusted proxy (configured via
 * {@code erp.ratelimit.trusted-proxies}) are honored; otherwise the header can
 * be forged by any client to bypass rate limiting / login throttling. When the
 * peer is trusted, the chain is parsed right-to-left and the first untrusted
 * hop is taken as the real client address.
 */
@Component
public class ClientIpResolver {

    private static final Pattern FORWARDED_FOR_PATTERN = Pattern.compile("for=\"?\\[?([^;,\"]+)\\]?\"?");
    private static final String DEFAULT_TRUSTED_PROXIES =
            "127.0.0.1,::1,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16";

    private final List<TrustedRange> trustedRanges;

    public ClientIpResolver(
            @Value("${erp.ratelimit.trusted-proxies:" + DEFAULT_TRUSTED_PROXIES + "}") String trustedProxies) {
        this.trustedRanges = resolveTrustedRanges(trustedProxies);
    }

    /**
     * 解析受信代理网段。
     *
     * <p>★ 空值 / 空串 / 只有逗号 → **回落到代码默认（回环 + 私网）**。
     *
     * <p>为什么必须回落：生产常把 {@code ERP_RATELIMIT_TRUSTED_PROXIES} 配成空串
     * （compose 里用 {@code ${VAR:-}} 传空、k8s ConfigMap 里写 {@code ""}），
     * 而 Spring 的 {@code ${ENV:默认值}} 占位符只在属性**缺失**时用默认值 ——
     * 属性存在但为空串时拿到的是空串。此时若回落成「不信任任何代理」，
     * {@link #resolve(HttpServletRequest)} 会一律返回 TCP 对端地址：
     * 前面挂 LB 时所有人都是同一个 IP，直接撞上登录限流（anonymous 10/分）
     * 和 IP 限 30 —— 全员被误限。空值不是「关闭信任」，是「用默认信任」。
     */
    private static List<TrustedRange> resolveTrustedRanges(String config) {
        if (config != null && !config.isBlank()) {
            List<TrustedRange> parsed = parseTrustedProxies(config);
            if (!parsed.isEmpty()) {
                return parsed;
            }
        }
        return parseTrustedProxies(DEFAULT_TRUSTED_PROXIES);
    }

    public String resolve(HttpServletRequest request) {
        String remote = normalizeCandidate(request.getRemoteAddr());
        if (!isTrustedProxy(remote)) {
            // 对端不是受信代理：头都可伪造，直接用 TCP 对端地址
            return remote;
        }

        List<String> forwardedHops = extractForwardedFor(request.getHeader("Forwarded"));
        if (!forwardedHops.isEmpty()) {
            return clientFromChain(forwardedHops);
        }

        String xForwardedFor = trimToNull(request.getHeader("X-Forwarded-For"));
        if (xForwardedFor != null) {
            List<String> hops = new ArrayList<>();
            for (String part : xForwardedFor.split(",")) {
                String hop = trimToNull(part);
                if (hop != null) {
                    hops.add(hop);
                }
            }
            if (!hops.isEmpty()) {
                return clientFromChain(hops);
            }
        }

        String xRealIp = trimToNull(request.getHeader("X-Real-IP"));
        if (xRealIp != null) {
            return normalizeCandidate(xRealIp);
        }

        return remote;
    }

    private List<String> extractForwardedFor(String forwardedHeader) {
        List<String> hops = new ArrayList<>();
        if (forwardedHeader == null) {
            return hops;
        }
        Matcher matcher = FORWARDED_FOR_PATTERN.matcher(forwardedHeader);
        while (matcher.find()) {
            String hop = trimToNull(matcher.group(1));
            if (hop != null) {
                hops.add(hop);
            }
        }
        return hops;
    }

    private String clientFromChain(List<String> hops) {
        // 从最右（离服务最近的代理）往左找第一个非受信地址 —— 即真实客户端
        for (int i = hops.size() - 1; i >= 0; i--) {
            String hop = normalizeCandidate(hops.get(i));
            if (!"unknown".equals(hop) && !isTrustedProxy(hop)) {
                return hop;
            }
        }
        return normalizeCandidate(hops.get(0));
    }

    private boolean isTrustedProxy(String ip) {
        if (ip == null || "unknown".equals(ip)) {
            return false;
        }
        int ipv4 = parseIpv4(ip);
        String normalizedIp = normalizeIp(ip);
        for (TrustedRange range : trustedRanges) {
            if (range.ipv4() && ipv4 >= 0) {
                if ((ipv4 & range.mask()) == (range.network() & range.mask())) {
                    return true;
                }
            } else if (!range.ipv4() && range.literal().equals(normalizedIp)) {
                return true;
            }
        }
        return false;
    }

    private static List<TrustedRange> parseTrustedProxies(String config) {
        List<TrustedRange> ranges = new ArrayList<>();
        if (config == null || config.isBlank()) {
            return ranges;
        }
        for (String entry : config.split(",")) {
            String trimmed = entry.trim();
            if (trimmed.isEmpty()) {
                continue;
            }
            String address = trimmed;
            int prefix = -1;
            int slash = trimmed.indexOf('/');
            if (slash >= 0) {
                address = trimmed.substring(0, slash);
                try {
                    prefix = Integer.parseInt(trimmed.substring(slash + 1));
                } catch (NumberFormatException ex) {
                    continue;
                }
            }
            int ipv4 = parseIpv4(address);
            if (ipv4 >= 0) {
                if (prefix < 0) {
                    prefix = 32;
                }
                if (prefix > 32) {
                    continue;
                }
                int mask = prefix == 0 ? 0 : (0xFFFFFFFF << (32 - prefix));
                ranges.add(new TrustedRange(null, ipv4 & mask, mask, true));
            } else if (slash < 0) {
                ranges.add(new TrustedRange(normalizeIp(address), 0, 0, false));
            }
        }
        return ranges;
    }

    private static int parseIpv4(String value) {
        String candidate = value;
        if (candidate.startsWith("::ffff:")) {
            candidate = candidate.substring("::ffff:".length());
        }
        String[] parts = candidate.split("\\.");
        if (parts.length != 4) {
            return -1;
        }
        int result = 0;
        for (String part : parts) {
            if (part.isEmpty() || part.length() > 3) {
                return -1;
            }
            int octet;
            try {
                octet = Integer.parseInt(part);
            } catch (NumberFormatException ex) {
                return -1;
            }
            if (octet < 0 || octet > 255) {
                return -1;
            }
            result = (result << 8) | octet;
        }
        return result;
    }

    private static String normalizeIp(String value) {
        String normalized = value.trim().toLowerCase(Locale.ROOT);
        if (normalized.startsWith("::ffff:")) {
            normalized = normalized.substring("::ffff:".length());
        }
        return normalized;
    }

    private String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() || "unknown".equalsIgnoreCase(trimmed) ? null : trimmed;
    }

    private String normalizeCandidate(String candidate) {
        String normalized = trimToNull(candidate);
        if (normalized == null) {
            return "unknown";
        }
        int zoneIndex = normalized.indexOf('%');
        if (zoneIndex >= 0) {
            normalized = normalized.substring(0, zoneIndex);
        }
        return normalized;
    }

    private record TrustedRange(String literal, int network, int mask, boolean ipv4) {
    }
}
