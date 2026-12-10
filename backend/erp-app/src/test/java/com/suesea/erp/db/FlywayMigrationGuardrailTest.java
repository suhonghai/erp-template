package com.suesea.erp.db;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;

class FlywayMigrationGuardrailTest {

    private static final Pattern VERSIONED_MIGRATION_PATTERN =
            Pattern.compile("^V(?<version>\\d+)__(?<description>.+)\\.sql$");

    @Test
    void versionedMigrations_mustUseUniqueVersions() throws IOException {
        Map<Integer, List<String>> versions = new LinkedHashMap<>();

        for (Path file : migrationFiles()) {
            Matcher matcher = VERSIONED_MIGRATION_PATTERN.matcher(file.getFileName().toString());
            if (!matcher.matches()) {
                continue;
            }
            int version = Integer.parseInt(matcher.group("version"));
            versions.computeIfAbsent(version, ignored -> new ArrayList<>())
                    .add(relativeToRepo(file));
        }

        List<String> duplicates = versions.entrySet().stream()
                .filter(entry -> entry.getValue().size() > 1)
                .map(entry -> "V" + entry.getKey() + " -> " + entry.getValue())
                .toList();

        assertThat(duplicates).isEmpty();
    }

    @Test
    void versionedMigrations_mustRemainContiguous() throws IOException {
        List<Integer> versions = migrationFiles().stream()
                .map(path -> VERSIONED_MIGRATION_PATTERN.matcher(path.getFileName().toString()))
                .filter(Matcher::matches)
                .map(matcher -> Integer.parseInt(matcher.group("version")))
                .sorted()
                .toList();

        List<String> gaps = new ArrayList<>();
        for (int expected = 1; expected <= versions.size(); expected++) {
            int actual = versions.get(expected - 1);
            if (actual != expected) {
                gaps.add("expected V" + expected + " but found V" + actual);
            }
        }

        assertThat(gaps).isEmpty();
    }

    @Test
    void migrationFiles_mustMatchFlywayVersionedNaming() throws IOException {
        List<String> invalidFiles = migrationFiles().stream()
                .map(path -> path.getFileName().toString())
                .filter(name -> !VERSIONED_MIGRATION_PATTERN.matcher(name).matches())
                .sorted()
                .toList();

        assertThat(invalidFiles).isEmpty();
    }

    /**
     * ★ 迁移历史已 squash 成「一个基线 + 一份种子」，所以守护对象换了：
     *   原来守的是「V43 这条迁移不能被改坏」（它保护系统账号不被误提升）。
     *   现在守的是**同一件事在基线形态下的等价物** ——
     *   ① 基线里必须保留 system_account 列（内置账号的标记位）；
     *   ② 种子里不能插入管理员账号（否则 BootstrapAdminInitializer 不覆盖它，
     *      新部署就登不进去 —— 这是最容易犯且最难查的坑）；
     *   ③ 内置账号必须带 system_account = true。
     */
    @Test
    void baselineMigration_mustKeepSystemAccountColumn() throws IOException {
        String baseline = Files.readString(migrationPath("V1__baseline.sql"));

        assertThat(baseline).contains("system_account");
        assertThat(baseline).contains("CREATE TABLE public.user_account");
        assertThat(baseline).contains("CREATE TABLE public.sys_menu");
        assertThat(baseline).contains("CREATE TABLE public.permission");
    }

    @Test
    void seedData_mustNotInsertBootstrapAdminAccount() throws IOException {
        String seed = Files.readString(migrationPath("V2__seed_data.sql"));

        // ★ 管理员账号由 BootstrapAdminInitializer 用部署配置里的密码创建，
        //   并自动绑定 SUPER_ADMIN 角色与命名空间 OWNER。
        //   种子里如果预先插了它，bootstrap 就会跳过（账号已存在），
        //   新部署就永远登不进去 —— 所以这里明确禁止。
        assertThat(seed).doesNotContain("docker-admin");
    }

    @Test
    void seedData_mustMarkBuiltinAccountAsSystemAccount() throws IOException {
        String seed = Files.readString(migrationPath("V2__seed_data.sql"));

        assertThat(seed).contains("builtin-system-account");
        assertThat(seed).contains("system_account");
    }

    private List<Path> migrationFiles() throws IOException {
        Path root = repoRoot()
                .resolve("backend")
                .resolve("erp-app")
                .resolve("src/main/resources/db/migration");
        try (var stream = Files.list(root)) {
            return stream
                    .filter(path -> path.getFileName().toString().endsWith(".sql"))
                    .sorted(Comparator.comparing(path -> path.getFileName().toString()))
                    .toList();
        }
    }

    private Path repoRoot() {
        return Path.of("").toAbsolutePath().getParent().getParent();
    }

    private String relativeToRepo(Path file) {
        return repoRoot().relativize(file).toString();
    }

    private Path migrationPath(String fileName) {
        return repoRoot()
                .resolve("backend")
                .resolve("erp-app")
                .resolve("src/main/resources/db/migration")
                .resolve(fileName);
    }
}
