/**
 * ★ 代码生成器 —— 代码模板
 *
 *   输入：CodegenModel（表结构定义）
 *   输出：一组文本文件（后端 Java + SQL + 前端 TS/Vue）
 *
 *   ★ 生成的代码是**骨架**，需要按实际业务补充（校验规则、权限码、枚举、关联查询等）。
 *   ★ 生成内容严格对齐本仓库现有约定：
 *     - 分层：domain（实体 + 端口）→ infra（JPA 实现）→ app（Service/Controller/DTO）
 *     - 包名 com.iflytek.skillhub.domain.<模块>
 *     - 统一响应 ApiResponse<T> / 分页 PageResponse<T>（items/total/page/size）
 *     - 后端分页 0-based，前端分页 1-based
 *     - 前端 Pinia + TypeScript + <script setup lang="ts">
 */
import type {
  CodegenField,
  CodegenFieldType,
  CodegenModel,
  GeneratedFile,
} from "./types";

/* ------------------------------------------------------------------ *
 *  基础工具
 * ------------------------------------------------------------------ */

/** kebab-case */
export const toKebab = (text: string): string =>
  String(text || "")
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/[\s_]+/g, "-")
    .toLowerCase();

/** snake_case */
export const toSnake = (text: string): string =>
  String(text || "")
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/[\s\-]+/g, "_")
    .toLowerCase();

/** PascalCase */
export const toPascal = (text: string): string =>
  String(text || "")
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");

/** camelCase */
export const toCamel = (text: string): string => {
  const pascal = toPascal(text);
  return pascal.charAt(0).toLowerCase() + pascal.slice(1);
};

/** 合法化包名片段：只保留小写字母数字与下划线 */
export const toPackageSegment = (text: string): string =>
  toSnake(text).replace(/[^a-z0-9_]/g, "") || "custom";

/* ------------------------------------------------------------------ *
 *  类型映射
 * ------------------------------------------------------------------ */

/** 字段类型 → Java 类型 */
export const JAVA_TYPES: Record<CodegenFieldType, string> = {
  string: "String",
  int: "Integer",
  long: "Long",
  decimal: "BigDecimal",
  date: "LocalDate",
  datetime: "Instant",
  bool: "Boolean",
  enum: "String",
};

/** 字段类型 → SQL 类型 */
export const SQL_TYPES: Record<CodegenFieldType, string> = {
  string: "VARCHAR(255)",
  int: "INTEGER",
  long: "BIGINT",
  decimal: "NUMERIC(18, 2)",
  date: "DATE",
  datetime: "TIMESTAMPTZ",
  bool: "BOOLEAN",
  enum: "VARCHAR(64)",
};

/** 字段类型 → TypeScript 类型 */
export const TS_TYPES: Record<CodegenFieldType, string> = {
  string: "string",
  int: "number",
  long: "number",
  decimal: "number",
  date: "string",
  datetime: "string",
  bool: "boolean",
  enum: "string",
};

/** 需要额外 import 的 Java 类型 */
const javaImports = (fields: CodegenField[]): string[] => {
  const imports = new Set<string>();
  fields.forEach((field) => {
    switch (field.type) {
      case "decimal":
        imports.add("java.math.BigDecimal");
        break;
      case "date":
        imports.add("java.time.LocalDate");
        break;
      case "datetime":
        imports.add("java.time.Instant");
        break;
      default:
        break;
    }
  });
  return Array.from(imports).sort();
};

/** TS 页面里对应 Element Plus 的表单控件 */
const formControl = (field: CodegenField): string => {
  switch (field.type) {
    case "int":
    case "long":
    case "decimal":
      return `<el-input-number v-model="form.${field.name}" :min="0" style="width: 100%" />`;
    case "bool":
      return `<el-switch v-model="form.${field.name}" />`;
    case "date":
      return `<el-date-picker
            v-model="form.${field.name}"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="请选择${field.label}"
            style="width: 100%"
          />`;
    case "datetime":
      return `<el-date-picker
            v-model="form.${field.name}"
            type="datetime"
            value-format="YYYY-MM-DD HH:mm:ss"
            placeholder="请选择${field.label}"
            style="width: 100%"
          />`;
    case "enum":
      return `<!-- 枚举字段：把下面的 input 换成 el-select，并配置 options -->
          <el-input v-model="form.${field.name}" placeholder="请输入${field.label}" />`;
    default:
      return `<el-input v-model="form.${field.name}" placeholder="请输入${field.label}" />`;
  }
};

/** 列表列宽 */
const listWidth = (field: CodegenField): number => {
  switch (field.type) {
    case "int":
    case "long":
    case "decimal":
    case "bool":
      return 110;
    case "date":
      return 140;
    case "datetime":
      return 170;
    default:
      return 160;
  }
};

/** 模块的默认构造值 */
export const defaultModel = (): CodegenModel => ({
  module: "salesorder",
  title: "销售订单",
  entity: "SalesOrder",
  table: "sys_sales_order",
  menuDir: "销售管理",
  version: 74,
  fields: [
    {
      name: "orderNo",
      column: "order_no",
      type: "string",
      required: true,
      label: "订单编号",
      inList: true,
      inForm: true,
    },
    {
      name: "customerName",
      column: "customer_name",
      type: "string",
      required: true,
      label: "客户名称",
      inList: true,
      inForm: true,
    },
    {
      name: "amount",
      column: "amount",
      type: "decimal",
      required: false,
      label: "订单金额",
      inList: true,
      inForm: true,
    },
    {
      name: "orderDate",
      column: "order_date",
      type: "date",
      required: false,
      label: "下单日期",
      inList: true,
      inForm: true,
    },
    {
      name: "status",
      column: "status",
      type: "enum",
      required: false,
      label: "状态",
      inList: true,
      inForm: true,
    },
    {
      name: "remark",
      column: "remark",
      type: "string",
      required: false,
      label: "备注",
      inList: false,
      inForm: true,
    },
  ],
});

/* ------------------------------------------------------------------ *
 *  1. SQL 迁移
 * ------------------------------------------------------------------ */

export const generateSql = (model: CodegenModel): GeneratedFile => {
  const { table, version, title, fields } = model;
  const body: string[] = fields.map((field) => {
    const type = SQL_TYPES[field.type];
    const required = field.required ? " NOT NULL" : "";
    return { column: field.column, definition: `${type}${required}` };
  });
  body.push({ column: "created_at", definition: `TIMESTAMPTZ  NOT NULL DEFAULT now()` });
  body.push({ column: "updated_at", definition: `TIMESTAMPTZ  NOT NULL DEFAULT now()` });

  const width = body.reduce(
    (max, item) => Math.max(max, item.column.length),
    0
  );
  const lines: string[] = [];
  lines.push(`-- ${title}（代码生成器骨架，需要按实际业务补充约束、注释、授权策略）`);
  lines.push(`CREATE TABLE ${table} (`);
  lines.push(`    id BIGSERIAL PRIMARY KEY,`);
  body.forEach((item, index) => {
    const comma = index === body.length - 1 ? "" : ",";
    lines.push(`    ${item.column.padEnd(width)} ${item.definition}${comma}`);
  });
  lines.push(`);`);
  lines.push("");
  lines.push(`-- 常用查询索引`);
  lines.push(`CREATE INDEX idx_${table}_created_at ON ${table} (created_at);`);
  fields
    .filter((field) => field.inList && field.required)
    .forEach((field) => {
      lines.push(
        `CREATE INDEX idx_${table}_${field.column} ON ${table} (${field.column});`
      );
    });
  lines.push("");
  lines.push(`-- 权限码（按需替换）：`);
  lines.push(`-- ${model.module}:list / ${model.module}:create / ${model.module}:update / ${model.module}:delete`);
  return {
    name: `V${version}__create_${table}.sql`,
    path: `backend/skillhub-app/src/main/resources/db/migration/V${version}__create_${table}.sql`,
    content: lines.join("\n") + "\n",
  };
};

