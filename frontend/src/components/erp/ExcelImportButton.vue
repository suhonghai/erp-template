<template>
  <div class="excel-import">
    <el-upload
      ref="uploadRef"
      :accept="accept"
      :auto-upload="false"
      :show-file-list="false"
      :disabled="disabled || loading"
      :on-change="handleFileChange"
    >
      <el-button
        :type="buttonType"
        :size="size"
        :icon="Upload"
        class="motion-pressable"
        :loading="loading"
        :disabled="disabled"
      >
        {{ text }}
      </el-button>
    </el-upload>

    <el-button
      :type="buttonType"
      :size="size"
      link
      :icon="Download"
      class="motion-pressable"
      :disabled="disabled"
      @click="handleDownloadTemplate"
    >
      下载模板
    </el-button>

    <!-- ================= 字段映射弹窗 ================= -->
    <el-dialog
      v-model="mappingVisible"
      title="字段映射"
      width="720px"
      destroy-on-close
      @closed="handleMappingClosed"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        title="左侧是文件里的表头，右侧选择它对应哪个字段。系统已按名字自动匹配，可手动调整。"
      />

      <el-table
        v-loading="parsing"
        :data="fileHeaders"
        border
        stripe
        max-height="360"
        class="excel-import__table"
      >
        <el-table-column label="文件表头" min-width="180">
          <template #default="scope">
            <span>{{ scope.row.name || "（空表头）" }}</span>
            <el-tag v-if="scope.row.sample" size="small" type="info" class="excel-import__sample">
              {{ scope.row.sample }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="目标字段" min-width="260">
          <template #default="scope">
            <erp-select
              v-model="mapping[scope.row.index]"
              placeholder="不导入该列"
              clearable
              filterable
              style="width: 100%"
            >
              <el-option
                v-for="column in columns"
                :key="column.prop"
                :label="columnLabel(column)"
                :value="column.prop"
              />
            </erp-select>
          </template>
        </el-table-column>
      </el-table>

      <el-alert
        v-if="unmappedRequired.length"
        type="warning"
        :closable="false"
        show-icon
        class="excel-import__warn"
        :title="`必填字段未映射：${unmappedRequired.join('、')}`"
      />

      <template #footer>
        <el-button class="motion-pressable" @click="mappingVisible = false">取 消</el-button>
        <el-button
          type="primary"
          class="motion-pressable"
          :loading="validating"
          :disabled="unmappedRequired.length > 0"
          @click="handleStartImport"
        >
          开始导入
        </el-button>
      </template>
    </el-dialog>

    <!-- ================= 校验结果弹窗 ================= -->
    <el-dialog
      v-model="resultVisible"
      title="导入校验结果"
      width="640px"
      destroy-on-close
    >
      <el-alert
        type="error"
        :closable="false"
        show-icon
        :title="`共发现 ${errors.length} 处问题，请修正后重新导入`"
      />

      <el-table :data="errors" border stripe max-height="360" class="excel-import__table">
        <el-table-column prop="row" label="行号" width="90" align="center" />
        <el-table-column prop="field" label="字段" width="160" />
        <el-table-column prop="message" label="问题" show-overflow-tooltip />
      </el-table>

      <template #footer>
        <el-button :icon="Download" class="motion-pressable" @click="handleDownloadErrors">下载错误明细</el-button>
        <el-button @click="resultVisible = false">关 闭</el-button>
        <el-button type="primary" @click="resultVisible = false">返回修改</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
/**
 * ★ ERP Excel 导入按钮
 *   纯前端导入：选文件 → 解析 → 字段映射 → 必填/类型校验 → 把对象数组抛给父页面。
 *
 *   本组件**不含任何业务逻辑**：
 *   - 不请求后端；
 *   - 不关心字段含义；
 *   - 只负责「把 Excel 变成对象数组」并做最基础的格式校验。
 *
 *   典型用法：
 *   ```vue
 *   <excel-import-button
 *     :columns="importColumns"
 *     @success="handleImported"
 *   />
 *   ```
 *   父页面在 handleImported 里决定怎么落库（批量调接口 / 走后端导入接口）。
 */
import { computed, ref, type PropType } from "vue";
import { Download, Upload } from "@element-plus/icons-vue";
import { ElMessage } from "element-plus";
import type { ButtonProps } from "element-plus";
import {
  castValue,
  downloadCsv,
  downloadImportTemplate,
  parseExcelFile,
  rowsToObjects,
  type ExcelImportColumn,
} from "@/utils/xlsx";
import ErpSelect from "./ErpSelect.vue";

defineOptions({
  name: "ExcelImportButton",
});

const props = defineProps({
  /** 列定义 [{ prop, label, required, type, example }] */
  columns: {
    type: Array as PropType<ExcelImportColumn[]>,
    default: () => [],
  },
  /**
   * 允许的文件类型。
   *
   * ★ **不支持 .xls**（BIFF8 二进制格式）：底层换成了 exceljs，它读不了 BIFF8。
   *   以前用 SheetJS 时能读，现在遇到会明确报错提示「另存为 .xlsx 或 .csv」。
   *   所以默认 accept 里不再列 .xls —— 让用户在文件选择框里就看不到它，
   *   免得选了才报错。
   */
  accept: {
    type: String,
    default: ".xlsx,.csv",
  },
  /** 按钮文案 */
  text: {
    type: String,
    default: "导入",
  },
  /** 按钮类型 */
  buttonType: {
    type: String as PropType<ButtonProps["type"]>,
    default: "primary",
  },
  /** 按钮尺寸 */
  size: {
    type: String as PropType<ButtonProps["size"]>,
    default: "default",
  },
  disabled: {
    type: Boolean,
    default: false,
  },
  loading: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(["success", "error", "cancel"]);

const uploadRef = ref<any>();

/** 解析出来的二维数组（第一行表头） */
const sheetRows = ref<string[][]>([]);
/** 文件表头（带索引与样例值） */
const fileHeaders = ref<any[]>([]);
/** 文件表头索引 → 目标字段 prop */
const mapping = ref<Record<number, string>>({});

const mappingVisible = ref<boolean>(false);
const resultVisible = ref<boolean>(false);
const parsing = ref<boolean>(false);
const validating = ref<boolean>(false);
const errors = ref<any[]>([]);

const exportColumns = computed<ExcelImportColumn[]>(() =>
  (props.columns || []).filter((column) => column && column.prop)
);

const columnLabel = (column: ExcelImportColumn) =>
  column.label ? `${column.label}（${column.prop}）` : column.prop;

/** 名字归一化：去空格/标点/大小写差异，用于智能匹配 */
const normalize = (text: any) =>
  String(text ?? "")
    .toLowerCase()
    .replace(/[\s_\-()（）:：.、,，/\\]/g, "");

/**
 * 智能匹配：文件表头名 与 目标字段的 prop / label 做归一化比对。
 * 先精确匹配 prop，再匹配 label，都不中就退化成「互相包含」。
 */
const guessMapping = (header: string) => {
  const normalized = normalize(header);
  if (!normalized) return "";
  const exactProp = exportColumns.value.find(
    (column) => normalize(column.prop) === normalized
  );
  if (exactProp) return exactProp.prop;
  const exactLabel = exportColumns.value.find(
    (column) => normalize(column.label) === normalized
  );
  if (exactLabel) return exactLabel.prop;
  /**
   * 模糊匹配：互相包含。
   *
   * ★ 空值必须跳过 —— `"任何字符串".includes("")` 恒为 true。
   *   只要 columns 里有一列没写 label（或 prop），它就会**吞掉所有表头**，
   *   后面的列反而匹配不上（表现为「所有数据都导到了同一列」）。
   */
  const fuzzy = exportColumns.value.find((column) => {
    const prop = normalize(column.prop);
    const label = normalize(column.label);
    if (!prop && !label) return false;
    if (prop && (prop.includes(normalized) || normalized.includes(prop))) return true;
    if (label && (label.includes(normalized) || normalized.includes(label))) return true;
    return false;
  });
  return fuzzy ? fuzzy.prop : "";
};

/** 选中文件 → 解析 → 打开映射弹窗 */
const handleFileChange = async (uploadFile: any) => {
  const file = uploadFile && uploadFile.raw;
  if (!file) return;
  parsing.value = true;
  try {
    const rows = await parseExcelFile(file);
    if (!rows.length) {
      ElMessage.warning("文件里没有读到任何数据");
      emit("error", new Error("文件为空"));
      return;
    }
    const headerRow = rows[0] || [];
    const bodyRows = rows.slice(1);
    if (!bodyRows.length) {
      ElMessage.warning("文件里只有表头，没有数据行");
      emit("error", new Error("没有数据行"));
      return;
    }
    sheetRows.value = rows;
    fileHeaders.value = headerRow.map((name: string, index: number) => ({
      index,
      name,
      sample: bodyRows[0]?.[index] ?? "",
    }));
    const auto: Record<number, string> = {};
    fileHeaders.value.forEach((header) => {
      const target = guessMapping(header.name);
      if (target) auto[header.index] = target;
    });
    mapping.value = auto;
    mappingVisible.value = true;
  } catch (error: any) {
    ElMessage.error(`解析失败：${error?.message || error}`);
    emit("error", error);
  } finally {
    parsing.value = false;
    // 清空文件列表，方便用户改了内容后重新选同一个文件
    if (uploadRef.value) uploadRef.value.clearFiles();
  }
};

/** 必填字段里，哪些还没被映射 */
const unmappedRequired = computed<string[]>(() => {
  const mapped = new Set(Object.values(mapping.value));
  return exportColumns.value
    .filter((column) => column.required && !mapped.has(column.prop))
    .map((column) => column.label || column.prop);
});

/** 「开始导入」→ 生成对象数组 + 校验 */
const handleStartImport = async () => {
  validating.value = true;
  try {
    const headers = fileHeaders.value.map((header: any) => header.name);
    const bodyRows = sheetRows.value.slice(1);
    // 行号按 Excel 实际行号算：第 1 行是表头，数据从第 2 行开始
    const objects = rowsToObjects(bodyRows, headers);

    // 反向索引：目标 prop → 文件列索引
    const propToIndex: Record<string, number> = {};
    Object.keys(mapping.value).forEach((key) => {
      const prop = mapping.value[Number(key)];
      if (prop) propToIndex[prop] = Number(key);
    });

    const problems: any[] = [];
    const result: Array<Record<string, any>> = [];

    objects.forEach((object, rowIndex) => {
      const excelRow = rowIndex + 2;
      const target: Record<string, any> = {};
      exportColumns.value.forEach((column) => {
        const columnIndex = propToIndex[column.prop];
        const raw =
          columnIndex === undefined ? "" : object[headers[columnIndex]] ?? "";
        const text = String(raw).trim();
        if (column.required && !text) {
          problems.push({
            row: excelRow,
            field: column.label || column.prop,
            message: `必填字段「${column.label || column.prop}」为空`,
          });
          return;
        }
        if (!text) {
          target[column.prop] = "";
          return;
        }
        const cast = castValue(text, column.type);
        if (!cast.ok) {
          problems.push({
            row: excelRow,
            field: column.label || column.prop,
            message: cast.message,
          });
          return;
        }
        target[column.prop] = cast.value;
      });
      result.push(target);
    });

    if (problems.length) {
      errors.value = problems;
      resultVisible.value = true;
      // 关掉映射弹窗，改看错误清单
      suppressCancel.value = true;
      mappingVisible.value = false;
      emit("error", problems);
      return;
    }

    suppressCancel.value = true;
    mappingVisible.value = false;
    ElMessage.success(`解析成功，共 ${result.length} 条数据`);
    emit("success", result);
  } catch (error: any) {
    ElMessage.error(`导入失败：${error?.message || error}`);
    emit("error", error);
  } finally {
    validating.value = false;
  }
};

/** 下载导入模板 */
const handleDownloadTemplate = async () => {
  if (!exportColumns.value.length) {
    ElMessage.warning("没有可生成的模板列");
    return;
  }
  try {
    await downloadImportTemplate({
      filename: "数据导入模板",
      columns: exportColumns.value,
    });
  } catch (error: any) {
    ElMessage.error(`模板生成失败：${error?.message || error}`);
  }
};

/** 下载错误明细 */
const handleDownloadErrors = () => {
  const rows = [["行号", "字段", "问题"], ...errors.value.map((item) => [item.row, item.field, item.message])];
  downloadCsv("导入错误明细", rows);
};

/** 关闭映射弹窗时抑制「用户取消」事件（成功导入 / 出错弹结果时用） */
const suppressCancel = ref<boolean>(false);

const handleMappingClosed = () => {
  if (mappingVisible.value) return;
  const suppressed = suppressCancel.value;
  suppressCancel.value = false;
  sheetRows.value = [];
  fileHeaders.value = [];
  mapping.value = {};
  if (!suppressed) {
    // 用户主动取消映射 → 丢弃本次解析结果
    emit("cancel");
  }
};
</script>

<style lang="scss" scoped>
.excel-import {
  display: inline-flex;
  align-items: center;
  gap: 8px;

  &__table {
    margin-top: 12px;

    /* ★ 弹窗里的表格行逐项进入（错峰 20ms，最多 8 行） */
    :deep(.el-table__body tbody tr.el-table__row) {
      animation: motion-rise-in var(--motion-duration-base) var(--motion-ease-entrance) backwards;
    }

    @for $i from 1 through 8 {
      :deep(.el-table__body tbody tr.el-table__row:nth-child(#{$i})) {
        animation-delay: #{($i - 1) * 20}ms;
      }
    }
  }

  &__sample {
    margin-left: 8px;
  }

  &__warn {
    margin-top: 12px;
  }
}
</style>
