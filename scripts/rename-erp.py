#!/usr/bin/env python3
"""
把后端/前端的 erp 命名整体换成 erp。

★ 关键约束：**绝不改 `db/migration/` 目录下的任何文件**。
  Flyway 校验历史迁移的 checksum，改一个字符就会导致启动即崩
  （V4 里的 PostgreSQL 函数 erp_slugify、V43 的内置账号显示名都在里面）。

替换按「长串优先」顺序执行，避免短串先命中把长串切碎。
"""
import os
import re
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BACKEND = os.path.join(ROOT, "backend")
FRONTEND = os.path.join(ROOT, "frontend")

# 目录改名：模块目录
MODULE_DIRS = ["app", "auth", "domain", "infra", "notification", "search", "storage"]

# 文本替换规则（顺序敏感：长的在前）
RULES = [
    ("com.iflytek.skillhub", "com.suesea.erp"),      # Java 包名
    ("com/iflytek/skillhub", "com/suesea/erp"),      # 目录路径
    ("SkillhubApplication", "ErpApplication"),        # Spring Boot 主类
    ("SkillHub", "Erp"),                               # 类名 SkillHubMetrics → ErpMetrics
    ("skillHub", "erp"),                               # 变量名 skillHubMetrics → erpMetrics
    ("SKILLHUB", "ERP"),                               # 环境变量 SKILLHUB_XXX → ERP_XXX
    ("skillhub", "erp"),                               # 模块目录名 / 配置前缀 / yml 段
]

# 禁止改动的路径片段
SKIP_DIR_PARTS = {
    ".git", "target", "node_modules", "dist", ".idea",
    "dist-check-biz", "dist-check-xlsx",
}

TEXT_EXT = {
    ".java", ".xml", ".yml", ".yaml", ".properties", ".sql", ".sh",
    ".md", ".ts", ".vue", ".js", ".json", ".html", ".cjs", ".mjs", ".txt",
}


def skip_path(path: str) -> bool:
    """是否跳过这个文件/目录。"""
    parts = path.split(os.sep)
    if any(p in SKIP_DIR_PARTS for p in parts):
        return True
    # ★ Flyway 迁移目录：绝对不能动
    if "db" in parts and "migration" in parts:
        return True
    return False


def replace_in_file(path: str) -> int:
    """替换单个文件里的文本，返回替换次数。"""
    try:
        with open(path, "r", encoding="utf-8") as f:
            content = f.read()
    except (UnicodeDecodeError, OSError):
        return 0
    original = content
    for old, new in RULES:
        content = content.replace(old, new)
    if content != original:
        with open(path, "w", encoding="utf-8") as f:
            f.write(content)
        return sum(original.count(old) for old, _ in RULES)
    return 0


def walk_files(base: str):
    for dirpath, dirnames, filenames in os.walk(base):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIR_PARTS]
        for name in filenames:
            full = os.path.join(dirpath, name)
            if skip_path(full):
                continue
            ext = os.path.splitext(name)[1]
            if ext in TEXT_EXT:
                yield full


def move_backend_modules() -> None:
    """1) 模块目录 erp-* → erp-*"""
    for m in MODULE_DIRS:
        old = os.path.join(BACKEND, f"erp-{m}")
        new = os.path.join(BACKEND, f"erp-{m}")
        if os.path.isdir(old):
            shutil.move(old, new)
            print(f"  目录 {os.path.basename(old)} → {os.path.basename(new)}")


def move_java_packages() -> None:
    """2) 包目录 com/suesea/erp → com/suesea/erp"""
    for base, _dirs, _files in os.walk(BACKEND):
        if skip_path(base):
            continue
        for sub in ("main", "test"):
            for root in ("src",):
                pass
    # 直接在每个模块下找 src/{main,test}/java/com/suesea/erp
    for m in MODULE_DIRS:
        mod = os.path.join(BACKEND, f"erp-{m}")
        if not os.path.isdir(mod):
            continue
        for srcset in ("main", "test"):
            java_dir = os.path.join(mod, "src", srcset, "java")
            if not os.path.isdir(java_dir):
                continue
            old_pkg = os.path.join(java_dir, "com", "iflytek", "erp")
            if not os.path.isdir(old_pkg):
                continue
            new_parent = os.path.join(java_dir, "com", "suesea")
            os.makedirs(new_parent, exist_ok=True)
            new_pkg = os.path.join(new_parent, "erp")
            shutil.move(old_pkg, new_pkg)
            # 清理空的 com/iflytek
            leftover = os.path.join(java_dir, "com", "iflytek")
            if os.path.isdir(leftover) and not os.listdir(leftover):
                os.rmdir(leftover)
            print(f"  包 {m}/{srcset}: com/suesea/erp → com/suesea/erp")


def main() -> int:
    print("== 1. 移动后端模块目录 ==")
    move_backend_modules()

    print("== 2. 移动 Java 包目录 ==")
    move_java_packages()

    print("== 3. 替换文本 ==")
    backend_hits = 0
    for f in walk_files(BACKEND):
        backend_hits += replace_in_file(f)
    print(f"  后端：{backend_hits} 处")

    frontend_hits = 0
    for f in walk_files(FRONTEND):
        frontend_hits += replace_in_file(f)
    print(f"  前端：{frontend_hits} 处")

    print("== 4. 残留检查 ==")
    leftover = []
    for base, label in ((BACKEND, "后端"), (FRONTEND, "前端")):
        for f in walk_files(base):
            try:
                with open(f, "r", encoding="utf-8") as fh:
                    if re.search(r"[Ss]kill[Hh]ub|ERP", fh.read()):
                        leftover.append(f)
            except (UnicodeDecodeError, OSError):
                pass
    if leftover:
        print(f"  ⚠ 仍有 {len(leftover)} 个文件含 erp：")
        for f in leftover[:15]:
            print(f"    {os.path.relpath(f, ROOT)}")
    else:
        print("  ✓ 无残留")
    return 0


if __name__ == "__main__":
    sys.exit(main())