/* ------------------------------------------------------------------ *
 *  2. 实体类 + 领域端口（domain）
 * ------------------------------------------------------------------ */

export const generateEntity = (model: CodegenModel): GeneratedFile => {
  const { entity, table, fields } = model;
  const hasStatus = fields.some((field) => field.column === "status");
  const imports = javaImports(fields);
  const lines: string[] = [];
  lines.push(`package com.iflytek.skillhub.domain.${model.module};`);
  lines.push("");
  lines.push(`import jakarta.persistence.Column;`);
  lines.push(`import jakarta.persistence.Entity;`);
  lines.push(`import jakarta.persistence.GeneratedValue;`);
  lines.push(`import jakarta.persistence.GenerationType;`);
  lines.push(`import jakarta.persistence.Id;`);
  lines.push(`import jakarta.persistence.PrePersist;`);
  lines.push(`import jakarta.persistence.PreUpdate;`);
  lines.push(`import jakarta.persistence.Table;`);
  lines.push("");
  lines.push(`import java.time.Clock;`);
  lines.push(`import java.time.Instant;`);
  imports
    .filter((item) => item !== "java.time.Instant")
    .forEach((item) => lines.push(`import ${item};`));
  lines.push("");
  lines.push(`/**`);
  lines.push(` * ${model.title}领域对象（代码生成器骨架，需要按实际业务补充业务方法与约束）。`);
  lines.push(` */`);
  lines.push(`@Entity`);
  lines.push(`@Table(name = "${table}")`);
  lines.push(`public class ${entity} {`);
  lines.push("");
  lines.push(`    @Id`);
  lines.push(`    @GeneratedValue(strategy = GenerationType.IDENTITY)`);
  lines.push(`    private Long id;`);
  lines.push("");
  fields.forEach((field) => {
    const type = JAVA_TYPES[field.type];
    const nullable = field.required ? "false" : "true";
    const length = field.type === "string" ? ", length = 255" : "";
    lines.push(`    @Column(name = "${field.column}", nullable = ${nullable}${length})`);
    lines.push(`    private ${type} ${field.name};`);
    lines.push("");
  });
  lines.push(`    @Column(name = "created_at", nullable = false, updatable = false)`);
  lines.push(`    private Instant createdAt;`);
  lines.push("");
  lines.push(`    @Column(name = "updated_at", nullable = false)`);
  lines.push(`    private Instant updatedAt;`);
  lines.push("");
  lines.push(`    protected ${entity}() {`);
  lines.push(`    }`);
  lines.push("");
  // 构造器：只接收「表单项」字段，与 Request DTO 的字段一一对应
  const ctorFields = fields.filter((field) => field.inForm);
  const ctorArgs = ctorFields
    .map((field) => `${JAVA_TYPES[field.type]} ${field.name}`)
    .join(", ");
  lines.push(`    public ${entity}(${ctorArgs}) {`);
  ctorFields.forEach((field) => {
    lines.push(`        this.${field.name} = ${field.name};`);
  });
  lines.push(`    }`);
  lines.push("");
  lines.push(`    @PrePersist`);
  lines.push(`    void prePersist() {`);
  lines.push(`        this.createdAt = Instant.now(Clock.systemUTC());`);
  lines.push(`        this.updatedAt = this.createdAt;`);
  lines.push(`    }`);
  lines.push("");
  lines.push(`    @PreUpdate`);
  lines.push(`    void preUpdate() {`);
  lines.push(`        this.updatedAt = Instant.now(Clock.systemUTC());`);
  lines.push(`    }`);
  lines.push("");
  lines.push(`    public Long getId() {`);
  lines.push(`        return id;`);
  lines.push(`    }`);
  lines.push("");
  fields.forEach((field) => {
    const type = JAVA_TYPES[field.type];
    const cap = field.name.charAt(0).toUpperCase() + field.name.slice(1);
    lines.push(`    public ${type} get${cap}() {`);
    lines.push(`        return ${field.name};`);
    lines.push(`    }`);
    lines.push("");
    lines.push(`    public void set${cap}(${type} ${field.name}) {`);
    lines.push(`        this.${field.name} = ${field.name};`);
    lines.push(`    }`);
    lines.push("");
  });
  lines.push(`    public Instant getCreatedAt() {`);
  lines.push(`        return createdAt;`);
  lines.push(`    }`);
  lines.push("");
  lines.push(`    public Instant getUpdatedAt() {`);
  lines.push(`        return updatedAt;`);
  lines.push(`    }`);
  lines.push(`}`);
  return {
    name: `${entity}.java`,
    path: `backend/skillhub-domain/src/main/java/com/iflytek/skillhub/domain/${model.module}/${entity}.java`,
    content: lines.join("\n") + "\n",
  };
};

export const generateRepositoryPort = (model: CodegenModel): GeneratedFile => {
  const { entity, module } = model;
  const lines: string[] = [];
  lines.push(`package com.iflytek.skillhub.domain.${module};`);
  lines.push("");
  lines.push(`import org.springframework.data.domain.Page;`);
  lines.push(`import org.springframework.data.domain.Pageable;`);
  lines.push("");
  lines.push(`import java.util.Optional;`);
  lines.push("");
  lines.push(`/**`);
  lines.push(` * ${model.title}领域仓储端口（domain 层只定义端口，实现在 infra 层）。`);
  lines.push(` */`);
  lines.push(`public interface ${entity}Repository {`);
  lines.push("");
  lines.push(`    Optional<${entity}> findById(Long id);`);
  lines.push("");
  lines.push(`    Page<${entity}> search(String search, Pageable pageable);`);
  lines.push("");
  lines.push(`    ${entity} save(${entity} ${toCamel(entity)});`);
  lines.push("");
  lines.push(`    void delete(${entity} ${toCamel(entity)});`);
  lines.push(`}`);
  return {
    name: `${entity}Repository.java`,
    path: `backend/skillhub-domain/src/main/java/com/iflytek/skillhub/domain/${module}/${entity}Repository.java`,
    content: lines.join("\n") + "\n",
  };
};

/* ------------------------------------------------------------------ *
 *  3. DTO（app 层，Java record）
 * ------------------------------------------------------------------ */

