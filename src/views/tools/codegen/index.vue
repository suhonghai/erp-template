<template>
  <div class="codegen">
    <el-card shadow="never" class="codegen__card">
      <template #header>
        <div class="codegen__header">
          <span class="codegen__title">代码生成器</span>
          <el-tag type="warning" size="small">生成的是骨架，需要按实际业务补充</el-tag>
        </div>
      </template>

      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="codegen__alert"
        title="用法：先填模块信息与字段列表 → 点「生成代码」→ 在下方各个 tab 里复制或下载文件。"
      />

      <el-form :model="model" label-width="120px" class="codegen__form">
        <el-row :gutter="16">
          <el-col :xs="24" :sm="12" :md="8">
            <el-form-item label="模块名">
              <el-input v-model="model.module" placeholder="如 salesorder（小写）" />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12" :md="8">
            <el-form-item label="中文名">
              <el-input v-model="model.title" placeholder="如 销售订单" />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12" :md="8">
            <el-form-item label="实体名">
              <el-input v-model="model.entity" placeholder="如 SalesOrder" />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12" :md="8">
            <el-form-item label="表名">
              <el-input v-model="model.table" placeholder="如 sys_sales_order" />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12" :md="8">
            <el-form-item label="菜单目录">
              <el-input v-model="model.menuDir" placeholder="如 销售管理" />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12" :md="8">
            <el-form-item label="迁移序号">
              <el-input-number v-model="model.version" :min="1" :step="1" style="width: 100%" />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>

      <el-alert
        type="warning"
        :closable="false"
        show-icon
        class="codegen__alert"
        title="迁移序号必须与后端 db/migration 下已有的最大序号不冲突（Flyway 按版本号升序执行）。"
      />
    </el-card>

    <!-- ================= 字段列表 ================= -->
    <el-card shadow="never" class="codegen__card">
      <template #header>
        <div class="codegen__header">
          <span class="codegen__title">字段列表</span>
          <div>
            <el-button size="small" @click="handleAddField">新增字段</el-button>
            <el-button size="small" type="primary" plain @click="jsonVisible = true">
              从 JSON 导入
            </el-button>
          </div>
        </div>
      </template>

      <el-table :data="model.fields" border stripe size="small">
        <el-table-column label="字段名" min-width="140">
          <template #default="scope">
            <el-input
              v-model="scope.row.name"
              size="small"
              placeholder="orderNo"
              @blur="syncColumn(scope.row)"
            />
          </template>
        </el-table-column>
        <el-table-column label="列名" min-width="140">
          <template #default="scope">
            <el-input v-model="scope.row.column" size="small" placeholder="order_no" />
          </template>
        </el-table-column>
        <el-table-column label="类型" min-width="150">
          <template #default="scope">
            <el-select v-model="scope.row.type" size="small" style="width: 100%">
              <el-option
                v-for="item in FIELD_TYPES"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="中文名" min-width="130">
          <template #default="scope">
            <el-input v-model="scope.row.label" size="small" placeholder="订单编号" />
          </template>
        </el-table-column>
        <el-table-column label="必填" width="80" align="center">
          <template #default="scope">
            <el-switch v-model="scope.row.required" size="small" />
          </template>
        </el-table-column>
        <el-table-column label="列表列" width="90" align="center">
          <template #default="scope">
            <el-switch v-model="scope.row.inList" size="small" />
          </template>
        </el-table-column>
        <el-table-column label="表单项" width="90" align="center">
          <template #default="scope">
            <el-switch v-model="scope.row.inForm" size="small" />
          </template>
        </el-table-column>
        <el-table-column label="操作" width="80" align="center">
          <template #default="scope">
            <el-button type="danger" link @click="model.fields.splice(scope.$index, 1)">
              删除
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <div class="codegen__actions">
      <el-button type="primary" :icon="MagicStick" :loading="generating" @click="handleGenerate">
        生成代码
      </el-button>
      <el-button :icon="RefreshLeft" @click="handleReset">重置</el-button>
    </div>

    <!-- ================= 生成结果 ================= -->
    <el-card v-if="tabs.length" shadow="never" class="codegen__card">
      <template #header>
        <div class="codegen__header">
          <span class="codegen__title">生成结果</span>
          <el-button size="small" :icon="Download" @click="handleDownloadAll">
            下载全部（逐个文件）
          </el-button>
        </div>
      </template>

      <el-tabs v-model="activeTab">
        <el-tab-pane
          v-for="tab in tabs"
          :key="tab.key"
          :name="tab.key"
          :label="`${tab.label}（${tab.files.length}）`"
        >
          <div v-for="file in tab.files" :key="file.path" class="codegen__file">
            <div class="codegen__file-head">
              <div>
                <span class="codegen__file-name">{{ file.name }}</span>
                <el-tag size="small" type="info" class="codegen__file-path">
                  {{ file.path }}
                </el-tag>
              </div>
              <div>
                <el-button size="small" :icon="CopyDocument" @click="handleCopy(file)">
                  复制
                </el-button>
                <el-button size="small" :icon="Download" @click="handleDownload(file)">
                  下载
                </el-button>
              </div>
            </div>
            <pre class="codegen__code">{{ file.content }}</pre>
          </div>
        </el-tab-pane>
      </el-tabs>
    </el-card>

    <!-- ================= JSON 导入 ================= -->
    <el-dialog v-model="jsonVisible" title="从 JSON 导入字段" width="640px">
      <el-input
        v-model="jsonText"
        type="textarea"
        :rows="14"
        placeholder='[
  { "name": "orderNo", "column": "order_no", "type": "string", "required": true, "label": "订单编号", "inList": true, "inForm": true }
]'
      />
      <template #footer>
        <el-button @click="jsonVisible = false">取 消</el-button>
        <el-button type="primary" @click="handleImportJson">导 入</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
