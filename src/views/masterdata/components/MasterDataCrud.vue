<template>
  <div class="erp-page">
    <el-card shadow="never" class="erp-page__card">
      <search-form
        v-model="query"
        :fields="searchFields"
        :loading="loading"
        @search="handleSearch"
        @reset="handleReset"
      />
    </el-card>

    <el-card shadow="never" class="erp-page__card">
      <template #header>
        <div class="erp-page__toolbar">
          <div class="erp-page__toolbar-left">
            <el-button
              v-permissions="createPermission || `${permissionPrefix}:create`"
              type="primary"
              :icon="Plus"
              @click="handleCreate"
            >
              新增
            </el-button>
            <el-button
              v-permissions="deletePermission || `${permissionPrefix}:delete`"
              type="danger"
              :icon="Delete"
              :disabled="!selection.length"
              @click="handleBatchDelete"
            >
              批量删除
            </el-button>
            <excel-export-button
              :columns="columns"
              :data="list"
              :filename="exportName"
            />
          </div>
          <el-button :icon="Refresh" @click="handleRefresh">刷新</el-button>
        </div>
      </template>

      <crud-table
        v-model:page="page"
        v-model:size="size"
        :columns="columns"
        :data="list"
        :total="total"
        :loading="loading"
        selection
        show-edit
        show-delete
        :edit-permission="updatePermission || `${permissionPrefix}:update`"
        :delete-permission="deletePermission || `${permissionPrefix}:delete`"
        @query="handleQuery"
        @refresh="handleRefresh"
        @row-edit="handleEdit"
        @row-delete="handleDelete"
        @selection-change="handleSelectionChange"
      />
    </el-card>

    <el-dialog
      v-model="dialogVisible"
      :title="dialogTitle"
      :width="formWidth"
      destroy-on-close
      @closed="handleDialogClosed"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="110px">
        <el-form-item
          v-for="field in formFields"
          :key="field.prop"
          :label="field.label"
          :prop="field.prop"
        >
          <el-input
            v-if="!field.type || field.type === 'input'"
            v-model="form[field.prop]"
            :placeholder="field.placeholder || `请输入${field.label}`"
            :disabled="!!field.disabled"
          />
          <el-input
            v-else-if="field.type === 'textarea'"
            v-model="form[field.prop]"
            type="textarea"
            :rows="field.rows || 3"
            :placeholder="field.placeholder || `请输入${field.label}`"
          />
          <el-input-number
            v-else-if="field.type === 'number'"
            v-model="form[field.prop]"
            :min="field.min ?? 0"
            :max="field.max ?? 999999999"
            :precision="field.precision ?? 2"
            :step="field.step ?? 1"
            controls-position="right"
            style="width: 200px"
          />
          <el-select
            v-else-if="field.type === 'select'"
            v-model="form[field.prop]"
            :placeholder="field.placeholder || `请选择${field.label}`"
            :multiple="!!field.multiple"
            :allow-create="!!field.allowCreate"
            :default-first-option="!!field.allowCreate"
            filterable
            clearable
            style="width: 100%"
          >
            <el-option
              v-for="option in resolveOptions(field)"
              :key="option.value"
              :label="option.label"
              :value="option.value"
            />
          </el-select>
          <el-radio-group v-else-if="field.type === 'radio'" v-model="form[field.prop]">
            <el-radio
              v-for="option in resolveOptions(field)"
              :key="option.value"
              :value="option.value"
            >
              {{ option.label }}
            </el-radio>
          </el-radio-group>
          <el-date-picker
            v-else-if="field.type === 'date'"
            v-model="form[field.prop]"
            type="date"
            value-format="YYYY-MM-DD"
            :placeholder="field.placeholder || `请选择${field.label}`"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="handleSubmit">
          确 定
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
/**
 * ★ 主数据通用 CRUD 页面
 *
 *   5 个主数据资源（客户供应商 / 商品 / 仓库 / 计量单位 / 币种）结构完全一样，
 *   这里抽成一个配置驱动的通用页面，各资源页只负责「传配置」。
 *
 *   配置项：
 *   - permissionPrefix  权限码前缀，如 masterdata:partner
 *   - searchFields      查询区字段（SearchForm 的 fields 格式）
 *   - columns           表格列（CrudTable 的 columns 格式）
 *   - formFields        表单字段
 *                       { prop, label, type, options, optionsLoader, ... }
 *                       type: input / textarea / number / select / radio / date
 *                       optionsLoader: () => Promise<any[]> —— 远程下拉（调 /options 接口）
 *   - rules             el-form 校验规则
 *   - api               { page, create, update, remove } 接口函数集合
 *   - exportName        导出文件名
 *   - initialForm       表单初始值
 */
