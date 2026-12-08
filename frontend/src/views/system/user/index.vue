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
              v-permissions="'system:user:update'"
              type="success"
              :icon="CircleCheck"
              :disabled="!selection.length"
              @click="handleBatchStatus('ACTIVE')"
            >
              批量启用
            </el-button>
            <el-button
              v-permissions="'system:user:update'"
              type="warning"
              :icon="CircleClose"
              :disabled="!selection.length"
              @click="handleBatchStatus('DISABLED')"
            >
              批量禁用
            </el-button>
            <excel-export-button
              :columns="exportColumns"
              :data="list"
              filename="用户管理"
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
        @query="handleQuery"
        @refresh="handleRefresh"
        @selection-change="handleSelectionChange"
      >
        <template #col-avatarUrl="{ row }">
          <el-avatar :size="34" :src="row.avatarUrl">
            {{ (row.displayName || row.username || "?").charAt(0) }}
          </el-avatar>
        </template>

        <template #col-platformRoles="{ row }">
          <el-tag
            v-for="role in row.platformRoles || []"
            :key="role"
            size="small"
            class="erp-page__role-tag"
          >
            {{ role }}
          </el-tag>
          <span v-if="!(row.platformRoles || []).length">-</span>
        </template>

        <template #col-operation="{ row }">
          <el-button
            v-permissions="'system:user:update'"
            type="primary"
            link
            @click="handleEditRole(row)"
          >
            分配角色
          </el-button>
          <el-button
            v-permissions="'system:user:update'"
            :type="isActive(row) ? 'warning' : 'success'"
            link
            @click="handleToggleStatus(row)"
          >
            {{ isActive(row) ? "禁用" : "启用" }}
          </el-button>
        </template>
      </crud-table>
    </el-card>

    <el-dialog
      v-model="dialogVisible"
      title="分配角色"
      width="480px"
      destroy-on-close
      @closed="handleDialogClosed"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
        <el-form-item label="用户">
          <span>{{ form.displayName }}（{{ form.userId }}）</span>
        </el-form-item>
        <el-form-item label="当前角色">
          <el-tag
            v-for="role in form.platformRoles || []"
            :key="role"
            size="small"
            class="erp-page__role-tag"
          >
            {{ role }}
          </el-tag>
          <span v-if="!(form.platformRoles || []).length">-</span>
        </el-form-item>
        <el-form-item label="分配角色" prop="role">
          <el-select v-model="form.role" placeholder="请选择角色" class="erp-page__full">
            <el-option
              v-for="option in roleOptions"
              :key="option.value"
              :label="option.label"
              :value="option.value"
            />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="handleSubmitRole">
          确 定
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
/**
 * ★ 系统管理 —— 用户管理
 *   后端 /api/v1/admin/users 已有的接口只有三个：
 *   分页列表、分配角色（PUT {userId}/role）、修改状态（PUT {userId}/status），
 *   所以本页的「批量启用/批量禁用」就是逐个调状态接口实现的。
 *
 *   后端返回字段名在不同版本间有差异（userId/id、displayName/username），
 *   这里统一做了兼容取值。
 */
