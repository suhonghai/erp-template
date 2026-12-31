#!/usr/bin/env python3
"""
从后端源码自动生成 OpenAPI 契约（contracts/openapi.yaml）。

为什么自动生成：接口有 79 个映射方法、62 个 DTO，手写必然漂移；
而契约的价值恰恰在于「与实现严格一致」—— 自动生成才能保证这一点。

★ 生成的契约是**前端 / 后端 / 测试三方共用的唯一事实来源**：
  改接口 → 重新生成本文件 → 契约测试会挡住「实现改了契约没改」。

用法：
    python3 scripts/gen-contract.py            # 生成 contracts/openapi.yaml
    python3 scripts/gen-contract.py --check    # 只检查是否与当前代码一致（CI 用）
"""
import argparse
import json
import os
import re
import sys
from collections import OrderedDict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BACKEND = os.path.join(ROOT, "backend")
DTO_DIR = os.path.join(BACKEND, "erp-app/src/main/java/com/suesea/erp/dto")
AUTH_DTO_DIR = os.path.join(BACKEND, "erp-auth/src/main/java/com/suesea/erp/auth")
CTRL_DIR = os.path.join(BACKEND, "erp-app/src/main/java/com/suesea/erp/controller")

HTTP_METHODS = {
    "GetMapping": "get",
    "PostMapping": "post",
    "PutMapping": "put",
    "DeleteMapping": "delete",
    "PatchMapping": "patch",
}

# Java 类型 → OpenAPI 类型
SCALARS = {
    "String": "string",
    "Long": "integer",
    "long": "integer",
    "Integer": "integer",
    "int": "integer",
    "Boolean": "boolean",
    "boolean": "boolean",
    "BigDecimal": "number",
    "Double": "number",
    "double": "number",
    "Float": "number",
    "Instant": "string",
    "LocalDate": "string",
    "LocalDateTime": "string",
    "Object": "object",
    "UUID": "string",
}


PENDING_PAGE_SCHEMAS = {}

# ★ 枚举常量表 —— 由 collect_dtos() 填充。
#   枚举直接内联成 string enum，不单独建 schema。
ENUM_CONSTANTS = {}


def java_type_to_schema(java_type: str):
    """把 Java 类型转成 OpenAPI schema（内联）。"""
    t = java_type.strip()
    # 去掉泛型参数里的空格
    t = re.sub(r"\s+", "", t)
    # List<X> / Set<X> / Collection<X>
    m = re.match(r"^(?:List|Set|Collection|Iterable)<(.+)>$", t)
    if m:
        return {"type": "array", "items": java_type_to_schema(m.group(1))}
    # Map<String, X>
    m = re.match(r"^Map<[^,]+,(.+)>$", t)
    if m:
        return {"type": "object", "additionalProperties": java_type_to_schema(m.group(1))}
    # PageResponse<X> —— 生成具体的 PageResponseOfX schema（items 的类型就是 X）
    m = re.match(r"^PageResponse<(.+)>$", t)
    if m:
        item_name = "PageResponseOf" + simple_name(m.group(1))
        PENDING_PAGE_SCHEMAS[item_name] = m.group(1)
        return {"$ref": "#/components/schemas/" + item_name}
    if t in SCALARS:
        s = {"type": SCALARS[t]}
        if t in ("Instant", "LocalDateTime"):
            s["format"] = "date-time"
        elif t == "LocalDate":
            s["format"] = "date"
        elif t in ("Long", "long"):
            s["format"] = "int64"
        elif t in ("Integer", "int"):
            s["format"] = "int32"
        elif t == "BigDecimal":
            s["format"] = "double"
        return s
    # Void —— 返回体为空的场景（ResponseEntity<Void>）。
    #   之前它落到下面的"自定义类型"分支，生成一个指向不存在 schema 的 $ref。
    if t == "Void":
        return {"description": "无返回体"}
    # 枚举 → 内联 string enum（枚举名不单独建 schema）
    simple = simple_name(t)
    if simple in ENUM_CONSTANTS:
        return {"type": "string", "enum": list(ENUM_CONSTANTS[simple])}
    # 自定义类型 → 引用 DTO schema
    return {"$ref": "#/components/schemas/" + simple}


