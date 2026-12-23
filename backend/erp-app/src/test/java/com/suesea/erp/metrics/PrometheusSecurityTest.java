package com.suesea.erp.metrics;

import com.suesea.erp.TestRedisConfig;
import com.suesea.erp.auth.device.DeviceAuthService;
import com.suesea.erp.domain.namespace.NamespaceMemberRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(TestRedisConfig.class)
class PrometheusSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private NamespaceMemberRepository namespaceMemberRepository;

    @MockitoBean
    private DeviceAuthService deviceAuthService;

    @Test
    void prometheusEndpointShouldNotBeAnonymous() throws Exception {
        mockMvc.perform(get("/actuator/prometheus"))
                .andExpect(status().isUnauthorized());
    }
}