export const generateDto = (model: CodegenModel): GeneratedFile[] => {
  const { entity, fields, title } = model;
  const formFields = fields.filter((field) => field.inForm);
  const listFields = fields.filter((field) => field.inList);
  // 出现在列表里或表单项里的字段，都要在响应体里返回（编辑表单要回填）
  const visibleFields = fields.filter(
    (field) => field.inList || field.inForm
  );

  const requestLines: string[] = [];
  requestLines.push(`package com.iflytek.skillhub.dto;`);
  requestLines.push("");
  requestLines.push(`import jakarta.validation.constraints.NotBlank;`);
  requestLines.push(`import jakarta.validation.constraints.NotNull;`);
  requestLines.push("");
  javaImports(formFields).forEach((item) => requestLines.push(`import ${item};`));
  requestLines.push("");
  requestLines.push(`/**`);
  requestLines.push(` * ${title}新增/修改请求体（代码生成器骨架，校验规则请按实际业务补充）。`);
  requestLines.push(` *`);
  requestLines.push(` *   提示：仓库里其它 DTO 用的是 messages.properties 里的 i18n key，`);
  requestLines.push(` *   这里先给中文文案，方便直接跑起来；接入 i18n 时替换成 {validation.xxx.notBlank} 即可。`);
  requestLines.push(` */`);
  requestLines.push(`public record ${entity}Request(`);
  formFields
    .map((field) => {
      const type = JAVA_TYPES[field.type];
      const annotation = field.required
        ? field.type === "string"
          ? `    @NotBlank(message = "${field.label}不能为空"),`
          : `    @NotNull(message = "${field.label}不能为空"),`
        : "";
      return `${annotation}\n    ${type} ${field.name}`;
    })
    .forEach((entry, index, array) => {
      requestLines.push(entry + (index === array.length - 1 ? "" : ","));
    });
  requestLines.push(`) {`);
  requestLines.push(`}`);

  const responseFields = [
    { name: "id", type: "Long" as const },
    ...visibleFields.map((field) => ({
      name: field.name,
      type: JAVA_TYPES[field.type],
    })),
    { name: "createdAt", type: "Instant" as const },
  ];
  const responseImports = new Set<string>();
  responseFields.forEach((field) => {
    if (field.type === "BigDecimal") responseImports.add("java.math.BigDecimal");
    if (field.type === "LocalDate") responseImports.add("java.time.LocalDate");
    if (field.type === "Instant") responseImports.add("java.time.Instant");
  });
  const responseLines: string[] = [];
  responseLines.push(`package com.iflytek.skillhub.dto;`);
  responseLines.push("");
  Array.from(responseImports)
    .sort()
    .forEach((item) => responseLines.push(`import ${item};`));
  responseLines.push("");
  responseLines.push(`/**`);
  responseLines.push(` * ${title}列表 / 详情响应体（代码生成器骨架）。`);
  responseLines.push(` */`);
  responseLines.push(`public record ${entity}Response(`);
  responseFields
    .map((field) => `    ${field.type} ${field.name}`)
    .forEach((entry, index, array) => {
      responseLines.push(entry + (index === array.length - 1 ? "" : ","));
    });
  responseLines.push(`) {`);
  responseLines.push(`}`);

  return [
    {
      name: `${entity}Request.java`,
      path: `backend/skillhub-app/src/main/java/com/iflytek/skillhub/dto/${entity}Request.java`,
      content: requestLines.join("\n") + "\n",
    },
    {
      name: `${entity}Response.java`,
      path: `backend/skillhub-app/src/main/java/com/iflytek/skillhub/dto/${entity}Response.java`,
      content: responseLines.join("\n") + "\n",
    },
  ];
};

/* ------------------------------------------------------------------ *
 *  4. Service（接口 + 实现）
 * ------------------------------------------------------------------ */