import { onMounted, reactive, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { CircleCheck, CircleClose, Refresh } from "@element-plus/icons-vue";
import CrudTable from "@/components/erp/CrudTable.vue";
import SearchForm from "@/components/erp/SearchForm.vue";
import ExcelExportButton from "@/components/erp/ExcelExportButton.vue";
import { getUserPage, updateUserRole, updateUserStatus } from "@/api/system";
import { getRolePage } from "@/api/role";
import { USER_ROLE_OPTIONS, USER_STATUS_OPTIONS } from "../constants";
import type { CrudColumn, SearchField } from "@/components/erp/types";
import type { ExcelColumn } from "@/utils/xlsx";

defineOptions({
  name: "SystemUser",
});

const searchFields: SearchField[] = [
  {
    prop: "search",
    label: "关键字",
    type: "input",
    placeholder: "姓名/邮箱",
  },
  {
    prop: "status",
    label: "状态",
    type: "select",
    options: USER_STATUS_OPTIONS,
    placeholder: "请选择状态",
  },
];

const columns: CrudColumn[] = [
  { prop: "index", label: "序号", render: "index", width: 70, align: "center" },
  { prop: "avatarUrl", label: "头像", width: 80, align: "center", slot: "avatarUrl" },
  {
    prop: "displayName",
    label: "用户",
    minWidth: 180,
    formatter: (row: any) => row.displayName || row.username || "-",
  },
  { prop: "email", label: "邮箱", minWidth: 200, showOverflowTooltip: true },
  {
    prop: "platformRoles",
    label: "角色",
    minWidth: 200,
    slot: "platformRoles",
    formatter: (row: any) => (row.platformRoles || []).join("、"),
  },
  {
    prop: "status",
    label: "状态",
    width: 110,
    align: "center",
    render: "status",
    options: USER_STATUS_OPTIONS,
  },
  {
    prop: "operation",
    label: "操作",
    width: 190,
    align: "center",
    slot: "operation",
    fixed: "right",
  },
];

/** 导出用列（把展示格式固化下来） */
const exportColumns: ExcelColumn[] = [
  { prop: "displayName", label: "用户", formatter: (row: any) => row.displayName || row.username || "" },
  { prop: "email", label: "邮箱" },
  { prop: "platformRoles", label: "角色", formatter: (row: any) => (row.platformRoles || []).join("、") },
  { prop: "status", label: "状态", formatter: (row: any) => row.status || "" },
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
const formRef = ref<any>();
/**
 * 可分配角色：默认用常量兜底，进页面后换成「角色管理」里的真实数据。
 * 这样新建的自定义角色也能立刻分配，不用改前端常量。
 */
const roleOptions = ref<any[]>(USER_ROLE_OPTIONS);
const form = reactive<any>({
  userId: "",
  displayName: "",
  platformRoles: [],
  role: "",
});

const rules = {
  role: [{ required: true, message: "请选择角色", trigger: "change" }],
};

/** 用户 ID：新契约是 userId，老契约是 id */
const getUserId = (row: any) => row.userId || row.id;

const isActive = (row: any) => String(row.status || "").toUpperCase() === "ACTIVE";

const fetchList = async () => {
  loading.value = true;
  try {
    const res = await getUserPage({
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

const handleDialogClosed = () => {
  if (formRef.value) formRef.value.clearValidate();
};

const handleEditRole = (row: any) => {
  form.userId = getUserId(row);
  form.displayName = row.displayName || row.username || "";
  form.platformRoles = row.platformRoles || [];
  form.role = (row.platformRoles || [])[0] || "";
  dialogVisible.value = true;
};

const handleSubmitRole = async () => {
  if (!formRef.value) return;
  await formRef.value.validate();
  submitting.value = true;
  try {
    await updateUserRole(form.userId, form.role);
    ElMessage.success("角色分配成功");
    dialogVisible.value = false;
    fetchList();
  } catch (error) {
    // 错误提示已由 request 拦截器统一处理
  } finally {
    submitting.value = false;
  }
};

const handleToggleStatus = async (row: any) => {
  const next = isActive(row) ? "DISABLED" : "ACTIVE";
  const label = next === "ACTIVE" ? "启用" : "禁用";
  try {
    await ElMessageBox.confirm(
      `确定要${label}用户「${row.displayName || row.username}」吗？`,
      "提示",
      { type: "warning" }
    );
    await updateUserStatus(getUserId(row), next);
    ElMessage.success(`${label}成功`);
    fetchList();
  } catch (error) {
    // 用户取消
  }
};

const handleBatchStatus = async (status: any) => {
  if (!selection.value.length) return;
  const label = status === "ACTIVE" ? "启用" : "禁用";
  try {
    await ElMessageBox.confirm(
      `确定要${label}选中的 ${selection.value.length} 个用户吗？`,
      "提示",
      { type: "warning" }
    );
    for (const row of selection.value) {
      await updateUserStatus(getUserId(row), status);
    }
    ElMessage.success(`批量${label}成功`);
    selection.value = [];
    fetchList();
  } catch (error) {
    // 用户取消或中途失败
  }
};

/** 从「角色管理」拉可分配角色（含自定义角色），失败时保留常量兜底 */
const loadRoleOptions = async () => {
  try {
    const res: any = await getRolePage({ page: 1, size: 100 });
    const items = res?.data?.items || [];
    const options = items
      .filter((item: any) => String(item.status) === "1")
      .map((item: any) => ({
        label: `${item.roleName}（${item.roleCode}）`,
        value: item.roleCode,
      }));
    // USER 是隐式默认角色（不落 role 表），但必须能选
    if (!options.some((option: any) => option.value === "USER")) {
      options.push({ label: "普通用户（USER）", value: "USER" });
    }
    if (options.length) roleOptions.value = options;
  } catch (error) {
    // 接口失败时保留常量兜底，不影响分配角色主流程
  }
};

onMounted(() => {
  loadRoleOptions();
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

  &__role-tag {
    margin-right: 4px;
  }

  &__full {
    width: 100%;
  }
}
</style>
