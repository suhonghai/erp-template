package com.suesea.erp.contract;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.io.InputStream;
import java.lang.reflect.Method;
import java.lang.reflect.Parameter;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.stream.Collectors;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.dataformat.yaml.YAMLFactory;

/**
 * ★ 接口契约一致性测试（契约先行的守门人）。
 *
 * <p><b>为什么要有这个测试</b>：契约文件 {@code contracts/openapi.yaml} 是前端 / 后端 / 测试三方
 * 共用的唯一事实来源。如果后端改了接口而没人同步契约，前端会照着旧契约开发、测试会照着旧契约断言，
 * 问题一路带到线上才暴露。
 *
 * <p><b>核心是双向比对</b>：
 * <ol>
 *   <li>契约里有、Controller 里没有 → 契约描述了不存在的接口 → <b>失败</b></li>
 *   <li>Controller 里有、契约里没有 → 接口改了没同步契约 → <b>失败</b>（这一条最关键，
 *       只做第 1 条的话，实现新增接口时契约不会报警）</li>
 * </ol>
 *
 * <p><b>这个测试为什么和「写实现的人」分开写</b>：写实现的人会不自觉地让测试迁就实现；
 * 而只依据「契约 + 注解这类结构性事实」写的测试，才能真正挡住实现与契约的偏离。
 *
 * <p>不依赖 Spring 容器（纯反射 + YAML 解析），跑得快，可以在每次提交前执行。
 */
class OpenApiContractTest {

    /**
     * 定位契约文件：从当前工作目录逐级向上找 contracts/openapi.yaml。
     *
     * <p>★ 为什么不用固定相对路径：surefire 跑测试时的工作目录是**模块目录**（erp-app/），
     * 而 IDE 里跑又是仓库根目录 —— 写死 "../contracts" 换个地方跑就找不到文件。
     */
    private static Path locateContract() {
        Path dir = Paths.get("").toAbsolutePath();
        while (dir != null) {
            Path candidate = dir.resolve("contracts").resolve("openapi.yaml");
            if (Files.exists(candidate)) {
                return candidate;
            }
            dir = dir.getParent();
        }
        throw new IllegalStateException(
                "找不到 contracts/openapi.yaml（已从当前目录逐级向上查找）—— 请运行 python3 scripts/gen-contract.py");
    }

    /** 被扫描的 Controller 包（与生成脚本 scripts/gen-contract.py 保持一致）。 */
    private static final String[] CONTROLLER_PACKAGES = {
            "com.suesea.erp.controller",
            "com.suesea.erp.controller.admin",
            "com.suesea.erp.controller.portal",
    };

    // ---------------------------------------------------------------- 契约读取

    private static JsonNode loadContract() throws IOException {
        Path contractPath = locateContract();
        try (InputStream in = Files.newInputStream(contractPath)) {
            return new ObjectMapper(new YAMLFactory()).readTree(in);
        }
    }

    // ---------------------------------------------------- Controller 实际映射扫描

    /** 从实际 Controller 里扫出的「路径 + 方法」组合。 */
    private record ActualEndpoint(String path, String method) {
    }

    private static Set<ActualEndpoint> scanActualEndpoints() {
        Set<ActualEndpoint> result = new LinkedHashSet<>();
        for (String pkg : CONTROLLER_PACKAGES) {
            // 扫描 classpath 下该包的 Controller 类
            Path root = Paths.get("target", "classes");
            Path dir = root.resolve(pkg.replace('.', '/'));
            if (!Files.isDirectory(dir)) {
                continue;
            }
            try (var stream = Files.walk(dir)) {
                stream.filter(p -> p.toString().endsWith("Controller.class"))
                        .forEach(p -> {
                            String className = p.toString()
                                    .replace(root.toString() + "/", "")
                                    .replace(".class", "")
                                    .replace('/', '.');
                            try {
                                Class<?> clazz = Class.forName(className);
                                collectEndpoints(clazz, result);
                            } catch (ClassNotFoundException ignored) {
                                // 类文件不在 classpath（正常，忽略）
                            }
                        });
            } catch (IOException ignored) {
                // 目录不存在时跳过
            }
        }
        return result;
    }

    private static void collectEndpoints(Class<?> clazz, Set<ActualEndpoint> out) {
        if (!clazz.isAnnotationPresent(RestController.class)) {
            return;
        }
        RequestMapping classMapping = clazz.getAnnotation(RequestMapping.class);
        // ★ 类级 @RequestMapping 可能是**数组**（多基路径），
        //   例如 @RequestMapping({"/api/v1", "/api/web"}) —— 只取第一个会漏掉另一半接口。
        String[] bases = classMapping == null || classMapping.value().length == 0
                ? new String[] {""}
                : classMapping.value();
        for (Method method : clazz.getDeclaredMethods()) {
            String verb = verbOf(method);
            if (verb == null) {
                continue;
            }
            String[] values = valuesOf(method);
            for (String base : bases) {
                if (values.length == 0) {
                    out.add(new ActualEndpoint(base, verb));
                    continue;
                }
                for (String value : values) {
                    out.add(new ActualEndpoint(base + value, verb));
                }
            }
        }
    }