export const generateService = (model: CodegenModel): GeneratedFile[] => {
  const { entity, fields, title } = model;
  const camel = toCamel(entity);
  const pascal = entity;

  const ifaceLines: string[] = [];
  ifaceLines.push(`package com.iflytek.skillhub.service;`);
  ifaceLines.push("");
  ifaceLines.push(`import com.iflytek.skillhub.domain.${model.module}.${entity};`);
  ifaceLines.push(`import com.iflytek.skillhub.domain.${model.module}.${entity}Repository;`);
  ifaceLines.push(`import com.iflytek.skillhub.dto.${entity}Request;`);
  ifaceLines.push(`import com.iflytek.skillhub.dto.${entity}Response;`);
  ifaceLines.push(`import com.iflytek.skillhub.dto.PageResponse;`);
  ifaceLines.push("");
  ifaceLines.push(`/**`);
  ifaceLines.push(` * ${title}应用服务（代码生成器骨架，需要按实际业务补充校验与业务规则）。`);
  ifaceLines.push(` *`);
  ifaceLines.push(` * ★ 分页约定：后端页码从 **0** 开始，前端从 **1** 开始，换算在 API 层完成。`);
  ifaceLines.push(` */`);
  ifaceLines.push(`public interface ${pascal}Service {`);
  ifaceLines.push("");
  ifaceLines.push(`    PageResponse<${entity}Response> list(String search, int page, int size);`);
  ifaceLines.push("");
  ifaceLines.push(`    ${entity}Response detail(Long id);`);
  ifaceLines.push("");
  ifaceLines.push(`    ${entity}Response create(${entity}Request request);`);
  ifaceLines.push("");
  ifaceLines.push(`    ${entity}Response update(Long id, ${entity}Request request);`);
  ifaceLines.push("");
  ifaceLines.push(`    void delete(Long id);`);
  ifaceLines.push(`}`);

  const implLines: string[] = [];
  implLines.push(`package com.iflytek.skillhub.service.impl;`);
  implLines.push("");
  implLines.push(`import com.iflytek.skillhub.domain.${model.module}.${entity};`);
  implLines.push(`import com.iflytek.skillhub.domain.${model.module}.${entity}Repository;`);
  implLines.push(`import com.iflytek.skillhub.domain.shared.exception.DomainNotFoundException;`);
  implLines.push(`import com.iflytek.skillhub.dto.${entity}Request;`);
  implLines.push(`import com.iflytek.skillhub.dto.${entity}Response;`);
  implLines.push(`import com.iflytek.skillhub.dto.PageResponse;`);
  implLines.push(`import com.iflytek.skillhub.service.${pascal}Service;`);
  implLines.push(`import org.springframework.data.domain.Page;`);
  implLines.push(`import org.springframework.data.domain.PageRequest;`);
  implLines.push(`import org.springframework.data.domain.Pageable;`);
  implLines.push(`import org.springframework.data.domain.Sort;`);
  implLines.push(`import org.springframework.stereotype.Service;`);
  implLines.push(`import org.springframework.transaction.annotation.Transactional;`);
  implLines.push("");
  implLines.push(`/**`);
  implLines.push(` * ${title}应用服务实现（代码生成器骨架）。`);
  implLines.push(` */`);
  implLines.push(`@Service`);
  implLines.push(`public class ${pascal}ServiceImpl implements ${pascal}Service {`);
  implLines.push("");
  implLines.push(`    private final ${entity}Repository repository;`);
  implLines.push("");
  implLines.push(`    public ${pascal}ServiceImpl(${entity}Repository repository) {`);
  implLines.push(`        this.repository = repository;`);
  implLines.push(`    }`);
  implLines.push("");
  implLines.push(`    @Override`);
  implLines.push(`    @Transactional(readOnly = true)`);
  implLines.push(`    public PageResponse<${entity}Response> list(String search, int page, int size) {`);
  implLines.push(`        Pageable pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"));`);
  implLines.push(`        Page<${entity}> result = repository.search(search, pageable);`);
  implLines.push(`        return new PageResponse<>(`);
  implLines.push(`                result.getContent().stream().map(this::toResponse).toList(),`);
  implLines.push(`                result.getTotalElements(),`);
  implLines.push(`                result.getNumber(),`);
  implLines.push(`                result.getSize()`);
  implLines.push(`        );`);
  implLines.push(`    }`);
  implLines.push("");
  implLines.push(`    @Override`);
  implLines.push(`    @Transactional(readOnly = true)`);
  implLines.push(`    public ${entity}Response detail(Long id) {`);
  implLines.push(`        return toResponse(load(id));`);
  implLines.push(`    }`);
  implLines.push("");
  implLines.push(`    @Override`);
  implLines.push(`    @Transactional`);
  implLines.push(`    public ${entity}Response create(${entity}Request request) {`);
  implLines.push(`        ${entity} entity = new ${entity}(`);
  const formFields = fields.filter((field) => field.inForm);
  formFields
    .map((field) => `                request.${field.name}()`)
    .forEach((entry, index, array) => {
      implLines.push(entry + (index === array.length - 1 ? "" : ","));
    });
  implLines.push(`        );`);
  implLines.push(`        return toResponse(repository.save(entity));`);
  implLines.push(`    }`);
  implLines.push("");
  implLines.push(`    @Override`);
  implLines.push(`    @Transactional`);
  implLines.push(`    public ${entity}Response update(Long id, ${entity}Request request) {`);
  implLines.push(`        ${entity} entity = load(id);`);
  formFields.forEach((field) => {
    const cap = field.name.charAt(0).toUpperCase() + field.name.slice(1);
    implLines.push(`        entity.set${cap}(request.${field.name}());`);
  });
  implLines.push(`        return toResponse(repository.save(entity));`);
  implLines.push(`    }`);
  implLines.push("");
  implLines.push(`    @Override`);
  implLines.push(`    @Transactional`);
  implLines.push(`    public void delete(Long id) {`);
  implLines.push(`        repository.delete(load(id));`);
  implLines.push(`    }`);
  implLines.push("");
  implLines.push(`    private ${entity} load(Long id) {`);
  implLines.push(`        return repository.findById(id)`);
  implLines.push(`                .orElseThrow(() -> new DomainNotFoundException("error.${model.module}.notFound", id));`);
  implLines.push(`    }`);
  implLines.push("");
  implLines.push(`    private ${entity}Response toResponse(${entity} entity) {`);
  implLines.push(`        return new ${entity}Response(`);
  const responseEntries = [
    "entity.getId()",
    ...fields
      .filter((field) => field.inList || field.inForm)
      .map(
        (field) =>
          `entity.get${field.name.charAt(0).toUpperCase()}${field.name.slice(1)}()`
      ),
    "entity.getCreatedAt()",
  ];
  responseEntries
    .forEach((entry, index, array) => {
      implLines.push(`                ${entry}${index === array.length - 1 ? "" : ","}`);
    });
  implLines.push(`        );`);
  implLines.push(`    }`);
  implLines.push(`}`);

  return [
    {
      name: `${pascal}Service.java`,
      path: `backend/skillhub-app/src/main/java/com/iflytek/skillhub/service/${pascal}Service.java`,
      content: ifaceLines.join("\n") + "\n",
    },
    {
      name: `${pascal}ServiceImpl.java`,
      path: `backend/skillhub-app/src/main/java/com/iflytek/skillhub/service/impl/${pascal}ServiceImpl.java`,
      content: implLines.join("\n") + "\n",
    },
  ];
};

/* ------------------------------------------------------------------ *
 *  5. JPA 实现（infra 层）
 * ------------------------------------------------------------------ */

export const generateJpaRepository = (model: CodegenModel): GeneratedFile => {
  const { entity, module, fields } = model;
  const lines: string[] = [];
  lines.push(`package com.iflytek.skillhub.infra.jpa;`);
  lines.push("");
  lines.push(`import com.iflytek.skillhub.domain.${module}.${entity};`);
  lines.push(`import com.iflytek.skillhub.domain.${module}.${entity}Repository;`);
  lines.push(`import org.springframework.data.domain.Page;`);
  lines.push(`import org.springframework.data.domain.Pageable;`);
  lines.push(`import org.springframework.data.jpa.domain.Specification;`);
  lines.push(`import org.springframework.data.jpa.repository.JpaRepository;`);
  lines.push(`import org.springframework.data.jpa.repository.JpaSpecificationExecutor;`);
  lines.push(`import org.springframework.stereotype.Repository;`);
  lines.push(`import org.springframework.util.StringUtils;`);
  lines.push("");
  lines.push(`import java.util.Locale;`);
  lines.push("");
  lines.push(`/**`);
  lines.push(` * ${model.title}仓储的 JPA 实现（代码生成器骨架，搜索条件请按实际业务补充）。`);
  lines.push(` */`);
  lines.push(`@Repository`);
  lines.push(
    `public interface ${entity}JpaRepository extends JpaRepository<${entity}, Long>,`
  );
  lines.push(`        JpaSpecificationExecutor<${entity}>, ${entity}Repository {`);
  lines.push("");
  lines.push(`    @Override`);
  lines.push(`    default Page<${entity}> search(String search, Pageable pageable) {`);
  lines.push(`        Specification<${entity}> specification = Specification.where(null);`);
  lines.push(`        if (StringUtils.hasText(search)) {`);
  lines.push(`            String normalized = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";`);
  const searchable = fields.filter(
    (field) => field.inList && field.type === "string"
  );
  if (searchable.length) {
    lines.push(`            specification = specification.and((root, query, cb) -> cb.or(`);
    searchable
      .map(
        (field) =>
          `                    cb.like(cb.lower(root.get("${field.name}")), normalized)`
      )
      .forEach((entry, index, array) => {
        lines.push(entry + (index === array.length - 1 ? "" : ","));
      });
    lines.push(`            ));`);
  } else {
    lines.push(`            // 没有可用于模糊搜索的文本字段，按实际业务补充`);
  }
  lines.push(`        }`);
  lines.push(`        return findAll(specification, pageable);`);
  lines.push(`    }`);
  lines.push(`}`);
  return {
    name: `${entity}JpaRepository.java`,
    path: `backend/skillhub-infra/src/main/java/com/iflytek/skillhub/infra/jpa/${entity}JpaRepository.java`,
    content: lines.join("\n") + "\n",
  };
};

/* ------------------------------------------------------------------ *
 *  6. Controller（app 层）
 * ------------------------------------------------------------------ */