import { onMounted, reactive, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { Delete, Plus, Refresh } from "@element-plus/icons-vue";
import CrudTable from "@/components/erp/CrudTable.vue";
import SearchForm from "@/components/erp/SearchForm.vue";
import ExcelExportButton from "@/components/erp/ExcelExportButton.vue";

defineOptions({
  name: "MasterDataCrud",
});

const props = withDefaults(
  defineProps<{
    /** 权限码前缀，如 masterdata:partner */
    permissionPrefix: string;
    /** 新增按钮权限码（留空则用 `${permissionPrefix}:create`） */
    createPermission?: string;
    /** 编辑按钮权限码（留空则用 `${permissionPrefix}:update`） */
    updatePermission?: string;
    /** 删除按钮权限码（留空则用 `${permissionPrefix}:delete`） */
    deletePermission?: string;
    /** 查询区字段 */
    searchFields: any[];
    /** 表格列 */
    columns: any[];
    /** 表单字段 */
    formFields: any[];
    /** 校验规则 */
    rules?: Record<string, any>;
    /** 接口集合 */
    api: any;
    /** 导出文件名 */
    exportName?: string;
    /** 删除确认框里展示的名称字段（留空则不展示名称） */
    nameProp?: string;
    /** 表单初始值 */
    initialForm?: Record<string, any>;
    /** 弹窗宽度 */
    formWidth?: string;
  }>(),
  {
    rules: () => ({}),
    exportName: "数据导出",
    nameProp: "",
    createPermission: "",
    updatePermission: "",
    deletePermission: "",
    initialForm: () => ({}),
    formWidth: "640px",
  }
);

const loading = ref<boolean>(false);
const submitting = ref<boolean>(false);
const list = ref<any[]>([]);
const total = ref<number>(0);
const page = ref<number>(1);
const size = ref<number>(10);
const query = ref<any>({});
const selection = ref<any[]>([]);

const dialogVisible = ref<boolean>(false);
const dialogTitle = ref<string>("");
const formRef = ref<any>();
const form = reactive<any>({});

/** 远程下拉选项缓存：{ [prop]: [{label, value}] } */
const remoteOptions = reactive<Record<string, any[]>>({});

/** 拉取所有需要远程数据的下拉选项 */
const loadRemoteOptions = async () => {
  for (const field of props.formFields) {
    if (!field.optionsLoader) continue;
    try {
      const res = await field.optionsLoader();
      const data = (res && res.data) || [];
      remoteOptions[field.prop] = Array.isArray(data) ? data : [];
    } catch (error) {
      remoteOptions[field.prop] = [];
    }
  }
};

/** 取字段的下拉选项：静态 options 优先，否则用远程缓存 */
const resolveOptions = (field: any) => {
  if (Array.isArray(field.options)) return field.options;
  return remoteOptions[field.prop] || [];
};

const fetchList = async () => {
  loading.value = true;
  try {
    const res = await props.api.page({
      ...query.value,
      page: page.value,
      size: size.value,
    });
    const data = (res && res.data) || {};
    list.value = data.items || [];
    total.value = data.total || 0;
  } catch (error) {
    list.value = [];
    total.value = 0;
  } finally {
    loading.value = false;
  }
};

const handleSearch = () => {
  page.value = 1;
  fetchList();
};

const handleReset = () => {
  page.value = 1;
  fetchList();
};

const handleQuery = () => fetchList();

const handleRefresh = () => fetchList();

const handleSelectionChange = (rows: any) => {
  selection.value = rows;
};

const resetForm = () => {
  Object.keys(form).forEach((key) => delete form[key]);
  Object.assign(form, JSON.parse(JSON.stringify(props.initialForm || {})));
};

const handleCreate = () => {
  resetForm();
  dialogTitle.value = "新增";
  dialogVisible.value = true;
};

const handleEdit = (row: any) => {
  resetForm();
  form.id = row.id;
  props.formFields.forEach((field: any) => {
    const value = row[field.prop];
    form[field.prop] =
      value === undefined || value === null
        ? props.initialForm[field.prop]
        : field.type === "number"
        ? Number(value)
        : value;
  });
  dialogTitle.value = "编辑";
  dialogVisible.value = true;
};

const handleDialogClosed = () => {
  if (formRef.value) formRef.value.clearValidate();
};

/**
 * 组装提交体。
 * 数字型字段的空值转成 undefined（请求拦截器会剔除 undefined），
 * 避免给后端 BigDecimal 传 "" 导致反序列化失败。
 */
const buildPayload = () => {
  const payload: any = {};
  props.formFields.forEach((field: any) => {
    let value = form[field.prop];
    if (field.type === "number") {
      if (value === "" || value === null || value === undefined) {
        value = undefined;
      } else {
        value = Number(value);
      }
    } else if (field.type === "select" && value === "") {
      // 下拉选空 —— 传 undefined，让后端存 null（而不是空字符串）
      value = undefined;
    }
    if (value === undefined) return;
    payload[field.prop] = value;
  });
  return payload;
};

const handleSubmit = async () => {
  if (!formRef.value) return;
  await formRef.value.validate();
  submitting.value = true;
  try {
    if (form.id) {
      await props.api.update(form.id, buildPayload());
      ElMessage.success("修改成功");
    } else {
      await props.api.create(buildPayload());
      ElMessage.success("新增成功");
    }
    dialogVisible.value = false;
    fetchList();
  } catch (error) {
    // 错误提示已由 request 拦截器统一处理
  } finally {
    submitting.value = false;
  }
};

const removeRow = async (id: any) => {
  await props.api.remove(id);
  ElMessage.success("删除成功");
};

const handleDelete = async (row: any) => {
  try {
    const name = props.nameProp ? row[props.nameProp] : "";
    await ElMessageBox.confirm(
      name ? `确定要删除「${name}」吗？` : "确定要删除这条数据吗？",
      "提示",
      { type: "warning" }
    );
    await removeRow(row.id);
    if (list.value.length === 1 && page.value > 1) page.value -= 1;
    fetchList();
  } catch (error) {
    // 用户取消
  }
};

const handleBatchDelete = async () => {
  if (!selection.value.length) return;
  try {
    await ElMessageBox.confirm(
      `确定要删除选中的 ${selection.value.length} 条数据吗？`,
      "提示",
      { type: "warning" }
    );
    for (const row of selection.value) {
      await removeRow(row.id);
    }
    selection.value = [];
    fetchList();
  } catch (error) {
    // 用户取消或中途失败
  }
};

onMounted(() => {
  loadRemoteOptions();
  fetchList();
});
</script>

<style lang="scss" scoped>
.erp-page {
  padding: $base-padding;

  &__card {
    margin-bottom: $base-padding;
  }

  &__toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  &__toolbar-left {
    display: flex;
    align-items: center;
    gap: 8px;
  }
}
</style>