    private static String verbOf(Method method) {
        if (method.isAnnotationPresent(GetMapping.class)) {
            return "get";
        }
        if (method.isAnnotationPresent(PostMapping.class)) {
            return "post";
        }
        if (method.isAnnotationPresent(PutMapping.class)) {
            return "put";
        }
        if (method.isAnnotationPresent(DeleteMapping.class)) {
            return "delete";
        }
        if (method.isAnnotationPresent(PatchMapping.class)) {
            return "patch";
        }
        return null;
    }

    private static String[] valuesOf(Method method) {
        for (var annotation : method.getAnnotations()) {
            if (annotation instanceof GetMapping get) {
                return get.value();
            }
            if (annotation instanceof PostMapping post) {
                return post.value();
            }
            if (annotation instanceof PutMapping put) {
                return put.value();
            }
            if (annotation instanceof DeleteMapping delete) {
                return delete.value();
            }
            if (annotation instanceof PatchMapping patch) {
                return patch.value();
            }
        }
        return new String[0];
    }

    // ------------------------------------------------------------ 契约里的端点

    private static Set<ActualEndpoint> contractEndpoints(JsonNode contract) {
        Set<ActualEndpoint> result = new LinkedHashSet<>();
        JsonNode paths = contract.path("paths");
        paths.fieldNames().forEachRemaining(path -> {
            JsonNode item = paths.get(path);
            item.fieldNames().forEachRemaining(verb -> {
                if (item.get(verb).isObject()) {
                    result.add(new ActualEndpoint(path, verb));
                }
            });
        });
        return result;
    }

    // ------------------------------------------------------------------ 用例

    @Test
    @DisplayName("契约文件本身可解析，且结构完整")
    void contractFileIsWellFormed() throws IOException {
        JsonNode contract = loadContract();
        assertThat(contract.path("openapi").asText()).isNotBlank();
        assertThat(contract.path("info").path("title").asText()).isNotBlank();
        assertThat(contract.path("paths").isObject()).isTrue();
        assertThat(contract.path("paths").size()).as("契约里至少要有接口").isGreaterThan(10);
        assertThat(contract.path("components").path("schemas").isObject()).isTrue();
    }

    @Test
    @DisplayName("★ 契约路径 ↔ Controller 实际映射：双向一致")
    void contractPathsMatchActualControllers() throws IOException {
        JsonNode contract = loadContract();
        Set<ActualEndpoint> actual = scanActualEndpoints();
        Set<ActualEndpoint> declared = contractEndpoints(contract);

        assertThat(actual).as("应该能扫到 Controller 里的接口").isNotEmpty();

        // ① 契约里有、实际没有 → 契约描述了不存在的接口
        List<String> onlyInContract = difference(declared, actual);
        assertThat(onlyInContract)
                .as("★ 契约里描述了、但代码里不存在的接口（契约过时或实现缺失）：\n%s",
                        String.join("\n", onlyInContract))
                .isEmpty();

        // ② 实际有、契约里没有 → 接口改了没同步契约（最关键的一条）
        List<String> onlyInCode = difference(actual, declared);
        assertThat(onlyInCode)
                .as("★ 代码里有、但契约里没描述的接口（改了接口没同步契约，请运行 "
                        + "python3 scripts/gen-contract.py）：\n%s", String.join("\n", onlyInCode))
                .isEmpty();
    }

    @Test
    @DisplayName("★ 同一路径下的 HTTP 方法集合一致")
    void httpMethodsMatchPerPath() throws IOException {
        JsonNode contract = loadContract();
        Set<ActualEndpoint> actual = scanActualEndpoints();
        Set<ActualEndpoint> declared = contractEndpoints(contract);

        Map<String, Set<String>> actualByPath = groupByPath(actual);
        Map<String, Set<String>> declaredByPath = groupByPath(declared);

        for (Map.Entry<String, Set<String>> entry : declaredByPath.entrySet()) {
            assertThat(actualByPath.get(entry.getKey()))
                    .as("路径 %s 的 HTTP 方法不一致", entry.getKey())
                    .isNotNull()
                    .containsExactlyInAnyOrderElementsOf(entry.getValue());
        }
    }