export const generateController = (model: CodegenModel): GeneratedFile => {
  const { entity, title } = model;
  const url = `/api/v1/admin/${toKebab(entity)}s`;
  /**
   * 本仓库后端是 Session 鉴权 + 角色（ROLE_）授权，没有把「权限码」变成 GrantedAuthority，
   * 所以 @PreAuthorize 用 hasAnyRole，与现有 SysPostController / SysRoleController 保持一致。
   * 权限码（salesorder:list 等）目前只用于前端路由与按钮级控制；
   * 接入后端细粒度权限时，把下面这行换成 hasAuthority('${module}:list') 即可。
   */
  const perm = () => `hasAnyRole('USER_ADMIN', 'SUPER_ADMIN')`;
  const lines: string[] = [];
  lines.push(`package com.iflytek.skillhub.controller.admin;`);
  lines.push("");
  lines.push(`import com.iflytek.skillhub.controller.BaseApiController;`);
  lines.push(`import com.iflytek.skillhub.dto.ApiResponse;`);
  lines.push(`import com.iflytek.skillhub.dto.ApiResponseFactory;`);
  lines.push(`import com.iflytek.skillhub.dto.PageResponse;`);
  lines.push(`import com.iflytek.skillhub.dto.${entity}Request;`);
  lines.push(`import com.iflytek.skillhub.dto.${entity}Response;`);
  lines.push(`import com.iflytek.skillhub.service.${entity}Service;`);
  lines.push(`import jakarta.validation.Valid;`);
  lines.push(`import org.springframework.security.access.prepost.PreAuthorize;`);
  lines.push(`import org.springframework.web.bind.annotation.DeleteMapping;`);
  lines.push(`import org.springframework.web.bind.annotation.GetMapping;`);
  lines.push(`import org.springframework.web.bind.annotation.PathVariable;`);
  lines.push(`import org.springframework.web.bind.annotation.PostMapping;`);
  lines.push(`import org.springframework.web.bind.annotation.PutMapping;`);
  lines.push(`import org.springframework.web.bind.annotation.RequestBody;`);
  lines.push(`import org.springframework.web.bind.annotation.RequestMapping;`);
  lines.push(`import org.springframework.web.bind.annotation.RequestParam;`);
  lines.push(`import org.springframework.web.bind.annotation.RestController;`);
  lines.push("");
  lines.push(`/**`);
  lines.push(` * ${title}管理接口（代码生成器骨架，权限码与消息码请按实际业务替换）。`);
  lines.push(` *`);
  lines.push(` * ★ 别忘了把新接口加进后端的路由鉴权白名单/角色表：`);
  lines.push(` *   skillhub-auth 的 RouteSecurityPolicyRegistry 里补一条`);
  lines.push(` *   RouteAuthorizationPolicy.roles(null, "${url}", "USER_ADMIN", "SUPER_ADMIN")`);
  lines.push(` *   以及 "${url}/**"，否则请求会被路由守卫拦掉。`);
  lines.push(` */`);
  lines.push(`@RestController`);
  lines.push(`@RequestMapping("${url}")`);
  lines.push(`public class ${entity}Controller extends BaseApiController {`);
  lines.push("");
  lines.push(`    private final ${entity}Service service;`);
  lines.push("");
  lines.push(`    public ${entity}Controller(${entity}Service service, ApiResponseFactory responseFactory) {`);
  lines.push(`        super(responseFactory);`);
  lines.push(`        this.service = service;`);
  lines.push(`    }`);
  lines.push("");
  lines.push(`    @GetMapping`);
  lines.push(`    @PreAuthorize("${perm()}")`);
  lines.push(`    public ApiResponse<PageResponse<${entity}Response>> list(`);
  lines.push(`            @RequestParam(required = false) String search,`);
  lines.push(`            @RequestParam(defaultValue = "0") int page,`);
  lines.push(`            @RequestParam(defaultValue = "20") int size) {`);
  lines.push(`        return ok("response.success.read", service.list(search, page, size));`);
  lines.push(`    }`);
  lines.push("");
  lines.push(`    @GetMapping("/{id}")`);
  lines.push(`    @PreAuthorize("${perm()}")`);
  lines.push(`    public ApiResponse<${entity}Response> detail(@PathVariable Long id) {`);
  lines.push(`        return ok("response.success.read", service.detail(id));`);
  lines.push(`    }`);
  lines.push("");
  lines.push(`    @PostMapping`);
  lines.push(`    @PreAuthorize("${perm()}")`);
  lines.push(`    public ApiResponse<${entity}Response> create(@Valid @RequestBody ${entity}Request request) {`);
  lines.push(`        return ok("response.success.created", service.create(request));`);
  lines.push(`    }`);
  lines.push("");
  lines.push(`    @PutMapping("/{id}")`);
  lines.push(`    @PreAuthorize("${perm()}")`);
  lines.push(`    public ApiResponse<${entity}Response> update(@PathVariable Long id,`);
  lines.push(`                                                @Valid @RequestBody ${entity}Request request) {`);
  lines.push(`        return ok("response.success.updated", service.update(id, request));`);
  lines.push(`    }`);
  lines.push("");
  lines.push(`    @DeleteMapping("/{id}")`);
  lines.push(`    @PreAuthorize("${perm()}")`);
  lines.push(`    public ApiResponse<Void> delete(@PathVariable Long id) {`);
  lines.push(`        service.delete(id);`);
  lines.push(`        return ok("response.success.deleted", null);`);
  lines.push(`    }`);
  lines.push(`}`);
  return {
    name: `${entity}Controller.java`,
    path: `backend/skillhub-app/src/main/java/com/iflytek/skillhub/controller/admin/${entity}Controller.java`,
    content: lines.join("\n") + "\n",
  };
};

/* ------------------------------------------------------------------ *
 *  7. 前端 API（TypeScript）
 * ------------------------------------------------------------------ */

