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
          <el-space wrap :size="8" class="erp-page__toolbar-left">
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
          </el-space>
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

        <!--
          ★ 用户列：
            PC   —— 纯文本；
            手机 —— 名片式（姓名 + 状态标签 + 邮箱），把被裁掉的列信息合并进来，
                    免得窄屏下「只有一列名字、别的什么都看不到」。
        -->
        <template #col-displayName="{ row }">
          <div v-if="isMobile" class="user-cell">
            <div class="user-cell__name">
              {{ row.displayName || row.username || "-" }}
            </div>
            <div class="user-cell__meta">
              <el-tag :type="statusType(row)" size="small" disable-transitions>
                {{ statusText(row) }}
              </el-tag>
              <!-- ★ 角色也放进名片里：手机档只保留「用户 + 操作」两列，
                   角色是识别这个账号的关键信息，不能因为裁列就丢了 -->
              <el-tag
                v-for="role in (row.platformRoles || []).slice(0, 2)"
                :key="role"
                size="small"
                type="info"
                disable-transitions
                class="user-cell__role"
              >
                {{ role }}
              </el-tag>
              <span class="user-cell__email">{{ row.email || "-" }}</span>
            </div>
          </div>
          <span v-else>{{ row.displayName || row.username || "-" }}</span>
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

        <!--
          ★ 操作列：
            PC   —— 两个文字按钮并排；
            窄屏 —— 收进「更多」下拉。
                    原因：操作列一旦 fixed="right"，在 390px 视口下它会占掉
                    半个屏幕、把中间的数据列压成一条缝；就算取消 fixed，
                    4 个 320px 宽的按钮也够不着 —— 必须横滚几百像素。
        -->
        <template #col-operation="{ row }">
          <el-dropdown
            v-if="isCompact"
            trigger="click"
            @command="(command: string) => handleRowCommand(command, row)"
          >
            <el-button type="primary" link>
              更多
              <el-icon><ArrowDown /></el-icon>
            </el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item
                  v-if="canUpdate"
                  command="role"
                >
                  分配角色
                </el-dropdown-item>
                <el-dropdown-item
                  v-if="canUpdate"
                  command="status"
                >
                  {{ isActive(row) ? "禁用" : "启用" }}
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
          <template v-else>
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
        </template>
      </crud-table>
    </el-card>

    <el-dialog
      v-model="dialogVisible"
      title="分配角色"
      width="min(480px, 92vw)"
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
import { computed, onMounted, reactive, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { ArrowDown, CircleCheck, CircleClose } from "@element-plus/icons-vue";
import CrudTable from "@/components/erp/CrudTable.vue";
import SearchForm from "@/components/erp/SearchForm.vue";
import ExcelExportButton from "@/components/erp/ExcelExportButton.vue";
import { getUserPage, updateUserRole, updateUserStatus } from "@/api/system";
import { getRolePage } from "@/api/role";
import { useUserStore } from "@/stores/user";
import { useViewport } from "@/components/erp/useViewport";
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

/**
 * ★ 表格列随视口变化
 *
 *   ★ 插槽名规则：CrudTable 取 `column.slot || 'col-' + column.prop`。
 *     本页的模板用的是 `#col-avatarUrl` / `#col-displayName` /
 *     `#col-platformRoles` / `#col-operation`，
 *     所以列定义里**不能**再写 `slot: "avatarUrl"` 之类 ——
 *     写了名字就对不上，插槽永远不命中（操作列会一直是个空格子）。
 *
 *   PC    —— 完整列（头像 / 用户 / 邮箱 / 角色 / 状态 / 操作），
 *            操作列 fixed="right"，宽 190px。
 *   平板  —— 去掉头像列，操作列**取消 fixed** 并收窄成「更多」下拉。
 *            ★ fixed 的坑：右侧固定列是浮在表格上层的，它一压，
 *              邮箱列就被盖住（820px 视口下必现）。
 *   手机  —— 只留「用户（名片式）」+「操作」两列，
 *            信息合并进单元格里，保证内容真的看得见、按钮也点得到。
 */
const { isMobile, isCompact } = useViewport();

const columns = computed<CrudColumn[]>(() => {
  if (isMobile.value) {
    return [
      {
        prop: "displayName",
        label: "用户",
        minWidth: 150,
      },
      {
        prop: "operation",
        label: "操作",
        width: 90,
        align: "center",
      },
    ];
  }

  if (isCompact.value) {
    // ★ 平板档**保留完整字段**（含头像）。
    //   之前的做法是「宁可少一列也不横滚」，用户明确不接受 ——
    //   「表格部分在宽度较小时为什么字段变少了」。
    //   现在只压缩列宽，放不下就让 el-table 自己横向滚动，
    //   用户能滑到看全所有字段。
    return [
      { prop: "index", label: "序号", render: "index", width: 56, align: "center" },
      { prop: "avatarUrl", label: "头像", width: 64, align: "center" },
      {
        prop: "displayName",
        label: "用户",
        minWidth: 120,
      },
      { prop: "email", label: "邮箱", minWidth: 110, showOverflowTooltip: true },
      {
        prop: "platformRoles",
        label: "角色",
        // ★ 平板档至少要放得下 "SUPER_ADMIN"（约 105px + 单元格内边距），
        //   否则角色编码被硬切一半（用户反馈「角色没显示全」）。
        minWidth: 150,
        showOverflowTooltip: true,
        formatter: (row: any) => (row.platformRoles || []).join("、"),
      },
      {
        prop: "status",
        label: "状态",
        width: 80,
        align: "center",
        render: "status",
        options: USER_STATUS_OPTIONS,
      },
      {
        prop: "operation",
        label: "操作",
        width: 100,
        align: "center",
      },
    ];
  }

  return [
    { prop: "index", label: "序号", render: "index", width: 70, align: "center" },
    { prop: "avatarUrl", label: "头像", width: 80, align: "center" },
    {
      prop: "displayName",
      label: "用户",
      minWidth: 180,
    },
    { prop: "email", label: "邮箱", minWidth: 190, showOverflowTooltip: true },
    {
      prop: "platformRoles",
      label: "角色",
      minWidth: 190,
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
      fixed: "right",
    },
  ];
});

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

/** 状态文案（窄屏时合并进「用户」单元格） */
const statusText = (row: any) => {
  const hit = USER_STATUS_OPTIONS.find(
    (option: any) => String(option.value).toUpperCase() === String(row.status || "").toUpperCase()
  );
  return hit ? hit.label : row.status || "-";
};

/** 状态标签颜色 */
const statusType = (row: any) => {
  const hit = USER_STATUS_OPTIONS.find(
    (option: any) => String(option.value).toUpperCase() === String(row.status || "").toUpperCase()
  );
  return (hit && hit.type) || "info";
};

const userStore = useUserStore();
/** 按钮级权限（下拉菜单项没法用 v-permissions 指令，只能走 store 判断） */
const canUpdate = computed(() => userStore.hasPermission("system:user:update"));

/** 窄屏「更多」下拉的命令分发 */
const handleRowCommand = (command: string, row: any) => {
  if (command === "role") handleEditRole(row);
  if (command === "status") handleToggleStatus(row);
};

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
    /* ★ 窄屏时按钮组必须能换行，否则「导出 / 刷新」直接被挤出视口 */
    flex-wrap: wrap;
    gap: 8px;
  }

  /*
   * ★ 按钮组用 <el-space wrap> 而不是 flex + gap：
   *   el-button 自带 `margin-left: 12px`（相邻按钮生效），
   *   外面再套 flex gap 的话间距会变成 8 + 12 = 20px。
   *   el-space 把每个按钮放进独立的 .el-space__item，
   *   `+` 选择器不再命中 —— 间距只由 el-space 的 size 决定，
   *   而且 wrap 是组件自带的，新页面照抄即可，不用再写 :deep() 归零。
   */
  &__toolbar-left {
    min-width: 0;
    max-width: 100%;
  }

  &__role-tag {
    margin-right: 4px;
  }

  &__full {
    width: 100%;
  }
}

/* 窄屏「用户」单元格里的名片 */
.user-cell {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;

  &__name {
    font-weight: 600;
    color: var(--el-text-color-primary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__meta {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    // ★ 必须允许换行：名片里现在有「状态 + 角色 + 邮箱」三样，
    //   手机档单元格只有 ~155px 宽，不换行会被挤成一团。
    flex-wrap: wrap;
  }

  &__email {
    font-size: 12px;
    color: var(--el-text-color-secondary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

@media screen and (max-width: 768px) {
  .erp-page {
    padding: 10px;

    /* 卡片内边距也收一收，把宽度让给表格 */
    :deep(.el-card__body) {
      padding: 12px;
    }
  }
}
</style>