    @Test
    @DisplayName("★ 契约里的 requestBody schema 字段 ↔ Java DTO 字段一致")
    void requestBodySchemasMatchDtoFields() throws IOException {
        JsonNode contract = loadContract();
        JsonNode schemas = contract.path("components").path("schemas");

        List<String> mismatches = new ArrayList<>();
        JsonNode paths = contract.path("paths");
        paths.fieldNames().forEachRemaining(path -> {
            JsonNode item = paths.get(path);
            item.fieldNames().forEachRemaining(verb -> {
                JsonNode op = item.get(verb);
                if (!op.isObject() || !op.has("requestBody")) {
                    return;
                }
                JsonNode schema = op.path("requestBody")
                        .path("content").path("application/json").path("schema");
                String ref = schema.path("$ref").asText(null);
                if (ref == null) {
                    return;
                }
                String dtoName = ref.substring(ref.lastIndexOf('/') + 1);
                JsonNode dtoSchema = schemas.path(dtoName);
                assertThat(dtoSchema.isObject())
                        .as("契约引用了不存在的 schema：%s", dtoName)
                        .isTrue();
                Set<String> contractFields = fieldNames(dtoSchema);
                Set<String> codeFields = recordComponents(dtoName);
                if (codeFields != null && !contractFields.equals(codeFields)) {
                    mismatches.add(dtoName + "：契约=" + contractFields + " 代码=" + codeFields);
                }
            });
        });
        assertThat(mismatches)
                .as("★ 请求体字段与 DTO 不一致：\n%s", String.join("\n", mismatches))
                .isEmpty();
    }

    @Test
    @DisplayName("★ 契约里的必填字段 ↔ DTO 上的 @NotBlank/@NotNull 一致")
    void requiredFieldsMatchDtoAnnotations() throws IOException {
        JsonNode contract = loadContract();
        JsonNode schemas = contract.path("components").path("schemas");

        List<String> mismatches = new ArrayList<>();
        for (String dtoName : fieldNames(schemas).stream().sorted().toList()) {
            JsonNode dtoSchema = schemas.path(dtoName);
            Set<String> required = new LinkedHashSet<>();
            dtoSchema.path("required").fieldNames()
                    .forEachRemaining(required::add);
            Set<String> codeRequired = recordRequiredComponents(dtoName);
            if (codeRequired == null) {
                continue;
            }
            if (!required.equals(codeRequired)) {
                mismatches.add(dtoName + "：契约必填=" + required + " 代码必填=" + codeRequired);
            }
        }
        assertThat(mismatches)
                .as("★ 必填字段与 DTO 注解不一致：\n%s", String.join("\n", mismatches))
                .isEmpty();
    }

    @Test
    @DisplayName("★ 契约自洽：所有 $ref 都能解析到真实存在的 schema")
    void everyRefResolvesToAnExistingSchema() throws IOException {
        JsonNode contract = loadContract();
        Set<String> declared = new TreeSet<>();
        contract.path("components").path("schemas").fieldNames()
                .forEachRemaining(declared::add);

        List<String> dangling = new ArrayList<>();
        collectRefs(contract, declared, dangling);

        assertThat(dangling)
                .as("★ 契约里有指向不存在 schema 的 $ref —— "
                        + "**任何 OpenAPI 工具（Swagger UI / oasdiff / 代码生成器）都加载不了这份契约**：\n%s",
                        String.join("\n", dangling))
                .isEmpty();
    }

    /**
     * 递归收集契约里所有指向 components/schemas 的 $ref，并检查目标是否存在。
     */
    private static void collectRefs(JsonNode node, Set<String> declared, List<String> dangling) {
        if (node.isObject()) {
            node.fieldNames().forEachRemaining(key -> {
                JsonNode value = node.get(key);
                if ("$ref".equals(key) && value.isTextual()) {
                    String ref = value.asText();
                    if (ref.startsWith("#/components/schemas/")) {
                        String name = ref.substring(ref.lastIndexOf('/') + 1);
                        if (!declared.contains(name)) {
                            dangling.add(ref);
                        }
                    }
                } else {
                    collectRefs(value, declared, dangling);
                }
            });
        } else if (node.isArray()) {
            node.forEach(child -> collectRefs(child, declared, dangling));
        }
    }