export const generateApi = (model: CodegenModel): GeneratedFile => {
  const { entity, module, title } = model;
  const camel = toCamel(entity);
  const url = `/v1/admin/${toKebab(entity)}s`;
  const lines: string[] = [];
  lines.push(`import request from "@/utils/request";`);
  lines.push("");
  lines.push(`/**`);
  lines.push(` * ★ ${title}接口层（代码生成器骨架）`);
  lines.push(` *`);
  lines.push(` *   后端前缀是 /api/v1/*，而前端 request 的 baseURL 已经是 /api，`);
  lines.push(` *   所以这里只写 /v1/... 这一段。`);
  lines.push(` *`);
  lines.push(` *   分页：后端页码 **0-based**，前端 el-pagination **1-based**，`);
  lines.push(` *   换算集中在 toPageParams 里。`);
  lines.push(` */`);
  lines.push("");
  lines.push(`/** 前端页码(1-based) 与后端页码(0-based) 的偏移量 */`);
  lines.push(`const PAGE_OFFSET = 1;`);
  lines.push("");
  lines.push(`/** ${title}列表项 */`);
  lines.push(`export interface ${entity}Item {`);
  lines.push(`  id: number;`);
  model.fields
    .filter((field) => field.inList || field.inForm)
    .forEach((field) => {
      lines.push(`  /** ${field.label} */`);
      lines.push(`  ${field.name}: ${TS_TYPES[field.type]};`);
    });
  lines.push(`  /** 创建时间 */`);
  lines.push(`  createdAt: string;`);
  lines.push(`}`);
  lines.push("");
  lines.push(`/** ${title}查询参数 */`);
  lines.push(`export interface ${entity}Query {`);
  lines.push(`  /** 关键字 */`);
  lines.push(`  search?: string;`);
  lines.push(`  /** 页码（1-based） */`);
  lines.push(`  page?: number;`);
  lines.push(`  /** 每页条数 */`);
  lines.push(`  size?: number;`);
  lines.push(`}`);
  lines.push("");
  lines.push(`/**`);
  lines.push(` * @description 组装分页查询参数`);
  lines.push(` */`);
  lines.push(`function toPageParams(params: ${entity}Query = {}): any {`);
  lines.push(`  const { page, size, ...rest } = params || {};`);
  lines.push(`  const query: any = {`);
  lines.push(`    page: Math.max(0, (Number(page) || 1) - PAGE_OFFSET),`);
  lines.push(`    size: Number(size) || 10,`);
  lines.push(`  };`);
  lines.push(`  Object.keys(rest).forEach((key) => {`);
  lines.push(`    const value = (rest as any)[key];`);
  lines.push(`    if (value !== undefined && value !== null && value !== "") {`);
  lines.push(`      query[key] = value;`);
  lines.push(`    }`);
  lines.push(`  });`);
  lines.push(`  return query;`);
  lines.push(`}`);
  lines.push("");
  lines.push(`/**`);
  lines.push(` * @description ${title}分页列表`);
  lines.push(` */`);
  lines.push(`export function get${entity}Page(params: ${entity}Query = {}) {`);
  lines.push(`  return request({`);
  lines.push(`    url: "${url}",`);
  lines.push(`    method: "get",`);
  lines.push(`    params: toPageParams(params),`);
  lines.push(`  });`);
  lines.push(`}`);
  lines.push("");
  lines.push(`/**`);
  lines.push(` * @description ${title}详情`);
  lines.push(` */`);
  lines.push(`export function get${entity}Detail(id: number | string) {`);
  lines.push(`  return request({`);
  lines.push(`    url: \`${url}/\${id}\`,`);
  lines.push(`    method: "get",`);
  lines.push(`  });`);
  lines.push(`}`);
  lines.push("");
  lines.push(`/**`);
  lines.push(` * @description 新增${title}`);
  lines.push(` */`);
  lines.push(`export function create${entity}(data: any) {`);
  lines.push(`  return request({`);
  lines.push(`    url: "${url}",`);
  lines.push(`    method: "post",`);
  lines.push(`    data,`);
  lines.push(`  });`);
  lines.push(`}`);
  lines.push("");
  lines.push(`/**`);
  lines.push(` * @description 修改${title}`);
  lines.push(` */`);
  lines.push(`export function update${entity}(id: number | string, data: any) {`);
  lines.push(`  return request({`);
  lines.push(`    url: \`${url}/\${id}\`,`);
  lines.push(`    method: "put",`);
  lines.push(`    data,`);
  lines.push(`  });`);
  lines.push(`}`);
  lines.push("");
  lines.push(`/**`);
  lines.push(` * @description 删除${title}`);
  lines.push(` */`);
  lines.push(`export function delete${entity}(id: number | string) {`);
  lines.push(`  return request({`);
  lines.push(`    url: \`${url}/\${id}\`,`);
  lines.push(`    method: "delete",`);
  lines.push(`  });`);
  lines.push(`}`);
  return {
    name: `api/${module}.ts`,
    path: `frontend/src/api/${module}.ts`,
    content: lines.join("\n") + "\n",
  };
};

/* ------------------------------------------------------------------ *
 *  8. 前端 Pinia Store
 * ------------------------------------------------------------------ */

export const generateStore = (model: CodegenModel): GeneratedFile => {
  const { entity, module, title } = model;
  const camel = toCamel(entity);
  const lines: string[] = [];
  lines.push(`import { defineStore } from "pinia";`);
  lines.push(`import { ref } from "vue";`);
  lines.push(`import {`);
  lines.push(`  get${entity}Page,`);
  lines.push(`  type ${entity}Item,`);
  lines.push(`  type ${entity}Query,`);
  lines.push(`} from "@/api/${module}";`);
  lines.push("");
  lines.push(`/**`);
  lines.push(` * ★ ${title}状态（Pinia，代码生成器骨架）`);
  lines.push(` *`);
  lines.push(` *   本模板统一使用 Pinia，**不要**使用 Vuex。`);
  lines.push(` */`);
  lines.push(`export const use${entity}Store = defineStore("${module}", () => {`);
  lines.push(`  const list = ref<${entity}Item[]>([]);`);
  lines.push(`  const total = ref<number>(0);`);
  lines.push(`  const loading = ref<boolean>(false);`);
  lines.push(`  /** 页码：前端 1-based */`);
  lines.push(`  const page = ref<number>(1);`);
  lines.push(`  const size = ref<number>(10);`);
  lines.push(`  const query = ref<${entity}Query>({});`);
  lines.push("");
  lines.push(`  const fetchList = async () => {`);
  lines.push(`    loading.value = true;`);
  lines.push(`    try {`);
  lines.push(`      const res: any = await get${entity}Page({`);
  lines.push(`        ...query.value,`);
  lines.push(`        page: page.value,`);
  lines.push(`        size: size.value,`);
  lines.push(`      });`);
  lines.push(`      const data = (res && res.data) || {};`);
  lines.push(`      list.value = data.items || [];`);
  lines.push(`      total.value = data.total || 0;`);
  lines.push(`    } catch (error) {`);
  lines.push(`      list.value = [];`);
  lines.push(`      total.value = 0;`);
  lines.push(`    } finally {`);
  lines.push(`      loading.value = false;`);
  lines.push(`    }`);
  lines.push(`  };`);
  lines.push("");
  lines.push(`  const search = () => {`);
  lines.push(`    page.value = 1;`);
  lines.push(`    return fetchList();`);
  lines.push(`  };`);
  lines.push("");
  lines.push(`  const reset = () => {`);
  lines.push(`    query.value = {};`);
  lines.push(`    page.value = 1;`);
  lines.push(`    return fetchList();`);
  lines.push(`  };`);
  lines.push("");
  lines.push(`  return { list, total, loading, page, size, query, fetchList, search, reset };`);
  lines.push(`});`);
  return {
    name: `stores/${module}.ts`,
    path: `frontend/src/stores/${module}.ts`,
    content: lines.join("\n") + "\n",
  };
};

/* ------------------------------------------------------------------ *
 *  9. 前端页面（Vue 3 + CrudTable + SearchForm）
 * ------------------------------------------------------------------ */