def simple_name(t: str) -> str:
    t = t.strip()
    t = re.sub(r"<.*>", "", t)
    return t.split(".")[-1]


def parse_records(java_src: str):
    """解析一个文件里的**所有** record：返回 [(类名, [(字段名, 类型, 是否必填)])]。

    ★ 一个文件里可能有多个 record ——
    #   例如 NotificationPreferenceUpdateRequest.java 里除了主 record，
    #   还嵌着一个 PreferenceItem。只取第一个的话，契约就会引用一个不存在的 schema。
    """
    out = []
    for m in re.finditer(r"\brecord\s+(\w+)\s*\((.*?)\)\s*\{", java_src, re.S):
        name, body = m.group(1), m.group(2)
        out.append((name, parse_fields(body)))
    return out


def parse_record(java_src: str):
    """解析 Java record 的组件：返回 [(字段名, 类型, 是否必填)]。"""
    records = parse_records(java_src)
    if not records:
        return None, []
    return records[0]


def parse_enums(java_src: str):
    """解析文件里的枚举：返回 {枚举名: [常量名, ...]}。

    ★ 枚举必须进契约 —— 否则引用它的字段会指向一个不存在的 schema
    #   （NamespaceRole / NamespaceStatus / NamespaceType 等）。
    """
    out = {}
    for m in re.finditer(r"\benum\s+(\w+)\s*\{([^}]*)\}", java_src, re.S):
        name, body = m.group(1), m.group(2)
        constants = re.findall(r"\b([A-Z][A-Z0-9_]*)\b\s*(?:\([^)]*\))?\s*[,;]?", body)
        # 去掉 enum 自己的方法名误匹配（枚举里不会有大写常量之外的东西）
        out[name] = sorted(set(constants))
    return out


def parse_fields(body):
    """解析 record 的参数列表 → [(字段名, 类型, 是否必填)]"""
    fields = []
    # 按顶层逗号切分（忽略泛型里的逗号）
    depth = 0
    buf = ""
    parts = []
    for ch in body:
        if ch in "<(":
            depth += 1
        elif ch in ">)":
            depth -= 1
        if ch == "," and depth == 0:
            parts.append(buf)
            buf = ""
        else:
            buf += ch
    if buf.strip():
        parts.append(buf)
    for part in parts:
        part = part.strip()
        if not part:
            continue
        required = bool(re.search(r"@(NotBlank|NotNull|Size\([^)]*min\s*=\s*[1-9])", part))
        # 去掉注解
        # ★ 必须支持**全限定名**注解（@jakarta.validation.constraints.NotNull）——
        #   只匹配 @\w+ 的话，`@jakarta` 被吃掉后剩下
        #   `.validation.constraints.NotNull` 会混进类型里，
        #   再被"去空格"压成 NotNullLong 这种不存在的类型名。
        clean = re.sub(r"@[\w.]+(\([^)]*\))?", "", part).strip()
        cm = re.match(r"([\w<>,.\[\] ?]+)\s+(\w+)$", clean)
        if cm:
            ftype, fname = cm.group(1).strip(), cm.group(2)
            fields.append((fname, ftype, required))
    return fields


def iter_java_sources():
    """遍历**所有模块**的 main 源码目录里的 .java 文件（顺序确定）。

    ★ 为什么扫描全部模块而不是只扫 dto/ 和 auth/：
    #   契约里的 record 分布在 erp-app、erp-auth、erp-domain、erp-notification ……
    #   只扫两三个目录的话，引用了别处定义的类型的字段就会指向不存在的 schema
    #   （表现为契约**任何 OpenAPI 工具都加载不了**）。
    ★ 目录顺序必须显式排序 —— os.walk 的子目录顺序依赖文件系统返回顺序，
    #   macOS(APFS) 和 Linux(ext4) 不一样。不排序的话同一份代码
    #   在两个平台生成的契约文件顺序不同，CI 上会误报「契约漂移」。
    """
    for module in sorted(os.listdir(BACKEND)):
        main_java = os.path.join(BACKEND, module, "src", "main", "java")
        if not os.path.isdir(main_java):
            continue
        for dirpath, dirs, files in os.walk(main_java):
            dirs.sort()
            for fn in sorted(files):
                if fn.endswith(".java"):
                    yield os.path.join(dirpath, fn)