/**
 * ★ 代码生成器
 *
 *   给二次开发者用的工具：填一张「表结构定义」→ 生成一套 CRUD 代码骨架。
 *
 *   ★ 生成结果只是**骨架**，需要用户按实际业务补充（校验规则、权限码、枚举、联动查询等）。
 *   ★ 生成内容对齐本模板现有约定：后端 domain/infra/app 三层、ApiResponse/PageResponse、
 *     后端 0-based 分页 / 前端 1-based 分页、前端 Pinia + TypeScript。
 */
import { reactive, ref } from "vue";
import { ElMessage } from "element-plus";
import {
  CopyDocument,
  Download,
  MagicStick,
  RefreshLeft,
} from "@element-plus/icons-vue";
import {
  createField,
  FIELD_TYPES,
  type CodegenField,
  type CodegenModel,
  type GeneratedFile,
  type GeneratedTab,
} from "./types";
import {
  defaultModel,
  generateApi,
  generateController,
  generateDto,
  generateEntity,
  generateJpaRepository,
  generateRepositoryPort,
  generateRouterHint,
  generateService,
  generateSql,
  generateStore,
  generateView,
  toSnake,
} from "./templates";

defineOptions({
  name: "ToolsCodegen",
});

const model = reactive<CodegenModel>(defaultModel());
const tabs = ref<GeneratedTab[]>([]);
const activeTab = ref<string>("");
const generating = ref<boolean>(false);
const jsonVisible = ref<boolean>(false);
const jsonText = ref<string>("");

/** 字段名改了 → 自动同步列名（用户仍可手动改） */
const syncColumn = (field: CodegenField) => {
  if (field.name && !field.column) {
    field.column = toSnake(field.name);
  }
};

const handleAddField = () => {
  model.fields.push(createField());
};

