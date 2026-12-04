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
              v-permissions="'system:dict-item:create'"
              type="primary"
              :icon="Plus"
              @click="handleCreate"
            >
              新增
            </el-button>
            <el-button
              v-permissions="'system:dict-item:delete'"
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
              filename="字典项"
            />
          </div>
          <div class="erp-page__toolbar-right">
            <el-button :icon="Back" @click="handleBack">返回字典类型</el-button>
            <el-button :icon="Refresh" @click="handleRefresh">刷新</el-button>
          </div>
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
        :edit-permission="'system:dict-item:update'"
        :delete-permission="'system:dict-item:delete'"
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
      width="560px"
      destroy-on-close
      @closed="handleDialogClosed"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
        <el-form-item label="字典类型" prop="dictType">
          <el-input v-model="form.dictType" placeholder="如 sys_normal_disable" />
        </el-form-item>
        <el-form-item label="字典标签" prop="dictLabel">
          <el-input v-model="form.dictLabel" placeholder="请输入字典标签" />
        </el-form-item>
        <el-form-item label="字典键值" prop="dictValue">
          <el-input v-model="form.dictValue" placeholder="请输入字典键值" />
        </el-form-item>
        <el-form-item label="显示顺序" prop="sortOrder">
          <el-input-number v-model="form.sortOrder" :min="0" :max="9999" />
        </el-form-item>
        <el-form-item label="状态" prop="status">
          <el-radio-group v-model="form.status">
            <el-radio
              v-for="option in STATUS_OPTIONS"
              :key="option.value"
              :value="option.value"
            >
              {{ option.label }}
            </el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="备注" prop="remark">
          <el-input
            v-model="form.remark"
            type="textarea"
            :rows="3"
            placeholder="请输入备注"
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
 * ★ 系统管理 —— 字典项
 *   是「字典管理」的子页面：从字典类型列表点「字典项」带 dictType 跳过来。
 */
import { onMounted, reactive, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ElMessage, ElMessageBox } from "element-plus";
import { Back, Delete, Plus, Refresh } from "@element-plus/icons-vue";
import CrudTable from "@/components/erp/CrudTable.vue";
import SearchForm from "@/components/erp/SearchForm.vue";
import ExcelExportButton from "@/components/erp/ExcelExportButton.vue";
import {
  createDictItem,
  deleteDictItem,
  getDictItemPage,
  num,
  updateDictItem,
} from "@/api/system";
import { STATUS_OPTIONS } from "../constants";

defineOptions({
  name: "SystemDictItem",
});

const route = useRoute();
const router = useRouter();

const searchFields = [
  {
    prop: "dictType",
    label: "字典类型",
    type: "input",
    placeholder: "请输入字典类型",
  },
  {
    prop: "search",
    label: "字典标签",
    type: "input",
    placeholder: "请输入字典标签",
  },
  {
    prop: "status",
    label: "状态",
    type: "select",
    options: STATUS_OPTIONS,
    placeholder: "请选择状态",
  },
];

const columns = [
  { prop: "index", label: "序号", render: "index", width: 70, align: "center" },
  { prop: "dictType", label: "字典类型", minWidth: 160 },
  { prop: "dictLabel", label: "字典标签", minWidth: 140 },
  { prop: "dictValue", label: "字典键值", minWidth: 140 },
  { prop: "sortOrder", label: "显示顺序", width: 100, align: "center" },
  {
    prop: "status",
    label: "状态",
    width: 100,
    align: "center",
    render: "status",
    options: STATUS_OPTIONS,
  },
  { prop: "remark", label: "备注", minWidth: 180, showOverflowTooltip: true },
];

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
const form = reactive<any>({
  id: undefined,
  dictType: "",
  dictLabel: "",
  dictValue: "",
  sortOrder: 0,
  status: "1",
  remark: "",
});

const rules = {
  dictType: [{ required: true, message: "请输入字典类型", trigger: "blur" }],
  dictLabel: [{ required: true, message: "请输入字典标签", trigger: "blur" }],
  dictValue: [{ required: true, message: "请输入字典键值", trigger: "blur" }],
};

const fetchList = async () => {
  loading.value = true;
  try {
    const res = await getDictItemPage({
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

const handleBack = () => router.push("/system/dict");

const resetForm = () => {
  form.id = undefined;
  form.dictType = query.value.dictType || "";
  form.dictLabel = "";
  form.dictValue = "";
  form.sortOrder = 0;
  form.status = "1";
  form.remark = "";
};

const handleCreate = () => {
  resetForm();
  dialogTitle.value = "新增字典项";
  dialogVisible.value = true;
};

const handleEdit = (row: any) => {
  resetForm();
  form.id = row.id;
  form.dictType = row.dictType;
  form.dictLabel = row.dictLabel;
  form.dictValue = row.dictValue;
  form.sortOrder = Number(row.sortOrder || 0);
  form.status = String(row.status ?? "1");
  form.remark = row.remark || "";
  dialogTitle.value = "编辑字典项";
  dialogVisible.value = true;
};

const handleDialogClosed = () => {
  if (formRef.value) formRef.value.clearValidate();
};

const buildPayload = () => ({
  dictType: form.dictType,
  dictLabel: form.dictLabel,
  dictValue: form.dictValue,
  sortOrder: num(form.sortOrder),
  status: form.status,
  remark: form.remark,
});

const handleSubmit = async () => {
  if (!formRef.value) return;
  await formRef.value.validate();
  submitting.value = true;
  try {
    if (form.id) {
      await updateDictItem(form.id, buildPayload());
      ElMessage.success("修改成功");
    } else {
      await createDictItem(buildPayload());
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

const removeDictItem = async (id: any) => {
  await deleteDictItem(id);
  ElMessage.success("删除成功");
};

const handleDelete = async (row: any) => {
  try {
    await ElMessageBox.confirm(
      `确定要删除字典项「${row.dictLabel}」吗？`,
      "提示",
      { type: "warning" }
    );
    await removeDictItem(row.id);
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
      `确定要删除选中的 ${selection.value.length} 个字典项吗？`,
      "提示",
      { type: "warning" }
    );
    for (const row of selection.value) {
      await removeDictItem(row.id);
    }
    selection.value = [];
    fetchList();
  } catch (error) {
    // 用户取消或中途失败
  }
};

onMounted(() => {
  // 从字典类型页跳过来时带上 dictType，直接按该类型过滤
  const dictType = route.query.dictType;
  if (dictType) query.value = { ...query.value, dictType };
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

  &__toolbar-left,
  &__toolbar-right {
    display: flex;
    align-items: center;
    gap: 8px;
  }
}
</style>
