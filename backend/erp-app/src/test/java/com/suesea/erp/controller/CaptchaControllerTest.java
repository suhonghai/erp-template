package com.suesea.erp.controller;

import com.suesea.erp.TestRedisConfig;
import com.suesea.erp.dto.CaptchaResponse;
import com.suesea.erp.service.CaptchaService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(TestRedisConfig.class)
class CaptchaControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private CaptchaService captchaService;

    @Test
    void captcha_isPubliclyAccessible() throws Exception {
        when(captchaService.generate())
                .thenReturn(new CaptchaResponse("cid-1", "aW1n", "png", 60));

        mockMvc.perform(get("/api/v1/auth/captcha"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.captchaId").value("cid-1"))
                .andExpect(jsonPath("$.data.image").value("aW1n"))
                .andExpect(jsonPath("$.data.expiresIn").value(60));
    }
}