def collect_dtos():
    """收集所有 record DTO 与枚举。

    返回 (dtos, enums)：
      dtos  —— {类名: [(字段, 类型, 必填)]}
      enums —— {枚举名: [常量名, ...]}

    ★ record 可能在任何地方定义：
    #   · dto/ 目录下的独立文件
    #   · Controller 内部（AccountMergeController 的 ConfirmMergeRequest）
    #   · **同一个文件里的第二个 record**（NotificationPreferenceUpdateRequest 里的
    #     PreferenceItem）—— 只取第一个会漏
    """
    dtos = {}
    enums = {}
    for path in iter_java_sources():
        src = open(path, encoding="utf-8").read()
        for name, fields in parse_records(src):
            if name in dtos:
                continue
            if fields:
                dtos[name] = fields
        for name, constants in parse_enums(src).items():
            enums.setdefault(name, constants)
    return dtos, enums


def extract_params(src, start):
    """从方法签名的左括号开始，做括号配对，取出完整的参数列表文本。"""
    depth = 0
    for i in range(start, len(src)):
        ch = src[i]
        if ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
            if depth == 0:
                return src[start + 1 : i]
    return ""


def collect_endpoints():
    """扫描 Controller，提取每个映射方法。"""
    endpoints = []
    for dirpath, dirs, files in os.walk(CTRL_DIR):
        dirs.sort()  # ★ 见上方说明：目录顺序必须排序
        for fn in sorted(files):
            if not fn.endswith("Controller.java"):
                continue
            path = os.path.join(dirpath, fn)
            src = open(path, encoding="utf-8").read()
            cls = re.search(r"\bclass\s+(\w+)", src)
            if not cls:
                continue
            cls_name = cls.group(1)
            # ★ 类级 @RequestMapping 可能是**数组**（多基路径），
            #   例如 @RequestMapping({"/api/v1", "/api/web"}) —— 只认单字符串会漏掉一半接口。
            base_paths = []
            bm = re.search(r"@RequestMapping\s*\(([^)]*)\)", src)
            if bm:
                base_paths = re.findall(r'"([^"]+)"', bm.group(1))
            if not base_paths:
                base_paths = [""]

            # 找所有映射注解的位置，逐个向后找方法签名
            for am in re.finditer(
                r"@(Get|Post|Put|Delete|Patch)Mapping(?:\(\s*(?:value\s*=\s*)?\"([^\"]*)\"\s*\))?",
                src,
            ):
                verb = am.group(1).lower()
                sub = (am.group(2) or "").strip()
                # 从注解位置往后找 public 方法签名
                pm = re.search(
                    r"\bpublic\s+([\w<>,.\[\] ?]+?)\s+(\w+)\s*\(",
                    src[am.end() : am.end() + 1500],
                )
                if not pm:
                    continue
                ret_type = pm.group(1).strip()
                method_name = pm.group(2)
                sig_start = am.end() + pm.end() - 1
                params = extract_params(src, sig_start)
                # 注解与权限（在映射注解与 public 之间）
                tail = src[am.end() : sig_start]
                pre = re.search(r'@PreAuthorize\(\s*"([^"]+)"\s*\)', tail)
                permission = pre.group(1) if pre else None

                query_params = []
                path_params = []
                file_params = []
                body_schema = None
                for pm2 in re.finditer(
                    # ★ 参数前的注解不只有 @Valid：还有 @Min / @Max 等校验注解，
                    #   以及可能叠写（@RequestParam(...) @Min(0) @Max(100) int page）。
                    #   用「任意个 @注解(可能带括号)」来吃，否则 @Min/@Max 会把整条参数卡掉，
                    #   导致 page/size 这类分页参数从契约里消失（见 code-review 门禁踩坑）。
                    r"(@PathVariable|@RequestParam|@RequestBody)(?:\([^)]*\))?\s*"
                    r"(?:@\w+(?:\([^)]*\))?\s+)*([\w<>,.\[\] ?]+?)\s+(\w+)",
                    params,
                ):
                    anno, ptype, pname = pm2.group(1), pm2.group(2).strip(), pm2.group(3)
                    if anno == "@PathVariable":
                        path_params.append((pname, ptype))
                    elif anno == "@RequestParam":
                        # 文件上传参数是 multipart，不是 query
                        if "MultipartFile" in ptype:
                            file_params.append((pname, ptype))
                        else:
                            query_params.append((pname, ptype))
                    elif anno == "@RequestBody":
                        body_schema = ptype
                for base_path in base_paths:
                    endpoints.append(
                    {
                        "controller": cls_name,
                        "method": method_name,
                        "verb": verb,
                        "path": base_path + sub,
                        "path_params": path_params,
                        "query_params": query_params,
                        "file_params": file_params,
                        "body": body_schema,
                        "returns": ret_type,
                        "permission": permission,
                    }
                    )
    return endpoints