/** 生成全部文件并按 tab 分组 */
const handleGenerate = async () => {
  if (!model.module || !model.entity || !model.table) {
    ElMessage.warning("模块名、实体名、表名都要填");
    return;
  }
  const fields = model.fields.filter(
    (field) => field.name && field.column && field.label
  );
  if (!fields.length) {
    ElMessage.warning("至少需要一个完整字段（字段名 / 列名 / 中文名）");
    return;
  }
  generating.value = true;
  try {
    // 归一化：实体名 PascalCase、模块名小写
    model.entity = model.entity.charAt(0).toUpperCase() + model.entity.slice(1);
    model.module = toSnake(model.module);

    const result: GeneratedTab[] = [
      { key: "sql", label: "SQL 迁移", files: [generateSql(model)] },
      {
        key: "entity",
        label: "实体类（domain）",
        files: [generateEntity(model), generateRepositoryPort(model)],
      },
      {
        key: "repo",
        label: "仓储实现（infra）",
        files: [generateJpaRepository(model)],
      },
      { key: "dto", label: "DTO", files: generateDto(model) },
      { key: "service", label: "Service", files: generateService(model) },
      { key: "controller", label: "Controller", files: [generateController(model)] },
      { key: "api", label: "前端 API", files: [generateApi(model)] },
      { key: "store", label: "前端 Store（Pinia）", files: [generateStore(model)] },
      { key: "view", label: "前端页面", files: [generateView(model)] },
      { key: "router", label: "路由片段", files: [generateRouterHint(model)] },
    ];
    tabs.value = result;
    activeTab.value = result[0].key;
    ElMessage.success(`已生成 ${result.reduce((sum, tab) => sum + tab.files.length, 0)} 个文件`);
  } catch (error: any) {
    ElMessage.error(`生成失败：${error?.message || error}`);
  } finally {
    generating.value = false;
  }
};

const handleReset = () => {
  Object.assign(model, defaultModel());
  tabs.value = [];
  activeTab.value = "";
};

/** 从 JSON 导入字段 */
const handleImportJson = () => {
  try {
    const parsed = JSON.parse(jsonText.value);
    if (!Array.isArray(parsed)) {
      ElMessage.warning("JSON 必须是数组");
      return;
    }
    const fields = parsed
      .filter((item) => item && item.name)
      .map((item) => ({
        name: String(item.name),
        column: item.column ? String(item.column) : toSnake(String(item.name)),
        type: item.type || "string",
        required: Boolean(item.required),
        label: item.label ? String(item.label) : String(item.name),
        inList: item.inList === undefined ? true : Boolean(item.inList),
        inForm: item.inForm === undefined ? true : Boolean(item.inForm),
      })) as CodegenField[];
    if (!fields.length) {
      ElMessage.warning("没解析到有效字段");
      return;
    }
    model.fields = fields;
    jsonVisible.value = false;
    ElMessage.success(`已导入 ${fields.length} 个字段`);
  } catch (error: any) {
    ElMessage.error(`JSON 解析失败：${error?.message || error}`);
  }
};

/** 复制到剪贴板 */
const handleCopy = async (file: GeneratedFile) => {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(file.content);
    } else {
      const textarea = document.createElement("textarea");
      textarea.value = file.content;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }
    ElMessage.success(`已复制 ${file.name}`);
  } catch (error: any) {
    ElMessage.error(`复制失败：${error?.message || error}`);
  }
};

/** 下载单个文件（纯文本，不引第三方打包库） */
const handleDownload = (file: GeneratedFile) => {
  const blob = new Blob([file.content], {
    type: "text/plain;charset=utf-8;",
  });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
};

/** 下载全部：逐个文件下载（不引 zip 依赖） */
const handleDownloadAll = () => {
  const all = tabs.value.flatMap((tab) => tab.files);
  all.forEach((file, index) => {
    window.setTimeout(() => handleDownload(file), index * 300);
  });
  ElMessage.success(`开始下载 ${all.length} 个文件`);
};
</script>

<style lang="scss" scoped>
.codegen {
  padding: $base-padding;

  &__card {
    margin-bottom: $base-padding;
  }

  &__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  &__title {
    font-size: 15px;
    font-weight: 600;
  }

  &__alert {
    margin-bottom: 16px;
  }

  &__form {
    :deep(.el-form-item) {
      margin-bottom: 12px;
    }
  }

  &__actions {
    display: flex;
    gap: 8px;
    margin-bottom: $base-padding;
  }

  &__file {
    margin-bottom: 20px;

    &-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 8px;
    }

    &-name {
      margin-right: 8px;
      font-weight: 600;
    }

    &-path {
      font-weight: 400;
    }
  }

  &__code {
    max-height: 480px;
    padding: 12px;
    overflow: auto;
    font-family: Menlo, Consolas, monospace;
    font-size: 12px;
    line-height: 1.6;
    background: #1e1e1e;
    border-radius: 4px;
    color: #d4d4d4;
    white-space: pre;
  }
}
</style>
