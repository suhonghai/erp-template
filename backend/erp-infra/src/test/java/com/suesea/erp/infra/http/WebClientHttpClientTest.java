package com.suesea.erp.infra.http;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Map;

import okhttp3.mockwebserver.MockResponse;
import okhttp3.mockwebserver.MockWebServer;
import okhttp3.mockwebserver.RecordedRequest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.reactive.function.client.WebClient;

/**
 * ★ WebClientHttpClient 的测试。
 *
 *   <p>用 MockWebServer（真实的本地 HTTP 服务器）而不是 mock WebClient ——
 *   mock 只能验证「调用了哪个方法」，而这里要验证的是**请求真的发成了什么样**：
 *   URI 对不对、Content-Type 对不对、自定义 header 有没有带上。
 *   这些用 mock 的 WebClient 链式 API 很难断言。
 */
class WebClientHttpClientTest {

    private MockWebServer server;
    private WebClientHttpClient client;

    @BeforeEach
    void setUp() throws Exception {
        server = new MockWebServer();
        server.start();
        client = new WebClientHttpClient(WebClient.create());
    }

    @AfterEach
    void tearDown() throws Exception {
        server.shutdown();
    }

    private String url(String path) {
        return server.url(path).toString();
    }

    @Test
    @DisplayName("GET 成功 → 反序列化后的对象")
    void getReturnsDeserializedBody() {
        server.enqueue(new MockResponse()
                .setResponseCode(200)
                .setHeader("Content-Type", "application/json")
                .setBody("{\"name\":\"erp\",\"size\":3}"));

        Map<?, ?> result = client.get(url("/api/thing"), Map.class);

        // ★ 用 Map<?, ?> 时不能 containsEntry（泛型捕获），按 key 取值断言
        assertThat(result.get("name")).isEqualTo("erp");
        assertThat(result.get("size")).isEqualTo(3);
    }

    @Test
    @DisplayName("★ HTTP 错误状态 → HttpClientException 带状态码与响应体")
    void getOnHttpErrorThrowsWithStatusAndBody() {
        server.enqueue(new MockResponse()
                .setResponseCode(404)
                .setBody("{\"msg\":\"没有这个东西\"}"));

        assertThatThrownBy(() -> client.get(url("/api/missing"), Map.class))
                .isInstanceOf(HttpClientException.class)
                .satisfies(ex -> {
                    HttpClientException e = (HttpClientException) ex;
                    assertThat(e.getStatusCode()).isEqualTo(404);
                    assertThat(e.getResponseBody()).contains("没有这个东西");
                    assertThat(e.getMessage()).contains("404");
                });
    }

    @Test
    @DisplayName("服务端 500 → 同样抛 HttpClientException（状态码 500）")
    void getOnServerErrorThrows() {
        server.enqueue(new MockResponse().setResponseCode(500).setBody("boom"));

        assertThatThrownBy(() -> client.get(url("/api/boom"), Map.class))
                .isInstanceOf(HttpClientException.class)
                .satisfies(ex -> assertThat(((HttpClientException) ex).getStatusCode()).isEqualTo(500));
    }

    @Test
    @DisplayName("★ 连不上服务器 → HttpClientException 带 URI 与 cause（状态码 0）")
    void getOnConnectionFailureThrows() throws Exception {
        // 先关掉服务器，制造连接失败
        server.shutdown();

        assertThatThrownBy(() -> client.get(url("/api/anything"), Map.class))
                .isInstanceOf(HttpClientException.class)
                .satisfies(ex -> {
                    HttpClientException e = (HttpClientException) ex;
                    assertThat(e.getStatusCode()).isZero();
                    assertThat(e.getMessage()).contains("GET").contains("failed");
                    assertThat(e.getCause()).isNotNull();
                });
    }

    @Test
    @DisplayName("★ POST 请求体是 JSON、Content-Type 是 application/json")
    void postSendsJsonBody() throws Exception {
        server.enqueue(new MockResponse()
                .setResponseCode(200)
                .setHeader("Content-Type", "application/json")
                .setBody("{\"ok\":true}"));

        client.post(url("/api/echo"), Map.of("a", 1), Map.class);

        RecordedRequest request = server.takeRequest();
        assertThat(request.getMethod()).isEqualTo("POST");
        assertThat(request.getPath()).isEqualTo("/api/echo");
        assertThat(request.getHeader("Content-Type")).contains(MediaType.APPLICATION_JSON_VALUE);
        assertThat(request.getBody().readUtf8()).contains("\"a\"");
    }

    @Test
    @DisplayName("★ multipart 上传：Content-Type 是 multipart/form-data")
    void postMultipartUsesMultipartContentType() throws Exception {
        server.enqueue(new MockResponse()
                .setResponseCode(200)
                .setHeader("Content-Type", "application/json")
                .setBody("{\"ok\":true}"));

        MultiValueMap<String, Object> parts = new LinkedMultiValueMap<>();
        parts.add("file", "内容");

        client.postMultipart(url("/api/upload"), parts, Map.class);

        RecordedRequest request = server.takeRequest();
        assertThat(request.getMethod()).isEqualTo("POST");
        assertThat(request.getHeader("Content-Type")).startsWith(MediaType.MULTIPART_FORM_DATA_VALUE);
    }

    @Test
    @DisplayName("★ multipart 带自定义 header → 真的透传到了服务端")
    void postMultipartForwardsCustomHeaders() throws Exception {
        server.enqueue(new MockResponse()
                .setResponseCode(200)
                .setHeader("Content-Type", "application/json")
                .setBody("{\"ok\":true}"));

        MultiValueMap<String, Object> parts = new LinkedMultiValueMap<>();
        parts.add("file", "内容");
        HttpHeaders headers = new HttpHeaders();
        headers.set("X-Tenant-Id", "tenant-a");

        client.postMultipart(url("/api/upload"), parts, headers, Map.class);

        RecordedRequest request = server.takeRequest();
        assertThat(request.getHeader("X-Tenant-Id")).isEqualTo("tenant-a");
    }

    @Test
    @DisplayName("isHealthy：200 → true")
    void isHealthyReturnsTrueOnSuccess() {
        server.enqueue(new MockResponse().setResponseCode(200));
        assertThat(client.isHealthy(url("/actuator/health"))).isTrue();
    }

    @Test
    @DisplayName("★ isHealthy：500 → false，而且**不抛异常**（健康检查不该把异常抛出去）")
    void isHealthyReturnsFalseOnError() {
        server.enqueue(new MockResponse().setResponseCode(500));
        assertThat(client.isHealthy(url("/actuator/health"))).isFalse();
    }

    @Test
    @DisplayName("★ isHealthy：连不上 → false，不抛异常")
    void isHealthyReturnsFalseOnConnectionFailure() throws Exception {
        server.shutdown();
        assertThat(client.isHealthy(url("/actuator/health"))).isFalse();
    }
}