def collect_reachable_dtos(dtos, enums, endpoints):
    """从 endpoint 的请求/响应类型出发，求 record 的**传递闭包**。

    ★ 契约只描述**对外 API**。如果把源码里所有 record 都收进来，
    #   内部实现类（RouteAuthorizationPolicy、TrackedEmitter、
    #   AuthenticatedLoginContext 之类）也会变成 schema，
    #   而它们的字段引用的是 HttpMethod / SseEmitter / PlatformPrincipal
    #   这些框架类型 —— 于是产生悬空 $ref，
    #   **任何 OpenAPI 工具（Swagger UI、oasdiff、代码生成器）都加载不了契约**。
    ★ 泛型参数也要跟着走：List<UserResponse> 里的 UserResponse 同样要收。
    """
    containers = {"List", "Set", "Collection", "Iterable", "Map", "PageResponse", "ResponseEntity"}

    def refs_of(t):
        if not t:
            return []
        # 去掉泛型里嵌套的容器名，只留自定义类型
        inner = re.sub(r"^[^<]*<", "", t.strip())
        inner = inner.rstrip(">")
        out = []
        for part in re.split(r"[<>,?\s]+", inner):
            part = part.strip()
            if not part or part in SCALARS or part in containers:
                continue
            out.append(part)
        return out

    queue = []
    for ep in endpoints:
        if not ep["path"].startswith("/api"):
            continue
        queue.append(ep.get("body"))
        queue.append(ep.get("returns"))
        for prm in ep.get("path_params", []) + ep.get("query_params", []) + ep.get("file_params", []):
            queue.append(prm[1])

    reachable = {}
    seen = set()
    while queue:
        t = queue.pop()
        if not t:
            continue
        for name in refs_of(t):
            if name in seen:
                continue
            seen.add(name)
            if name in dtos and name not in reachable:
                reachable[name] = dtos[name]
                for _fname, ftype, _freq in dtos[name]:
                    queue.append(ftype)
    return reachable