export const generateView = (model: CodegenModel): GeneratedFile => {
  const { entity, module, title, menuDir } = model;
  const camel = toCamel(entity);
  const listFields = model.fields.filter((field) => field.inList);
  const formFields = model.fields.filter((field) => field.inForm);

  const lines: string[] = [];
  lines.push(`<template>`);
  lines.push(`  <div class="erp-page">`);
  lines.push(`    <el-card shadow="never" class="erp-page__card">`);
  lines.push(`      <search-form`);
  lines.push(`        v-model="query"`);
  lines.push(`        :fields="searchFields"`);
  lines.push(`        :loading="loading"`);
  lines.push(`        @search="handleSearch"`);
  lines.push(`        @reset="handleReset"`);
  lines.push(`      />`);
  lines.push(`    </el-card>`);
  lines.push("");
  lines.push(`    <el-card shadow="never" class="erp-page__card">`);
  lines.push(`      <template #header>`);
  lines.push(`        <div class="erp-page__toolbar">`);
  lines.push(`          <div class="erp-page__toolbar-left">`);
  lines.push(`            <el-button`);
  lines.push(`              v-permissions="'${module}:create'"`);
  lines.push(`              type="primary"`);
  lines.push(`              :icon="Plus"`);
  lines.push(`              @click="handleCreate"`);
  lines.push(`            >`);
  lines.push(`              新增`);
  lines.push(`            </el-button>`);
  lines.push(`            <el-button`);
  lines.push(`              v-permissions="'${module}:delete'"`);
  lines.push(`              type="danger"`);
  lines.push(`              :icon="Delete"`);
  lines.push(`              :disabled="!selection.length"`);
  lines.push(`              @click="handleBatchDelete"`);
  lines.push(`            >`);
  lines.push(`              批量删除`);
  lines.push(`            </el-button>`);
  lines.push(`            <excel-export-button`);
  lines.push(`              :columns="columns"`);
  lines.push(`              :data="list"`);
  lines.push(`              filename="${title}"`);
  lines.push(`            />`);
  lines.push(`          </div>`);
  lines.push(`          <el-button :icon="Refresh" @click="handleRefresh">刷新</el-button>`);
  lines.push(`        </div>`);
  lines.push(`      </template>`);
  lines.push("");
  lines.push(`      <crud-table`);
  lines.push(`        v-model:page="page"`);
  lines.push(`        v-model:size="size"`);
  lines.push(`        :columns="columns"`);
  lines.push(`        :data="list"`);
  lines.push(`        :total="total"`);
  lines.push(`        :loading="loading"`);
  lines.push(`        selection`);
  lines.push(`        show-edit`);
  lines.push(`        show-delete`);
  lines.push(`        :edit-permission="'${module}:update'"`);
  lines.push(`        :delete-permission="'${module}:delete'"`);
  lines.push(`        @query="fetchList"`);
  lines.push(`        @refresh="handleRefresh"`);
  lines.push(`        @row-edit="handleEdit"`);
  lines.push(`        @row-delete="handleDelete"`);
  lines.push(`        @selection-change="handleSelectionChange"`);
  lines.push(`      />`);
  lines.push(`    </el-card>`);
  lines.push("");
  lines.push(`    <el-dialog`);
  lines.push(`      v-model="dialogVisible"`);
  lines.push(`      :title="dialogTitle"`);
  lines.push(`      width="560px"`);
  lines.push(`      destroy-on-close`);
  lines.push(`      @closed="handleDialogClosed"`);
  lines.push(`    >`);
  lines.push(`      <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">`);
  formFields.forEach((field) => {
    lines.push(`        <el-form-item label="${field.label}" prop="${field.name}">`);
    lines.push(`          ${formControl(field)}`);
    lines.push(`        </el-form-item>`);
  });
  lines.push(`      </el-form>`);
  lines.push(`      <template #footer>`);
  lines.push(`        <el-button @click="dialogVisible = false">取 消</el-button>`);
  lines.push(`        <el-button type="primary" :loading="submitting" @click="handleSubmit">`);
  lines.push(`          确 定`);
  lines.push(`        </el-button>`);
  lines.push(`      </template>`);
  lines.push(`    </el-dialog>`);
  lines.push(`  </div>`);
  lines.push(`</template>`);
  lines.push("");
  lines.push(`<script setup lang="ts">`);
  lines.push(`/**`);
  lines.push(` * ★ ${title} —— ${menuDir}`);
  lines.push(` *`);
  lines.push(` *   代码生成器骨架：复用 CrudTable / SearchForm / ExcelExportButton，`);
  lines.push(` *   数据取自 Pinia store。需要按实际业务补充校验、枚举、联动等。`);
  lines.push(` */`);
  lines.push(`import { onMounted, reactive, ref } from "vue";`);
  lines.push(`import { storeToRefs } from "pinia";`);
  lines.push(`import { ElMessage, ElMessageBox } from "element-plus";`);
  lines.push(`import { Delete, Plus, Refresh } from "@element-plus/icons-vue";`);
  lines.push(`import CrudTable from "@/components/erp/CrudTable.vue";`);
  lines.push(`import SearchForm from "@/components/erp/SearchForm.vue";`);
  lines.push(`import ExcelExportButton from "@/components/erp/ExcelExportButton.vue";`);
  lines.push(`import {`);
  lines.push(`  create${entity},`);
  lines.push(`  delete${entity},`);
  lines.push(`  update${entity},`);
  lines.push(`} from "@/api/${module}";`);
  lines.push(`import { use${entity}Store } from "@/stores/${module}";`);
  lines.push("");
  lines.push(`defineOptions({`);
  lines.push(`  name: "${entity}Page",`);
  lines.push(`});`);
  lines.push("");
  lines.push(`const store = use${entity}Store();`);
  lines.push("");
  lines.push(`// ★ 用 storeToRefs 取 state，直接解构 store 会丢响应性`);
  lines.push(`const { list, total, loading, page, size, query } = storeToRefs(store);`);
  lines.push("");
  lines.push(`/** 查询条件（SearchForm 支持 input / select / date / daterange / dict / tree） */`);
  lines.push(`const searchFields = [`);
  lines.push(`  { prop: "search", label: "关键字", type: "input", placeholder: "请输入关键字" },`);
  lines.push(`];`);
  lines.push("");
  lines.push(`/** 列表列定义（与 CrudTable 的 columns 格式一致） */`);
  lines.push(`const columns = [`);
  lines.push(`  { prop: "index", label: "序号", render: "index", width: 70, align: "center" },`);
  listFields.forEach((field) => {
    lines.push(
      `  { prop: "${field.name}", label: "${field.label}", minWidth: ${listWidth(field)} },`
    );
  });
  lines.push(`];`);
  lines.push("");
  lines.push(`const selection = ref<any[]>([]);`);
  lines.push(`const submitting = ref<boolean>(false);`);
  lines.push(`const dialogVisible = ref<boolean>(false);`);
  lines.push(`const dialogTitle = ref<string>("");`);
  lines.push(`const formRef = ref<any>();`);
  lines.push(`const form = reactive<any>({`);
  lines.push(`  id: undefined,`);
  formFields.forEach((field) => {
    const init =
      field.type === "bool"
        ? "false"
        : field.type === "int" || field.type === "long" || field.type === "decimal"
          ? "0"
          : '""';
    lines.push(`  ${field.name}: ${init},`);
  });
  lines.push(`});`);
  lines.push("");
  lines.push(`const rules = {`);
  formFields
    .filter((field) => field.required)
    .forEach((field) => {
      lines.push(
        `  ${field.name}: [{ required: true, message: "请输入${field.label}", trigger: "blur" }],`
      );
    });
  lines.push(`};`);
  lines.push("");
  lines.push(`const fetchList = () => store.fetchList();`);
  lines.push("");
  lines.push(`const handleSearch = () => store.search();`);
  lines.push("");
  lines.push(`const handleReset = () => store.reset();`);
  lines.push("");
  lines.push(`const handleRefresh = () => fetchList();`);
  lines.push("");
  lines.push(`const handleSelectionChange = (rows: any[]) => {`);
  lines.push(`  selection.value = rows;`);
  lines.push(`};`);
  lines.push("");
  lines.push(`const resetForm = () => {`);
  lines.push(`  form.id = undefined;`);
  formFields.forEach((field) => {
    const init =
      field.type === "bool"
        ? "false"
        : field.type === "int" || field.type === "long" || field.type === "decimal"
          ? "0"
          : '""';
    lines.push(`  form.${field.name} = ${init};`);
  });
  lines.push(`};`);
  lines.push("");
  lines.push(`const handleCreate = () => {`);
  lines.push(`  resetForm();`);
  lines.push(`  dialogTitle.value = "新增${title}";`);
  lines.push(`  dialogVisible.value = true;`);
  lines.push(`};`);
  lines.push("");
  lines.push(`const handleEdit = (row: any) => {`);
  lines.push(`  resetForm();`);
  lines.push(`  form.id = row.id;`);
  formFields.forEach((field) => {
    lines.push(`  form.${field.name} = row.${field.name};`);
  });
  lines.push(`  dialogTitle.value = "编辑${title}";`);
  lines.push(`  dialogVisible.value = true;`);
  lines.push(`};`);
  lines.push("");
  lines.push(`const handleDialogClosed = () => {`);
  lines.push(`  if (formRef.value) formRef.value.clearValidate();`);
  lines.push(`};`);
  lines.push("");
  lines.push(`const handleSubmit = async () => {`);
  lines.push(`  if (!formRef.value) return;`);
  lines.push(`  await formRef.value.validate();`);
  lines.push(`  submitting.value = true;`);
  lines.push(`  try {`);
  lines.push(`    if (form.id) {`);
  lines.push(`      await update${entity}(form.id, form);`);
  lines.push(`      ElMessage.success("修改成功");`);
  lines.push(`    } else {`);
  lines.push(`      await create${entity}(form);`);
  lines.push(`      ElMessage.success("新增成功");`);
  lines.push(`    }`);
  lines.push(`    dialogVisible.value = false;`);
  lines.push(`    fetchList();`);
  lines.push(`  } catch (error) {`);
  lines.push(`    // 错误提示已由 request 拦截器统一处理`);
  lines.push(`  } finally {`);
  lines.push(`    submitting.value = false;`);
  lines.push(`  }`);
  lines.push(`};`);
  lines.push("");
  lines.push(`const handleDelete = async (row: any) => {`);
  lines.push(`  try {`);
  lines.push(`    await ElMessageBox.confirm("确定要删除这条记录吗？", "提示", { type: "warning" });`);
  lines.push(`    await delete${entity}(row.id);`);
  lines.push(`    ElMessage.success("删除成功");`);
  lines.push(`    fetchList();`);
  lines.push(`  } catch (error) {`);
  lines.push(`    // 用户取消`);
  lines.push(`  }`);
  lines.push(`};`);
  lines.push("");
  lines.push(`const handleBatchDelete = async () => {`);
  lines.push(`  if (!selection.value.length) return;`);
  lines.push(`  try {`);
  lines.push(`    await ElMessageBox.confirm(`);
  lines.push(`      \`确定要删除选中的 \${selection.value.length} 条记录吗？\`,`);
  lines.push(`      "提示",`);
  lines.push(`      { type: "warning" }`);
  lines.push(`    );`);
  lines.push(`    for (const row of selection.value) {`);
  lines.push(`      await delete${entity}(row.id);`);
  lines.push(`    }`);
  lines.push(`    selection.value = [];`);
  lines.push(`    fetchList();`);
  lines.push(`  } catch (error) {`);
  lines.push(`    // 用户取消或中途失败`);
  lines.push(`  }`);
  lines.push(`};`);
  lines.push("");
  lines.push(`onMounted(fetchList);`);
  lines.push(`</script>`);
  lines.push("");
  lines.push(`<style lang="scss" scoped>`);
  lines.push(`.erp-page {`);
  lines.push(`  padding: $base-padding;`);
  lines.push(``);
  lines.push(`  &__card {`);
  lines.push(`    margin-bottom: $base-padding;`);
  lines.push(`  }`);
  lines.push(``);
  lines.push(`  &__toolbar {`);
  lines.push(`    display: flex;`);
  lines.push(`    align-items: center;`);
  lines.push(`    justify-content: space-between;`);
  lines.push(`  }`);
  lines.push(``);
  lines.push(`  &__toolbar-left {`);
  lines.push(`    display: flex;`);
  lines.push(`    align-items: center;`);
  lines.push(`    gap: 8px;`);
  lines.push(`  }`);
  lines.push(`}`);
  lines.push(`</style>`);
  return {
    name: `views/${module}/index.vue`,
    path: `frontend/src/views/${module}/index.vue`,
    content: lines.join("\n") + "\n",
  };
};