    @Test
    @DisplayName("★ 每个 200 响应都套着统一响应包 ApiResponse")
    void everySuccessResponseUsesApiResponseEnvelope() throws IOException {
        JsonNode contract = loadContract();
        List<String> bad = new ArrayList<>();
        JsonNode paths = contract.path("paths");
        paths.fieldNames().forEachRemaining(path -> {
            JsonNode item = paths.get(path);
            item.fieldNames().forEachRemaining(verb -> {
                JsonNode op = item.get(verb);
                if (!op.isObject()) {
                    return;
                }
                JsonNode content = op.path("responses").path("200").path("content");
                // ★ 只有**返回 JSON** 的接口才要求套统一响应包；
                //   文件下载（application/octet-stream）、删除（无 body）等本来就不套。
                if (!content.has("application/json")) {
                    return;
                }
                JsonNode schema = content.path("application/json").path("schema");
                if (!schema.toString().contains("ApiResponse")) {
                    bad.add(verb.toUpperCase() + " " + path);
                }
            });
        });
        assertThat(bad)
                .as("★ 这些接口的响应没套统一响应包：\n%s", String.join("\n", bad))
                .isEmpty();
    }

    @Test
    @DisplayName("★ 分页响应的 page 标注为 0 基")
    void paginationIsZeroBased() throws IOException {
        JsonNode contract = loadContract();
        JsonNode pageResponse = contract.path("components").path("schemas").path("PageResponse");
        assertThat(pageResponse.isObject()).as("契约里应有 PageResponse schema").isTrue();
        assertThat(pageResponse.path("properties").path("page").path("description").asText())
                .as("page 必须标明是 0 基（前端 el-pagination 是 1 基，靠 toPageParams 换算）")
                .contains("0");
        // ★ required 是**数组**（不是对象），JsonNode.has() 对它无效，要逐个比
        Set<String> required = new LinkedHashSet<>();
        pageResponse.path("required").forEach(node -> required.add(node.asText()));
        assertThat(required).containsExactlyInAnyOrder("items", "total", "page", "size");
    }

    // ------------------------------------------------------------------ 工具

    private static Set<String> fieldNames(JsonNode node) {
        Set<String> names = new TreeSet<>();
        node.path("properties").fieldNames().forEachRemaining(names::add);
        return names;
    }

    /** 读 Java record 的组件名集合；不是 record 返回 null。 */
    private static Set<String> recordComponents(String simpleName) {
        Class<?> clazz = resolveType(simpleName);
        if (clazz == null || !clazz.isRecord()) {
            return null;
        }
        Set<String> names = new TreeSet<>();
        Arrays.stream(clazz.getRecordComponents())
                .forEach(c -> names.add(c.getName()));
        return names;
    }

    /** 读 Java record 上带 @NotBlank/@NotNull 的组件名集合；不是 record 返回 null。 */
    private static Set<String> recordRequiredComponents(String simpleName) {
        Class<?> clazz = resolveType(simpleName);
        if (clazz == null || !clazz.isRecord()) {
            return null;
        }
        Set<String> names = new TreeSet<>();
        for (var component : clazz.getRecordComponents()) {
            boolean required = false;
            for (var annotation : component.getAnnotations()) {
                String name = annotation.annotationType().getSimpleName();
                if ("NotBlank".equals(name) || "NotNull".equals(name)) {
                    required = true;
                    break;
                }
            }
            if (required) {
                names.add(component.getName());
            }
        }
        return names;
    }

    private static Class<?> resolveType(String simpleName) {
        for (String pkg : new String[] {
                "com.suesea.erp.dto",
                "com.suesea.erp.auth.dto",
                "com.suesea.erp.domain.user",
                "com.suesea.erp.domain.namespace",
                "com.suesea.erp.domain.system",
                "com.suesea.erp.domain.audit",
                "com.suesea.erp.domain.shared.exception",
                "com.suesea.erp.auth.local",
                "com.suesea.erp.auth.entity",
                "com.suesea.erp.auth.policy",
                "com.suesea.erp.notification.domain",
                "com.suesea.erp.controller",
                "com.suesea.erp.controller.admin",
                "com.suesea.erp.controller.portal",
                "com.suesea.erp.exception",
                "com.suesea.erp.storage",
        }) {
            try {
                return Class.forName(pkg + "." + simpleName);
            } catch (ClassNotFoundException ignored) {
                // 换下一个包
            }
        }
        return null;
    }

    private static Map<String, Set<String>> groupByPath(Set<ActualEndpoint> endpoints) {
        Map<String, Set<String>> result = new java.util.LinkedHashMap<>();
        for (ActualEndpoint endpoint : endpoints) {
            result.computeIfAbsent(endpoint.path(), k -> new TreeSet<>())
                    .add(endpoint.method());
        }
        return result;
    }

    /** 返回「在 first 里但不在 second 里」的条目，按 路径+方法 排序，便于报错时阅读。 */
    private static List<String> difference(Set<ActualEndpoint> first, Set<ActualEndpoint> second) {
        return first.stream()
                .filter(e -> !second.contains(e))
                .map(e -> e.method().toUpperCase() + " " + e.path())
                .sorted()
                .collect(Collectors.toList());
    }
}