def build(dtos, endpoints):
    schemas = OrderedDict()

    # 通用响应包
    schemas["ApiResponse"] = {
        "type": "object",
        "description": "统一响应包",
        "properties": {
            "code": {"type": "integer", "description": "业务状态码，0 表示成功"},
            "msg": {"type": "string"},
            "data": {"description": "业务数据"},
            "timestamp": {"type": "string", "format": "date-time"},
            "requestId": {"type": "string"},
        },
        "required": ["code", "msg", "data", "timestamp", "requestId"],
    }
    schemas["PageResponse"] = {
        "type": "object",
        "description": "分页结果。★ page 是 **0 基**（前端 el-pagination 是 1 基，用 toPageParams 换算）",
        "properties": {
            "items": {"type": "array", "items": {"type": "object"}},
            "total": {"type": "integer", "format": "int64"},
            "page": {"type": "integer", "description": "0 基页码"},
            "size": {"type": "integer"},
        },
        "required": ["items", "total", "page", "size"],
    }

    for name, fields in sorted(dtos.items()):
        props = OrderedDict()
        required = []
        for fname, ftype, freq in fields:
            props[fname] = java_type_to_schema(ftype)
            if freq:
                required.append(fname)
        schema = {"type": "object", "properties": props}
        if required:
            schema["required"] = required
        schemas[name] = schema

    paths = OrderedDict()
    for ep in endpoints:
        path = ep["path"]
        if not path.startswith("/api"):
            continue
        spec_path = path
        params = []
        for pname, ptype in ep["path_params"]:
            params.append(
                {
                    "name": pname,
                    "in": "path",
                    "required": True,
                    "schema": java_type_to_schema(ptype),
                }
            )
        for pname, ptype in ep["query_params"]:
            params.append(
                {
                    "name": pname,
                    "in": "query",
                    "required": False,
                    "schema": java_type_to_schema(ptype),
                }
            )
        for pname, ptype in ep.get("file_params", []):
            params.append(
                {
                    "name": pname,
                    "in": "formData",
                    "required": True,
                    "schema": {"type": "string", "format": "binary"},
                }
            )
        body = None
        if ep["body"]:
            body = {
                "required": True,
                "content": {
                    "application/json": {"schema": java_type_to_schema(ep["body"])}
                },
            }
        resp_schema = java_type_to_schema(ep["returns"])
        # ApiResponse<T> 拆开
        m = re.match(r"^ApiResponse<(.+)>$", ep["returns"].strip())
        if m:
            inner = java_type_to_schema(m.group(1))
            resp_schema = {
                "allOf": [
                    {"$ref": "#/components/schemas/ApiResponse"},
                    {
                        "type": "object",
                        "properties": {"data": inner},
                    },
                ]
            }
        # ★ 非 JSON 响应：文件下载 / 空响应体，不套统一响应包
        returns = ep["returns"].strip()
        is_binary = any(
            marker in returns
            for marker in (
                "InputStreamResource",
                "ByteArrayResource",
                "Resource>",
                "byte[]",
            )
        )
        # ★ SSE（Server-Sent Events）也是流式响应，不是统一响应包
        is_sse = "SseEmitter" in returns
        # ★ 空响应体（void / ResponseEntity<Void>）—— 没有业务数据，也不该是 SSE。
        #   历史上这里误写成 text/event-stream，导致 DELETE /tokens/{id} 这类
        #   「无响应体」端点被生成为 SSE，oasdiff 把它当破坏性变更拦截。
        is_empty = returns in ("void", "ResponseEntity<Void>", "ResponseEntity<Void> ")
        op = {
            "tags": [ep["controller"]],
            "operationId": ep["controller"] + "_" + ep["method"],
            "summary": ep["controller"] + "." + ep["method"],
            "parameters": params,
    "responses": {
                "200": {
                    "description": "成功",
                    **(
                        {
                            "content": {
                                "application/octet-stream": {
                                    "schema": {"type": "string", "format": "binary"}
                                }
                            }
                        }
                        if is_binary
                        else {}
                        if is_sse
                        else {"content": {"application/json": {"schema": {"type": "object"}}}}
                        if is_empty
                        else {"content": {"application/json": {"schema": resp_schema}}}
                    ),
                },
                "400": {"description": "参数或业务校验失败"},
                "401": {"description": "未认证或会话失效"},
                "403": {"description": "无权限"},
            },
        }
        if ep["permission"]:
            op["description"] = "需要权限：" + ep["permission"]
        if body:
            op["requestBody"] = body
        paths.setdefault(spec_path, OrderedDict())[ep["verb"]] = op

    # 分页泛型 schema（PageResponseOfX，items 的类型是 X）
    for name, item_type in sorted(PENDING_PAGE_SCHEMAS.items()):
        schemas[name] = {
            "type": "object",
            "description": "分页结果。★ page 是 **0 基**（前端 el-pagination 是 1 基，用 toPageParams 换算）",
            "properties": {
                "items": {"type": "array", "items": java_type_to_schema(item_type)},
                "total": {"type": "integer", "format": "int64"},
                "page": {"type": "integer", "description": "0 基页码"},
                "size": {"type": "integer"},
            },
            "required": ["items", "total", "page", "size"],
        }

    doc = OrderedDict()
    doc["openapi"] = "3.0.3"
    doc["info"] = {
        "title": "ERP 模板接口契约",
        "version": "1.0.0",
        "description": (
            "★ 本文件由 `scripts/gen-contract.py` 从后端源码自动生成，是前端 / 后端 / 测试\n"
            "  三方共用的**唯一事实来源**。\n"
            "  改接口后必须重新生成，否则契约测试（OpenApiContractTest）会失败。\n"
            "  不要手工编辑本文件。"
        ),
    }
    doc["servers"] = [{"url": "http://localhost:8092", "description": "本地环境"}]
    doc["tags"] = []
    # ★ paths 必须显式排序：to_yaml 用的是 sort_keys=False（保持插入顺序），
    #   不排序的话输出会跟着文件系统的遍历顺序变 —— 同一份代码在 macOS 和
    #   Linux 上生成的文件不一样，CI 上就会误报「契约漂移」。
    #   同一路径下的 verb 也按固定顺序（get→post→put→patch→delete），不跟扫描顺序走。
    verb_order = {"get": 0, "post": 1, "put": 2, "patch": 3, "delete": 4}
    ordered_paths = OrderedDict()
    for spec_path in sorted(paths.keys()):
        ops = paths[spec_path]
        ordered_paths[spec_path] = OrderedDict(
            (verb, ops[verb])
            for verb in sorted(ops.keys(), key=lambda v: (verb_order.get(v, 99), v))
        )
    paths = ordered_paths

    doc["paths"] = paths
    doc["components"] = {"schemas": schemas}
    return doc


