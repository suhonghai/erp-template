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
            <el-button type="primary" :icon="Plus" @click="handleCreate">
              新增
            </el-button>
            <el-button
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
              filename="角色管理"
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
        @query="handleQuery"
        @refresh="handleRefresh"
        @row-edit="handleEdit"
        @row-delete="handleDelete"
        @selection-change="handleSelectionChange"
      >
        <!-- 操作列：分配权限 -->
        <template #col-actions="{ row }">
          <el-button type="primary" link @click="openPermission(row)">
            分配权限
          </el-button>
        </template>
      </crud-table>
    </el-card>

    <!-- 新增 / 编辑角色 -->
    <el-dialog
      v-model="dialogVisible"
      :title="dialogTitle"
      width="560px"
      destroy-on-close
      @closed="handleDialogClosed"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
        <el-form-item label="角色编码" prop="roleCode">
          <el-input
            v-model="form.roleCode"
            :disabled="!!form.id"
            placeholder="请输入角色编码，如 EDITOR"
          />
          <div v-if="form.id" class="form-tip">角色编码创建后不可修改</div>
        </el-form-item>
        <el-form-item label="角色名称" prop="roleName">
          <el-input v-model="form.roleName" placeholder="请输入角色名称" />
        </el-form-item>
        <el-form-item label="描述" prop="description">
          <el-input
            v-model="form.description"
            type="textarea"
            :rows="3"
            placeholder="请输入角色描述"
          />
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

    <!-- 分配权限 -->
    <el-drawer
      v-model="permDrawerVisible"
      :title="`分配权限 · ${currentRole?.roleName || ''}`"
      size="480px"
      destroy-on-close
    >
      <div v-loading="permLoading" class="perm-drawer">
        <el-alert
          v-if="!permGroups.length"
          title="暂无可分配的权限"
          type="info"
          :closable="false"
          show-icon
        />
        <div v-for="group in permGroups" :key="group.name" class="perm-group">
          <div class="perm-group__title">{{ group.name }}</div>
          <el-checkbox-group v-model="checkedPermissions">
            <el-checkbox
              v-for="perm in group.items"
              :key="perm.code"
              :value="perm.code"
              class="perm-item"
            >
              {{ perm.name }}
              <span class="perm-code">{{ perm.code }}</span>
            </el-checkbox>
          </el-checkbox-group>
        </div>
      </div>
      <template #footer>
        <el-button @click="permDrawerVisible = false">取 消</el-button>
        <el-button type="primary" :loading="permSubmitting" @click="savePermissions">
          保 存
        </el-button>
      </template>
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
/**
 * ★ 系统管理 —— 角色管理（含权限分配）
 */
import { computed, onMounted, reactive, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { Delete, Plus, Refresh } from "@element-plus/icons-vue";
import CrudTable from "@/components/erp/CrudTable.vue";
import SearchForm from "@/components/erp/SearchForm.vue";
import ExcelExportButton from "@/components/erp/ExcelExportButton.vue";
import {
  createRole,
  deleteRole,
  getPermissionList,
  getRolePage,
  getRolePermissions,
  updateRole,
  updateRolePermissions,
} from "@/api/role";
import { STATUS_OPTIONS } from "../constants";

defineOptions({
  name: "SystemRole",
});

const searchFields = [
  { prop: "search", label: "关键字", type: "input", placeholder: "角色编码/名称" },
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
  { prop: "roleCode", label: "角色编码", minWidth: 140 },
  { prop: "roleName", label: "角色名称", minWidth: 140 },
  { prop: "userCount", label: "用户数", width: 90, align: "center" },
  {
    prop: "status",
    label: "状态",
    width: 100,
    align: "center",
    render: "status",
    options: STATUS_OPTIONS,
  },
  {
    prop: "description",
    label: "描述",
    minWidth: 200,
    showOverflowTooltip: true,
  },
  { prop: "actions", label: "操作", width: 110, align: "center", slot: "actions" },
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
  roleCode: "",
  roleName: "",
  description: "",
  status: "1",
});

const rules = {
  roleCode: [{ required: true, message: "请输入角色编码", trigger: "blur" }],
  roleName: [{ required: true, message: "请输入角色名称", trigger: "blur" }],
};

