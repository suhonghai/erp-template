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
              v-permissions="'system:dept:create'"
              type="primary"
              :icon="Plus"
              @click="handleCreate"
            >
              新增
            </el-button>
            <excel-export-button
              :columns="columns"
              :data="flatList"
              filename="部门管理"
            />
          </div>
          <el-button :icon="Refresh" @click="handleRefresh">刷新</el-button>
        </div>
      </template>

      <crud-table
        :columns="columns"
        :data="filteredTree"
        :total="filteredTree.length"
        :loading="loading"
        row-key="id"
        :show-pagination="false"
        default-expand-all
        show-edit
        show-delete
        :edit-permission="'system:dept:update'"
        :delete-permission="'system:dept:delete'"
        @refresh="handleRefresh"
        @row-edit="handleEdit"
        @row-delete="handleDelete"
      >
        <template #col-parentName="{ row }">
          {{ row.parentName || "-" }}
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
        <el-form-item label="上级部门" prop="parentId">
          <tree-select
            v-model="form.parentId"
            :data="parentOptions"
            placeholder="不选则为顶级部门"
          />
        </el-form-item>
        <el-form-item label="部门编码" prop="deptCode">
          <el-input v-model="form.deptCode" placeholder="请输入部门编码" />
        </el-form-item>
        <el-form-item label="部门名称" prop="deptName">
          <el-input v-model="form.deptName" placeholder="请输入部门名称" />
        </el-form-item>
        <el-form-item label="显示顺序" prop="orderNum">
          <el-input-number v-model="form.orderNum" :min="0" :max="9999" />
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
 * ★ 系统管理 —— 部门管理
 *   后端只有 /admin/depts/tree 一个接口（不分页），所以表格用树形表格，
 *   查询条件在前端做过滤。
 */
import { computed, onMounted, reactive, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { Plus, Refresh } from "@element-plus/icons-vue";
import CrudTable from "@/components/erp/CrudTable.vue";
import SearchForm from "@/components/erp/SearchForm.vue";
import TreeSelect from "@/components/erp/TreeSelect.vue";
import ExcelExportButton from "@/components/erp/ExcelExportButton.vue";
import {
  createDept,
  deleteDept,
  getDeptTree,
  num,
  updateDept,
} from "@/api/system";
import { STATUS_OPTIONS } from "../constants";

defineOptions({
  name: "SystemDept",
});

const searchFields = [
  { prop: "deptName", label: "部门名称", type: "input", placeholder: "请输入部门名称" },
  {
    prop: "status",
    label: "状态",
    type: "select",
    options: STATUS_OPTIONS,
    placeholder: "请选择状态",
  },
];

const columns = [
  { prop: "deptName", label: "部门名称", minWidth: 220 },
  { prop: "deptCode", label: "部门编码", minWidth: 150 },
  { prop: "parentName", label: "上级部门", minWidth: 160 },
  { prop: "orderNum", label: "显示顺序", width: 100, align: "center" },
  {
    prop: "status",
    label: "状态",
    width: 100,
    align: "center",
    render: "status",
    options: STATUS_OPTIONS,
  },
];

const loading = ref<boolean>(false);
const submitting = ref<boolean>(false);
const tree = ref<any[]>([]);
const query = ref<any>({});

const dialogVisible = ref<boolean>(false);
const dialogTitle = ref<string>("");
const formRef = ref<any>();
const form = reactive<any>({
  id: undefined,
  parentId: "0",
  deptCode: "",
  deptName: "",
  orderNum: 0,
  status: "1",
});

const rules = {
  deptCode: [{ required: true, message: "请输入部门编码", trigger: "blur" }],
  deptName: [{ required: true, message: "请输入部门名称", trigger: "blur" }],
};

/** 把树拍平成一维，方便导出和过滤 */
const flatten = (nodes: any, result: any[] = []) => {
  (nodes || []).forEach((node: any) => {
    result.push(node);
    if (node.children && node.children.length) flatten(node.children, result);
  });
  return result;
};

const flatList = computed(() => flatten(tree.value));

/** 按名称/状态过滤树（命中父节点时保留整棵子树） */
const filterTree = (nodes: any, keyword: any, status: any) => {
  return (nodes || [])
    .map((node: any) => {
      const children = filterTree(node.children, keyword, status);
      const hitName = !keyword || String(node.deptName || "").includes(keyword);
      const hitStatus = !status || String(node.status) === String(status);
      if (hitName && hitStatus) return { ...node, children };
      if (children.length) return { ...node, children };
      return null;
    })
    .filter(Boolean);
};

const filteredTree = computed(() =>
  filterTree(tree.value, query.value.deptName || "", query.value.status || "")
);

/** 上级部门下拉：顶级部门用 parentId = "0" 表示 */
const parentOptions = computed(() => [
  {
    id: "0",
    deptName: "顶级部门",
    children: tree.value,
  },
]);

const fetchTree = async () => {
  loading.value = true;
  try {
    const res = await getDeptTree();
    tree.value = Array.isArray(res && res.data) ? res.data : [];
  } catch (error) {
    tree.value = [];
  } finally {
    loading.value = false;
  }
};

const handleSearch = () => {};

const handleReset = () => {};

const handleRefresh = () => fetchTree();

const resetForm = () => {
  form.id = undefined;
  form.parentId = "0";
  form.deptCode = "";
  form.deptName = "";
  form.orderNum = 0;
  form.status = "1";
};

const handleCreate = () => {
  resetForm();
  dialogTitle.value = "新增部门";
  dialogVisible.value = true;
};

const handleEdit = (row: any) => {
  resetForm();
  form.id = row.id;
  form.parentId = row.parentId ?? "0";
  form.deptCode = row.deptCode;
  form.deptName = row.deptName;
  form.orderNum = Number(row.orderNum || 0);
  form.status = String(row.status ?? "1");
  dialogTitle.value = "编辑部门";
  dialogVisible.value = true;
};

const handleDialogClosed = () => {
  if (formRef.value) formRef.value.clearValidate();
};

const buildPayload = () => ({
  parentId: num(form.parentId === "" ? "0" : form.parentId),
  deptCode: form.deptCode,
  deptName: form.deptName,
  orderNum: num(form.orderNum),
  status: form.status,
});

const handleSubmit = async () => {
  if (!formRef.value) return;
  await formRef.value.validate();
  submitting.value = true;
  try {
    if (form.id) {
      await updateDept(form.id, buildPayload());
      ElMessage.success("修改成功");
    } else {
      await createDept(buildPayload());
      ElMessage.success("新增成功");
    }
    dialogVisible.value = false;
    fetchTree();
  } catch (error) {
    // 错误提示已由 request 拦截器统一处理
  } finally {
    submitting.value = false;
  }
};

const handleDelete = async (row: any) => {
  try {
    await ElMessageBox.confirm(
      `确定要删除部门「${row.deptName}」吗？其下子部门会一并删除。`,
      "提示",
      { type: "warning" }
    );
    await deleteDept(row.id);
    ElMessage.success("删除成功");
    fetchTree();
  } catch (error) {
    // 用户取消
  }
};

onMounted(fetchTree);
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