/* ------------------------------------------------------------------ *
 *  路由提示
 * ------------------------------------------------------------------ */

export const generateRouterHint = (model: CodegenModel): GeneratedFile => {
  const { entity, module, title, menuDir } = model;
  const lines: string[] = [];
  lines.push(`// 把下面这段加进 src/router/index.js 的 asyncRoutes`);
  lines.push(`{`);
  lines.push(`  path: "/${module}",`);
  lines.push(`  component: Layout,`);
  lines.push(`  name: "${entity}",`);
  lines.push(`  redirect: "/${module}/index",`);
  lines.push(`  meta: {`);
  lines.push(`    title: "${menuDir}",`);
  lines.push(`    icon: "list-ul",`);
  lines.push(`  },`);
  lines.push(`  children: [`);
  lines.push(`    {`);
  lines.push(`      path: "/${module}/index",`);
  lines.push(`      name: "${entity}Index",`);
  lines.push(`      component: () => import("@/views/${module}/index.vue"),`);
  lines.push(`      meta: {`);
  lines.push(`        permissions: ["${module}:list"],`);
  lines.push(`        title: "${title}",`);
  lines.push(`        icon: "list-ul",`);
  lines.push(`      },`);
  lines.push(`    },`);
  lines.push(`  ],`);
  lines.push(`},`);
  return {
    name: "router-snippet.js",
    path: "src/router/index.js（追加到 asyncRoutes）",
    content: lines.join("\n") + "\n",
  };
};