const fetchList = async () => {
  loading.value = true;
  try {
    const res = await getRolePage({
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
  form.roleCode = "";
  form.roleName = "";
  form.description = "";
  form.status = "1";
};

const handleCreate = () => {
  resetForm();
  dialogTitle.value = "新增角色";
  dialogVisible.value = true;
};

const handleEdit = (row: any) => {
  resetForm();
  form.id = row.id;
  form.roleCode = row.roleCode;
  form.roleName = row.roleName;
  form.description = row.description || "";
  form.status = String(row.status ?? "1");
  dialogTitle.value = "编辑角色";
  dialogVisible.value = true;
};

const handleDialogClosed = () => {
  if (formRef.value) formRef.value.clearValidate();
};

const buildPayload = () => ({
  roleCode: form.roleCode,
  roleName: form.roleName,
  description: form.description,
  status: form.status,
});

const handleSubmit = async () => {
  if (!formRef.value) return;
  await formRef.value.validate();
  submitting.value = true;
  try {
    if (form.id) {
      await updateRole(form.id, buildPayload());
      ElMessage.success("修改成功");
    } else {
      await createRole(buildPayload());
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

const removeRole = async (id: any) => {
  await deleteRole(id);
  ElMessage.success("删除成功");
};

const handleDelete = async (row: any) => {
  try {
    await ElMessageBox.confirm(
      `确定要删除角色「${row.roleName}」吗？`,
      "提示",
      { type: "warning" }
    );
    await removeRole(row.id);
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
      `确定要删除选中的 ${selection.value.length} 个角色吗？`,
      "提示",
      { type: "warning" }
    );
    for (const row of selection.value) {
      await removeRole(row.id);
    }
    selection.value = [];
    fetchList();
  } catch (error) {
    // 用户取消或中途失败
  }
};

/* ------------------------------------------------------------ 权限分配 */
const permDrawerVisible = ref<boolean>(false);
const permLoading = ref<boolean>(false);
const permSubmitting = ref<boolean>(false);
const currentRole = ref<any>(null);
const checkedPermissions = ref<string[]>([]);
const allPermissions = ref<any[]>([]);

/** 按 group 分组展示；后端没给 group 时统一归到「未分组」 */
const permGroups = computed(() => {
  const map = new Map<string, any[]>();
  (allPermissions.value || []).forEach((perm) => {
    const name = perm.group || "未分组";
    if (!map.has(name)) map.set(name, []);
    map.get(name)!.push(perm);
  });
  return Array.from(map.entries()).map(([name, items]) => ({ name, items }));
});

const openPermission = async (row: any) => {
  currentRole.value = row;
  checkedPermissions.value = [];
  permDrawerVisible.value = true;
  permLoading.value = true;
  try {
    const [listRes, ownRes] = await Promise.all([
      getPermissionList(),
      getRolePermissions(row.id),
    ]);
    allPermissions.value = (listRes && listRes.data) || [];
    const own = (ownRes && ownRes.data) || [];
    checkedPermissions.value = Array.isArray(own) ? own.map(String) : [];
  } catch (error) {
    allPermissions.value = [];
  } finally {
    permLoading.value = false;
  }
};

const savePermissions = async () => {
  if (!currentRole.value) return;
  permSubmitting.value = true;
  try {
    await updateRolePermissions(currentRole.value.id, checkedPermissions.value);
    ElMessage.success("权限已保存");
    permDrawerVisible.value = false;
  } catch (error) {
    // 错误提示已由 request 拦截器统一处理
  } finally {
    permSubmitting.value = false;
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

.form-tip {
  font-size: 12px;
  color: #909399;
  line-height: 1.6;
}

.perm-drawer {
  min-height: 200px;
}

.perm-group {
  margin-bottom: 18px;

  &__title {
    font-weight: 600;
    margin-bottom: 8px;
    padding-bottom: 6px;
    border-bottom: 1px solid #ebeef5;
  }
}

.perm-item {
  display: flex;
  align-items: center;
  margin-bottom: 6px;
  width: 100%;
}

.perm-code {
  margin-left: 6px;
  font-size: 12px;
  color: #909399;
}
</style>
