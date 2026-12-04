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
              v-permissions="'system:dict:create'"
              type="primary"
              :icon="Plus"
              @click="handleCreate"
            >
              新增
            </el-button>
            <el-button
              v-permissions="'system:dict:delete'"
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
              filename="字典类型"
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
        :edit-permission="'system:dict:update'"
        :delete-permission="'system:dict:delete'"
        @query="handleQuery"
        @refresh="handleRefresh"
        @row-edit="handleEdit"
        @row-delete="handleDelete"
        @selection-change="handleSelectionChange"
      >
        <template #col-items="{ row }">
          <el-button
            v-permissions="'system:dict-item:list'"
            type="primary"
            link
            @click="handleGoItems(row)"
          >
            字典项
          </el-button>
        </template>
      </crud-table>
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
        <el-form-item label="字典名称" prop="dictName">
          <el-input v-model="form.dictName" placeholder="请输入字典名称" />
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
 * ★ 系统管理 —— 字典类型
 *   字典项是它的子页面（/system/dict-item），从列表里点「字典项」带 dictType 过去。
 */
import { onMounted, reactive, ref } from "vue";
import { useRouter } from "vue-router";
import { ElMessage, ElMessageBox } from "element-plus";
import { Delete, Plus, Refresh } from "@element-plus/icons-vue";
import CrudTable from "@/components/erp/CrudTable.vue";
import SearchForm from "@/components/erp/SearchForm.vue";
import ExcelExportButton from "@/components/erp/ExcelExportButton.vue";
import {
  createDict,
  deleteDict,
  getDictPage,
  updateDict,
} from "@/api/system";
import { STATUS_OPTIONS } from "../constants";

defineOptions({
  name: "SystemDict",
});

const router = useRouter();

const searchFields = [
  {
    prop: "search",
    label: "关键字",
    type: "input",
    placeholder: "字典类型/名称",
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
  { prop: "dictType", label: "字典类型", minWidth: 180 },
  { prop: "dictName", label: "字典名称", minWidth: 160 },
  {
    prop: "status",
    label: "状态",
    width: 100,
    align: "center",
    render: "status",
    options: STATUS_OPTIONS,
  },
  { prop: "remark", label: "备注", minWidth: 200, showOverflowTooltip: true },
  { prop: "createdAt", label: "创建时间", width: 170, align: "center" },
  {
    prop: "items",
    label: "字典项",
    width: 110,
    align: "center",
    slot: "items",
    fixed: "right",
  },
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
  dictName: "",
  status: "1",
  remark: "",
});

const rules = {
  dictType: [{ required: true, message: "请输入字典类型", trigger: "blur" }],
  dictName: [{ required: true, message: "请输入字典名称", trigger: "blur" }],
};

const fetchList = async () => {
  loading.value = true;
  try {
    const res = await getDictPage({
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
  form.id = undefined;
  form.dictType = "";
  form.dictName = "";
  form.status = "1";
  form.remark = "";
};

const handleCreate = () => {
  resetForm();
  dialogTitle.value = "新增字典类型";
  dialogVisible.value = true;
};

const handleEdit = (row: any) => {
  resetForm();
  form.id = row.id;
  form.dictType = row.dictType;
  form.dictName = row.dictName;
  form.status = String(row.status ?? "1");
  form.remark = row.remark || "";
  dialogTitle.value = "编辑字典类型";
  dialogVisible.value = true;
};

const handleDialogClosed = () => {
  if (formRef.value) formRef.value.clearValidate();
};

const buildPayload = () => ({
  dictType: form.dictType,
  dictName: form.dictName,
  status: form.status,
  remark: form.remark,
});

const handleSubmit = async () => {
  if (!formRef.value) return;
  await formRef.value.validate();
  submitting.value = true;
  try {
    if (form.id) {
      await updateDict(form.id, buildPayload());
      ElMessage.success("修改成功");
    } else {
      await createDict(buildPayload());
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

/** 跳到字典项子页，并带上当前字典类型 */
const handleGoItems = (row: any) => {
  router.push({
    path: "/system/dict-item",
    query: { dictType: row.dictType },
  });
};

const removeDict = async (id: any) => {
  await deleteDict(id);
  ElMessage.success("删除成功");
};

const handleDelete = async (row: any) => {
  try {
    await ElMessageBox.confirm(
      `确定要删除字典类型「${row.dictName}」吗？其下字典项可能一并失效。`,
      "提示",
      { type: "warning" }
    );
    await removeDict(row.id);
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
      `确定要删除选中的 ${selection.value.length} 个字典类型吗？`,
      "提示",
      { type: "warning" }
    );
    for (const row of selection.value) {
      await removeDict(row.id);
    }
    selection.value = [];
    fetchList();
  } catch (error) {
    // 用户取消或中途失败
  }
};

onMounted(fetchList);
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
