package com.suesea.erp.service;

import com.suesea.erp.dto.CaptchaResponse;
import com.suesea.erp.exception.CaptchaValidationException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.Font;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Generates and verifies the graphical captcha shown on the local login page.
 *
 * <p>The challenge answer is stored in Redis with a short TTL so it survives
 * across nodes. When Redis is unavailable the service degrades to an in-memory
 * store so the login page keeps working instead of failing with a 500.
 */
@Service
public class CaptchaService {

    /** Challenge lifetime in seconds. */
    public static final long EXPIRES_IN_SECONDS = 60;

    private static final String KEY_PREFIX = "captcha:";
    private static final String ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
    private static final int CODE_LENGTH = 4;
    private static final int IMAGE_WIDTH = 120;
    private static final int IMAGE_HEIGHT = 40;
    private static final SecureRandom RANDOM = new SecureRandom();

    private final StringRedisTemplate redisTemplate;

    /** Fallback store used when Redis cannot be reached. */
    private final Map<String, FallbackEntry> fallbackStore = new ConcurrentHashMap<>();

    /** Opportunistic cleanup kicks in once the fallback store grows past this size. */
    private static final int FALLBACK_CLEANUP_THRESHOLD = 64;

    public CaptchaService(StringRedisTemplate redisTemplate) {
        this.redisTemplate = redisTemplate;
    }

    /**
     * Creates a new captcha challenge and returns the rendered image.
     */
    public CaptchaResponse generate() {
        String code = randomCode();
        String captchaId = UUID.randomUUID().toString().replace("-", "");
        store(captchaId, code);

        String image = renderPng(code);
        if (image != null) {
            return new CaptchaResponse(captchaId, image, "png", EXPIRES_IN_SECONDS);
        }
        return new CaptchaResponse(captchaId, renderSvg(code), "svg", EXPIRES_IN_SECONDS);
    }

    /**
     * Verifies the submitted answer. A missing challenge is reported as invalid
     * so a caller cannot silently bypass the check by omitting the captcha id.
     */
    public void verify(String captchaId, String answer) {
        if (!StringUtils.hasText(captchaId) || !StringUtils.hasText(answer)) {
            throw new CaptchaValidationException("验证码错误或已过期");
        }
        String expected = consume(captchaId);
        if (expected == null || !expected.equalsIgnoreCase(answer.trim())) {
            throw new CaptchaValidationException("验证码错误或已过期");
        }
    }

    private void store(String captchaId, String code) {
        try {
            redisTemplate.opsForValue().set(
                    KEY_PREFIX + captchaId,
                    code,
                    EXPIRES_IN_SECONDS,
                    java.util.concurrent.TimeUnit.SECONDS);
            return;
        } catch (RuntimeException ignored) {
            // Redis is unavailable — fall through to the in-memory store.
        }
        fallbackStore.put(captchaId, new FallbackEntry(code, Instant.now().plusSeconds(EXPIRES_IN_SECONDS)));
        // Redis 不可达时过期条目不会被自动清理 → 机会式清理，避免内存无限增长
        if (fallbackStore.size() > FALLBACK_CLEANUP_THRESHOLD) {
            cleanupExpiredFallbackEntries();
        }
    }

    private void cleanupExpiredFallbackEntries() {
        Instant now = Instant.now();
        fallbackStore.entrySet().removeIf(entry -> !entry.getValue().expiresAt().isAfter(now));
    }

    private String consume(String captchaId) {
        String key = KEY_PREFIX + captchaId;
        try {
            // GETDEL（Redis 6.2+，项目要求 Redis 7）：读取与删除原子完成，防并发重复消费
            String value = redisTemplate.opsForValue().getAndDelete(key);
            if (value != null) {
                return value;
            }
            // 兼容 getAndDelete 不可用（旧 Redis / 测试 mock）的情况：键未被删除时才回退 get+delete
            String legacy = redisTemplate.opsForValue().get(key);
            if (legacy != null) {
                redisTemplate.delete(key);
                return legacy;
            }
        } catch (RuntimeException ignored) {
            // Redis is unavailable — fall through to the in-memory store.
        }
        FallbackEntry entry = fallbackStore.remove(captchaId);
        if (entry == null || entry.expiresAt().isBefore(Instant.now())) {
            return null;
        }
        return entry.code();
    }

    private String randomCode() {
        StringBuilder builder = new StringBuilder(CODE_LENGTH);
        for (int i = 0; i < CODE_LENGTH; i++) {
            builder.append(ALPHABET.charAt(RANDOM.nextInt(ALPHABET.length())));
        }
        return builder.toString();
    }

    /**
     * Renders the captcha as a Base64 PNG. Returns {@code null} when the
     * graphics environment cannot produce an image so the caller can fall back
     * to SVG.
     */
    private String renderPng(String code) {
        try {
            BufferedImage image = new BufferedImage(IMAGE_WIDTH, IMAGE_HEIGHT, BufferedImage.TYPE_INT_RGB);
            Graphics2D graphics = image.createGraphics();
            try {
                graphics.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
                graphics.setColor(new Color(245, 247, 250));
                graphics.fillRect(0, 0, IMAGE_WIDTH, IMAGE_HEIGHT);

                for (int i = 0; i < 6; i++) {
                    graphics.setColor(randomColor(200, 240));
                    graphics.drawLine(
                            RANDOM.nextInt(IMAGE_WIDTH), RANDOM.nextInt(IMAGE_HEIGHT),
                            RANDOM.nextInt(IMAGE_WIDTH), RANDOM.nextInt(IMAGE_HEIGHT));
                }
                for (int i = 0; i < 40; i++) {
                    graphics.setColor(randomColor(150, 230));
                    graphics.fillOval(RANDOM.nextInt(IMAGE_WIDTH), RANDOM.nextInt(IMAGE_HEIGHT), 2, 2);
                }

                graphics.setFont(new Font(Font.SANS_SERIF, Font.BOLD, 28));
                int step = IMAGE_WIDTH / (CODE_LENGTH + 1);
                for (int i = 0; i < code.length(); i++) {
                    graphics.setColor(randomColor(20, 130));
                    graphics.drawString(String.valueOf(code.charAt(i)), step * (i + 1) - 10, 30);
                }
            } finally {
                graphics.dispose();
            }

            ByteArrayOutputStream out = new ByteArrayOutputStream();
            if (!ImageIO.write(image, "png", out)) {
                return null;
            }
            return Base64.getEncoder().encodeToString(out.toByteArray());
        } catch (IOException | RuntimeException | Error ignored) {
            return null;
        }
    }

    /**
     * Minimal SVG rendering used when the graphics environment is unavailable.
     */
    private String renderSvg(String code) {
        StringBuilder builder = new StringBuilder();
        builder.append("<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"").append(IMAGE_WIDTH)
                .append("\" height=\"").append(IMAGE_HEIGHT).append("\">")
                .append("<rect width=\"100%\" height=\"100%\" fill=\"#f5f7fa\"/>")
                .append("<text x=\"50%\" y=\"55%\" font-family=\"monospace\" font-size=\"26\" ")
                .append("text-anchor=\"middle\" fill=\"#2f3b52\">")
                .append(code)
                .append("</text></svg>");
        return Base64.getEncoder().encodeToString(builder.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));
    }

    private Color randomColor(int min, int max) {
        int range = max - min;
        return new Color(
                min + RANDOM.nextInt(range),
                min + RANDOM.nextInt(range),
                min + RANDOM.nextInt(range));
    }

    private record FallbackEntry(String code, Instant expiresAt) {
    }
}