def to_yaml(doc):
    """序列化成 YAML（用 PyYAML，输出稳定、可被任何工具解析）。"""
    import yaml

    def plain(o):
        """OrderedDict → 普通 dict（SafeDumper 不认识 OrderedDict）。"""
        if isinstance(o, dict):
            return {k: plain(v) for k, v in o.items()}
        if isinstance(o, list):
            return [plain(v) for v in o]
        return o

    class Dumper(yaml.SafeDumper):
        pass

    # 保持插入顺序、禁止别名（$ref 会被写成锚点引用，可读性差）
    Dumper.ignore_aliases = lambda self, data: True
    return yaml.dump(
        plain(doc),
        Dumper=Dumper,
        allow_unicode=True,
        sort_keys=False,
        default_flow_style=False,
        width=100,
    )


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="只检查是否与当前代码一致")
    args = ap.parse_args()

    dtos, enums = collect_dtos()
    ENUM_CONSTANTS.clear()
    ENUM_CONSTANTS.update(enums)
    endpoints = collect_endpoints()
    # ★ 只保留「从 endpoint 可达」的 record —— 契约描述的是对外 API，
    #   内部实现类不该变成 schema（见 collect_reachable_dtos 的说明）。
    reachable = collect_reachable_dtos(dtos, enums, endpoints)
    doc = build(reachable, endpoints)
    yaml_text = to_yaml(doc)
    target = os.path.join(ROOT, "contracts", "openapi.yaml")

    if args.check:
        if not os.path.exists(target):
            print("✗ contracts/openapi.yaml 不存在")
            return 1
        cur = open(target, encoding="utf-8").read()
        if cur != yaml_text:
            print("✗ 契约与后端代码不一致 —— 请运行 python3 scripts/gen-contract.py")
            return 1
        print("✓ 契约与后端代码一致")
        return 0

    os.makedirs(os.path.dirname(target), exist_ok=True)
    with open(target, "w", encoding="utf-8") as f:
        f.write(yaml_text)
    print(f"✓ 已生成 {os.path.relpath(target, ROOT)}")
    print(f"  接口路径 {len(doc['paths'])} 个 · schema {len(doc['components']['schemas'])} 个")
    return 0


if __name__ == "__main__":
    sys.exit(main())
