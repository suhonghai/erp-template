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
              v-permissions="'system:notice:create'"
              type="primary"
              :icon="Plus"
              @click="handleCreate"
            >
              新增
            </el-button>
            <el-button
              v-permissions="'system:notice:delete'"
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
              filename="公告管理"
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
        :edit-permission="'system:notice:update'"
        :delete-permission="'system:notice:delete'"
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
      width="640px"
      destroy-on-close
      @closed="handleDialogClosed"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
        <el-form-item label="公告标题" prop="title">
          <el-input v-model="form.title" placeholder="请输入公告标题" />
        </el-form-item>
        <el-form-item label="公告类型" prop="noticeType">
          <el-select
            v-model="form.noticeType"
            placeholder="请选择公告类型"
            class="erp-page__full"
          >
            <el-option
              v-for="option in NOTICE_TYPE_OPTIONS"
              :key="option.value"
              :label="option.label"
              :value="option.value"
            />
          </el-select>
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
        <el-form-item label="公告内容" prop="content">
          <el-input
            v-model="form.content"
            type="textarea"
            :rows="6"
            placeholder="请输入公告内容"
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
 * ★ 系统管理 —— 公告管理
 */
import { onMounted, reactive, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { Delete, Plus, Refresh } from "@element-plus/icons-vue";
import CrudTable from "@/components/erp/CrudTable.vue";
import SearchForm from "@/components/erp/SearchForm.vue";
import ExcelExportButton from "@/components/erp/ExcelExportButton.vue";
import {
  createNotice,
  deleteNotice,
  getNoticePage,
  updateNotice,
} from "@/api/system";
import { NOTICE_TYPE_OPTIONS, STATUS_OPTIONS } from "../constants";

defineOptions({
  name: "SystemNotice",
});

const searchFields = [
  { prop: "search", label: "关键字", type: "input", placeholder: "公告标题" },
  {
    prop: "noticeType",
    label: "公告类型",
    type: "select",
    options: NOTICE_TYPE_OPTIONS,
    placeholder: "请选择公告类型",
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
  { prop: "title", label: "公告标题", minWidth: 180, showOverflowTooltip: true },
  {
    prop: "noticeType",
    label: "公告类型",
    width: 110,
    align: "center",
    formatter: (row: any, value: any) => {
      const hit = NOTICE_TYPE_OPTIONS.find((item: any) => item.value === value);
      return hit ? hit.label : value ?? "";
    },
  },
  {
    prop: "status",
    label: "状态",
    width: 100,
    align: "center",
    render: "status",
    options: STATUS_OPTIONS,
  },
  { prop: "publishedAt", label: "发布时间", width: 170, align: "center" },
  { prop: "createdAt", label: "创建时间", width: 170, align: "center" },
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
  title: "",
  noticeType: "1",
  content: "",
  status: "1",
});

const rules = {
  title: [{ required: true, message: "请输入公告标题", trigger: "blur" }],
  noticeType: [{ required: true, message: "请选择公告类型", trigger: "change" }],
};

const fetchList = async () => {
  loading.value = true;
  try {
    const res = await getNoticePage({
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
  form.title = "";
  form.noticeType = "1";
  form.content = "";
  form.status = "1";
};

const handleCreate = () => {
  resetForm();
  dialogTitle.value = "新增公告";
  dialogVisible.value = true;
};

const handleEdit = (row: any) => {
  resetForm();
  form.id = row.id;
  form.title = row.title;
  form.noticeType = String(row.noticeType ?? "1");
  form.content = row.content || "";
  form.status = String(row.status ?? "1");
  dialogTitle.value = "编辑公告";
  dialogVisible.value = true;
};

const handleDialogClosed = () => {
  if (formRef.value) formRef.value.clearValidate();
};

const buildPayload = () => ({
  title: form.title,
  noticeType: form.noticeType,
  content: form.content,
  status: form.status,
});

const handleSubmit = async () => {
  if (!formRef.value) return;
  await formRef.value.validate();
  submitting.value = true;
  try {
    if (form.id) {
      await updateNotice(form.id, buildPayload());
      ElMessage.success("修改成功");
    } else {
      await createNotice(buildPayload());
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

const removeNotice = async (id: any) => {
  await deleteNotice(id);
  ElMessage.success("删除成功");
};

const handleDelete = async (row: any) => {
  try {
    await ElMessageBox.confirm(
      `确定要删除公告「${row.title}」吗？`,
      "提示",
      { type: "warning" }
    );
    await removeNotice(row.id);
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
      `确定要删除选中的 ${selection.value.length} 条公告吗？`,
      "提示",
      { type: "warning" }
    );
    for (const row of selection.value) {
      await removeNotice(row.id);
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

  &__full {
    width: 100%;
  }
}
</style>
