#!/usr/bin/env python3
"""
★ 增量覆盖率计算 —— 只统计「本次改动涉及的代码行」。

为什么不用 diff-cover：
    它靠「jacoco 里的 package/class 路径」和「git 里的文件路径」精确匹配，
    而本仓库是多模块 Maven 结构（backend/<模块>/src/main/java/...），
    两者对不上，diff-cover 会静默报「No lines with coverage information」——
    **看起来通过了，其实什么也没检查**。自己算，路径映射完全可控。

输入：
    1. jacoco XML 报告（各模块 target/site/jacoco/jacoco.xml）
    2. git diff（基线 ref → 当前工作区）
输出：
    新增/改动行的覆盖率 + 明细

★ 只统计「可执行的生产代码行」：
    - 测试文件（`/src/test/`）不进 JaCoCo 报告 → 跳过（否则写测试反而拉低覆盖率）；
    - 注释 / import / 空行 / 多行参数列表在 JaCoCo 行表里没有条目 → 跳过
      （没有字节码就无所谓覆盖；把它们算未覆盖会逼着大家不写注释、把签名挤成一行）。
    新增文件若在报告里完全没有数据（没编译 / 没被执行）仍按未覆盖计。
"""

import argparse
import os
import re
import subprocess
import sys
import xml.etree.ElementTree as ET


def git_diff(base_ref):
    """返回 {文件路径: [改动的行号]} —— 含已提交与未提交的改动。"""
    try:
        out = subprocess.run(
            ["git", "diff", "--unified=0", base_ref],
            capture_output=True, text=True, check=True,
        ).stdout
    except subprocess.CalledProcessError as e:
        print(f"✗ git diff 失败：{e.stderr.strip()}", file=sys.stderr)
        return None

    changed = {}
    current = None
    # @@ -a,b +c,d @@ —— d 是新增块的起始行号，b 是该块的行数
    hunk = re.compile(r"^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@")
    for line in out.splitlines():
        if line.startswith("+++ b/"):
            current = line[6:]
            changed.setdefault(current, set())
        elif line.startswith("@@") and current:
            m = hunk.match(line)
            if m:
                start = int(m.group(1))
                count = int(m.group(2) or 1)
                for nr in range(start, start + count):
                    changed[current].add(nr)
    return {k: sorted(v) for k, v in changed.items() if v}


def load_jacoco(report_paths, repo_root):
    """读 jacoco XML → {仓库相对路径: {行号: (missed, covered)}}。

    jacoco 里的路径是 `package/class` 形式（没有模块前缀），
    这里按各模块的 src/main/java 前缀拼出候选路径，取**真实存在**的那个。
    """
    modules = []
    backend = os.path.join(repo_root, "backend")
    if os.path.isdir(backend):
        for name in sorted(os.listdir(backend)):
            src = os.path.join(backend, name, "src", "main", "java")
            if os.path.isdir(src):
                modules.append(src)

    data = {}
    for report in report_paths:
        if not os.path.isfile(report):
            continue
        try:
            # ★ 这里解析的是 **JaCoCo 自己生成的覆盖率报告**（本地 mvn 构建产物），
            #   不是任何外部输入 —— 攻击者要先控制构建才能利用 XXE。
            #   而且 Python 的 ElementTree 默认**不解析外部实体**（DTD external entity），
            #   实际风险很低。
            #   ★ 不用 defusedxml 是为了保持「零第三方依赖」——
            #     CI 里不用 pip install，脚本只用 python3 标准库。
            # ★ nosemgrep 必须**紧贴**违规行才生效（隔一行就失效）
            # nosemgrep: python.lang.security.use-defused-xml-parse.use-defused-xml-parse
            root = ET.parse(report).getroot()
        except ET.ParseError as e:
            print(f"  ! 解析 {report} 失败：{e}", file=sys.stderr)
            continue
        for package in root.iter("package"):
            pkg = package.get("name") or ""
            for sourcefile in package.iter("sourcefile"):
                fname = sourcefile.get("name") or ""
                lines = {}
                for ln in sourcefile.iter("line"):
                    try:
                        nr = int(ln.get("nr"))
                    except (TypeError, ValueError):
                        continue
                    lines[nr] = (int(ln.get("mi", 0)), int(ln.get("ci", 0)))
                if not lines:
                    continue
                for src_root in modules:
                    rel = os.path.relpath(
                        os.path.join(src_root, pkg, fname), repo_root
                    )
                    if os.path.isfile(os.path.join(repo_root, rel)):
                        data[rel] = lines
                        break
    return data


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="origin/main", help="基线 ref")
    ap.add_argument("--threshold", type=float, default=None, help="阈值（0~1）")
    ap.add_argument("--repo-root", default=".")
    ap.add_argument("reports", nargs="*", help="jacoco XML 报告路径")
    args = ap.parse_args()

    repo_root = os.path.abspath(args.repo_root)

    changed = git_diff(args.base)
    if changed is None:
        return 2
    if not changed:
        print("  - 本次没有改动任何文件 —— 无需计算增量覆盖率")
        return 0

    jacoco = load_jacoco(args.reports, repo_root)

    covered = 0
    uncovered = 0
    details = []
    for path, line_numbers in sorted(changed.items()):
        if not path.endswith(".java"):
            continue
        # ★ 测试代码不在 JaCoCo 报告里（它只插桩 src/main 的类）——
        #   把测试文件算成「未覆盖的生产代码」等于惩罚写测试，直接跳过。
        if "/src/test/" in path:
            continue
        lines = jacoco.get(path)
        if lines is None:
            # 这个文件在报告里没有数据 —— 可能是新增文件（没被编译/没被覆盖到）
            uncovered += len(line_numbers)
            details.append((path, line_numbers, "无覆盖率数据（新增文件？）"))
            continue
        file_cov = 0
        file_unc = 0
        for nr in line_numbers:
            if nr not in lines:
                # ★ 注释 / import / 空行 / 多行参数列表：没有字节码，JaCoCo 不记录，
                #   也就无所谓「覆盖」。只统计 JaCoCo 认定为可执行的行。
                continue
            mi, ci = lines[nr]
            if ci > 0:
                file_cov += 1
            else:
                file_unc += 1
        covered += file_cov
        uncovered += file_unc
        if file_unc:
            details.append((path, line_numbers, f"{file_unc} 行未覆盖"))

    total = covered + uncovered
    rate = (covered / total) if total else 1.0

    print(f"  改动文件：{len(changed)} 个（含非 Java）")
    print(f"  改动代码行：{total} 行（覆盖 {covered} / 未覆盖 {uncovered}）")
    print(f"  ★ 增量覆盖率：{rate * 100:.2f}%")

    for path, line_numbers, note in details:
        span = f"{min(line_numbers)}-{max(line_numbers)}" if line_numbers else "?"
        print(f"    - {path}:{span}  {note}")

    if args.threshold is not None:
        if rate < args.threshold:
            print(
                f"  ✗ 增量覆盖率 {rate * 100:.2f}% < 阈值 {args.threshold * 100:.2f}%",
                file=sys.stderr,
            )
            return 1
        print(f"  ✓ 增量覆盖率达标（≥ {args.threshold * 100:.2f}%）")
    return 0


if __name__ == "__main__":
    sys.exit(main())
