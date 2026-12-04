package com.iflytek.skillhub.service;

import com.iflytek.skillhub.exception.CaptchaValidationException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;

import java.util.Base64;
import java.util.HashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class CaptchaServiceTest {

    private final StringRedisTemplate redisTemplate = mock(StringRedisTemplate.class);
    @SuppressWarnings("unchecked")
    private final ValueOperations<String, String> valueOps = mock(ValueOperations.class);
    private final Map<String, String> store = new HashMap<>();

    private CaptchaService service;

    @BeforeEach
    void setUp() {
        store.clear();
        when(redisTemplate.opsForValue()).thenReturn(valueOps);
        when(valueOps.get(anyString())).thenAnswer(invocation -> store.get(invocation.getArgument(0, String.class)));
        org.mockito.Mockito.doAnswer(invocation -> {
            store.put(invocation.getArgument(0, String.class), invocation.getArgument(1, String.class));
            return null;
        }).when(valueOps).set(anyString(), anyString(), anyLong(), any(java.util.concurrent.TimeUnit.class));
        when(redisTemplate.delete(anyString())).thenAnswer(invocation -> {
            store.remove(invocation.getArgument(0, String.class));
            return true;
        });
        service = new CaptchaService(redisTemplate);
    }

    @Test
    void generate_returnsRenderedChallenge() {
        var response = service.generate();

        assertThat(response.captchaId()).isNotBlank();
        assertThat(response.expiresIn()).isEqualTo(CaptchaService.EXPIRES_IN_SECONDS);
        assertThat(response.imageType()).isIn("png", "svg");
        assertThat(Base64.getDecoder().decode(response.image())).isNotEmpty();
    }

    @Test
    void verify_withCorrectAnswer_passes() {
        var response = service.generate();
        String answer = store.get("captcha:" + response.captchaId());

        service.verify(response.captchaId(), answer);

        assertThat(store).doesNotContainKey("captcha:" + response.captchaId());
    }

    @Test
    void verify_withWrongAnswer_throws() {
        var response = service.generate();

        assertThrows(CaptchaValidationException.class,
                () -> service.verify(response.captchaId(), "ZZZZ"));
    }

    @Test
    void verify_withUnknownCaptchaId_throws() {
        assertThrows(CaptchaValidationException.class, () -> service.verify("unknown", "1234"));
    }

    @Test
    void verify_withBlankCaptchaId_throws() {
        assertThrows(CaptchaValidationException.class, () -> service.verify(null, "1234"));
        assertThrows(CaptchaValidationException.class, () -> service.verify("  ", "1234"));
    }
}
