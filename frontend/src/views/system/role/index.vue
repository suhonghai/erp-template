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
              v-permissions="'system:role:create'"
              type="primary"
              :icon="Plus"
              @click="handleCreate"
            >
              新增
            </el-button>
            <el-button
              v-permissions="'system:role:delete'"
              type="danger"
              :icon="Delete"
              :disabled="!selection.length"
              @click="handleBatchDelete"
            >
              批量删除
            </el-button>
            <excel-export-button
              :columns="allColumns"
              :data="list"
              filename="角色管理"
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
        <!--
          ★ 角色列（窄屏用）：
            把「角色名称 + 角色编码 + 状态」合并成一格，
            免得窄屏下为了看个状态还得横滚。
        -->
        <template #col-roleName="{ row }">
          <div v-if="isMobile" class="role-cell">
            <div class="role-cell__name">{{ row.roleName || "-" }}</div>
            <div class="role-cell__meta">
              <el-tag
                :type="statusType(row)"
                size="small"
                disable-transitions
              >
                {{ statusText(row) }}
              </el-tag>
              <span class="role-cell__code">{{ row.roleCode || "-" }}</span>
            </div>
          </div>
          <span v-else>{{ row.roleName || "-" }}</span>
        </template>

        <!--
          ★ 操作列：编辑 / 删除 / 分配权限 / 分配菜单
            PC   —— 4 个文字按钮并排（操作列 320px）；
            窄屏 —— 收进「更多」下拉。
                    ★ 这一列原来是 320px 宽且**没有 fixed**，
                      390px 视口下 4 个按钮落在 x=892~1123，
                      要横滚 500+px 才够得着 —— 现在不用了。
        -->
        <template #col-actions="{ row }">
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
                <el-dropdown-item v-if="canUpdate" command="edit">
                  编辑
                </el-dropdown-item>
                <el-dropdown-item v-if="canDelete" command="delete">
                  删除
                </el-dropdown-item>
                <el-dropdown-item
                  v-if="canAssignPermission"
                  command="permission"
                >
                  分配权限
                </el-dropdown-item>
                <!-- ★ 后端驱动路由改造：给角色分配「菜单」 -->
                <el-dropdown-item v-if="canAssignMenu" command="menu">
                  分配菜单
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
          <template v-else>
            <el-button
              v-permissions="'system:role:update'"
              type="primary"
              link
              @click="handleEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-permissions="'system:role:delete'"
              type="danger"
              link
              @click="handleDelete(row)"
            >
              删除
            </el-button>
            <el-button
              v-permissions="'system:role:assign-permission'"
              type="primary"
              link
              @click="openPermission(row)"
            >
              分配权限
            </el-button>
            <!-- ★ 后端驱动路由改造：给角色分配「菜单」（菜单管理页管的是菜单表） -->
            <el-button
              v-permissions="'system:menu:assign'"
              type="success"
              link
              @click="openMenuAssign(row)"
            >
              分配菜单
            </el-button>
          </template>
        </template>
      </crud-table>
    </el-card>

    <!-- 新增 / 编辑角色 -->
    <el-dialog
      v-model="dialogVisible"
      :title="dialogTitle"
      width="min(560px, 92vw)"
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
      size="min(480px, 92vw)"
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

    <!-- ★ 分配菜单（后端驱动路由：角色 → 菜单） -->
    <el-drawer
      v-model="menuDrawerVisible"
      :title="`分配菜单 · ${currentRole?.roleName || ''}`"
      size="min(640px, 92vw)"
      destroy-on-close
    >
      <div v-loading="menuLoading" class="menu-drawer">
        <div class="menu-drawer__tree">
          <div class="menu-drawer__title">菜单树</div>
          <el-tree
            ref="menuTreeRef"
            :data="menuTreeData"
            :props="{ label: 'menuName', children: 'children' }"
            node-key="id"
            show-checkbox
            default-expand-all
            :check-strictly="false"
            @check="handleMenuCheck"
          />
        </div>
        <div class="menu-drawer__selected">
          <div class="menu-drawer__title">
            已选菜单（{{ selectedMenus.length }}）
          </div>
          <div v-if="!selectedMenus.length" class="menu-drawer__empty">暂未选择</div>
          <el-tag
            v-for="item in selectedMenus"
            :key="item.id"
            class="menu-drawer__tag"
            size="small"
            type="success"
          >
            {{ item.menuName }}
          </el-tag>
        </div>
      </div>
      <template #footer>
        <el-button @click="menuDrawerVisible = false">取 消</el-button>
        <el-button type="primary" :loading="menuSubmitting" @click="saveMenus">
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
import { computed, nextTick, onMounted, reactive, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { ArrowDown, Delete, Plus } from "@element-plus/icons-vue";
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
import { getMenuTree, getRoleMenuIds, updateRoleMenus } from "@/api/menu";
import { useUserStore } from "@/stores/user";
import { useViewport } from "@/components/erp/useViewport";
import { STATUS_OPTIONS } from "../constants";
import type { CrudColumn, SearchField } from "@/components/erp/types";

defineOptions({
  name: "SystemRole",
});

const searchFields: SearchField[] = [
  { prop: "search", label: "关键字", type: "input", placeholder: "角色编码/名称" },
  {
    prop: "status",
    label: "状态",
    type: "select",
    options: STATUS_OPTIONS,
    placeholder: "请选择状态",
  },
];

/**
 * ★ 表格列随视口变化
 *
 *   PC    —— 完整列（编码 / 名称 / 用户数 / 状态 / 描述 / 操作 320px）；
 *   平板  —— 去掉「描述」列（放不下），操作列收窄成「更多」下拉；
 *   手机  —— 只留「角色（编码 + 名称 + 状态合并成一格）」+「操作」。
 */
const { isMobile, isCompact } = useViewport();

/**
 * ★ 完整列（PC 视图 + Excel 导出的列定义）
 *   导出始终用这一份 —— 窄屏下表格列会被裁剪，
 *   但导出的列不能跟着裁（导出的表头必须完整）。
 */
const allColumns: CrudColumn[] = [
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
    minWidth: 180,
    showOverflowTooltip: true,
  },
  { prop: "actions", label: "操作", width: 290, align: "center" },
];

const columns = computed<CrudColumn[]>(() => {
  if (isMobile.value) {
    return [
      {
        prop: "roleName",
        label: "角色",
        minWidth: 130,
      },
      // ★ 不写 slot：CrudTable 默认按 `col-${prop}` 取插槽，
      //   页面里用的是 <template #col-actions>，写死 slot: "actions" 会取不到插槽
      //   （那样「分配权限 / 分配菜单」两个按钮根本不会渲染出来）
      { prop: "actions", label: "操作", width: 90, align: "center" },
    ];
  }

  if (isCompact.value) {
    // ★ 平板档保留完整字段（含「描述」），放不下就横向滚动
    return [
      { prop: "index", label: "序号", render: "index", width: 50, align: "center" },
      { prop: "roleCode", label: "角色编码", minWidth: 110 },
      { prop: "roleName", label: "角色名称", minWidth: 120 },
      { prop: "userCount", label: "用户数", width: 70, align: "center" },
      {
        prop: "status",
        label: "状态",
        width: 80,
        align: "center",
        render: "status",
        options: STATUS_OPTIONS,
      },
      {
        prop: "description",
        label: "描述",
        minWidth: 120,
        showOverflowTooltip: true,
      },
      { prop: "actions", label: "操作", width: 100, align: "center" },
    ];
  }

  return allColumns;
});

const userStore = useUserStore();
/** 按钮级权限（下拉菜单项没法用 v-permissions 指令，只能走 store 判断） */
const canUpdate = computed(() => userStore.hasPermission("system:role:update"));
const canDelete = computed(() => userStore.hasPermission("system:role:delete"));
const canAssignPermission = computed(() =>
  userStore.hasPermission("system:role:assign-permission")
);
const canAssignMenu = computed(() => userStore.hasPermission("system:menu:assign"));

/** 状态文案 / 颜色（窄屏时合并进「角色」单元格） */
const statusText = (row: any) => {
  const hit = STATUS_OPTIONS.find(
    (option: any) => String(option.value) === String(row.status ?? "1")
  );
  return hit ? hit.label : row.status ?? "-";
};

const statusType = (row: any) => {
  const hit = STATUS_OPTIONS.find(
    (option: any) => String(option.value) === String(row.status ?? "1")
  );
  return (hit && hit.type) || "info";
};

/** 窄屏「更多」下拉的命令分发 */
const handleRowCommand = (command: string, row: any) => {
  if (command === "edit") handleEdit(row);
  if (command === "delete") handleDelete(row);
  if (command === "permission") openPermission(row);
  if (command === "menu") openMenuAssign(row);
};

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
/** 权限分组的中文名（后端存的是 group_code，直接展示会是 system / user 这种生硬的词） */
const GROUP_LABELS: Record<string, string> = {
  system: "系统管理",
  user: "用户与账号",
  audit: "审计",
};

const permGroups = computed(() => {
  const map = new Map<string, any[]>();
  (allPermissions.value || []).forEach((perm) => {
    const groupCode = perm.group || "other";
    if (!map.has(groupCode)) map.set(groupCode, []);
    map.get(groupCode)!.push(perm);
  });
  return Array.from(map.entries()).map(([groupCode, items]) => ({
    name: GROUP_LABELS[groupCode] || groupCode,
    items,
  }));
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

/* ------------------------------------------------------------ 分配菜单 */
const menuDrawerVisible = ref<boolean>(false);
const menuLoading = ref<boolean>(false);
const menuSubmitting = ref<boolean>(false);
const menuTreeRef = ref<any>();
const menuTreeData = ref<any[]>([]);
/** 当前勾选的菜单节点（含半选的父级目录） */
const selectedMenus = ref<any[]>([]);

/** 递归收集树里指定 id 的节点 */
const findMenusByIds = (nodes: any[], ids: number[]): any[] => {
  const result: any[] = [];
  (nodes || []).forEach((node) => {
    if (!node) return;
    if (ids.includes(Number(node.id))) result.push(node);
    if (node.children && node.children.length) {
      result.push(...findMenusByIds(node.children, ids));
    }
  });
  return result;
};

/** 勾选状态变化时刷新右侧「已选菜单」 */
const handleMenuCheck = () => {
  refreshSelectedMenus();
};

const refreshSelectedMenus = () => {
  const tree = menuTreeRef.value;
  if (!tree) {
    selectedMenus.value = [];
    return;
  }
  const checked: any[] = tree.getCheckedKeys() || [];
  const half: any[] = tree.getHalfCheckedKeys() || [];
  const ids = Array.from(
    new Set([...checked, ...half].map((id: any) => Number(id)))
  );
  selectedMenus.value = findMenusByIds(menuTreeData.value, ids);
};

const openMenuAssign = async (row: any) => {
  currentRole.value = row;
  selectedMenus.value = [];
  menuDrawerVisible.value = true;
  menuLoading.value = true;
  try {
    const [treeRes, ownRes] = await Promise.all([
      getMenuTree(),
      getRoleMenuIds(row.id),
    ]);
    const data = (treeRes && treeRes.data) || [];
    menuTreeData.value = Array.isArray(data) ? data : [];
    const own = (ownRes && ownRes.data) || [];
    const ids = Array.isArray(own) ? own.map((id: any) => Number(id)) : [];
    await nextTick();
    menuTreeRef.value?.setCheckedKeys(ids);
    refreshSelectedMenus();
  } catch (error) {
    menuTreeData.value = [];
  } finally {
    menuLoading.value = false;
  }
};

const saveMenus = async () => {
  if (!currentRole.value) return;
  const tree = menuTreeRef.value;
  const checked: any[] = (tree && tree.getCheckedKeys()) || [];
  const half: any[] = (tree && tree.getHalfCheckedKeys()) || [];
  // ★ 全量覆盖：勾选的 + 半选的父级目录都要提交
  const menuIds = Array.from(
    new Set([...checked, ...half].map((id: any) => Number(id)))
  );
  menuSubmitting.value = true;
  try {
    await updateRoleMenus(currentRole.value.id, menuIds);
    ElMessage.success("菜单已保存");
    menuDrawerVisible.value = false;
  } catch (error) {
    // 错误提示已由 request 拦截器统一处理
  } finally {
    menuSubmitting.value = false;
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
  /* 窄屏下「权限名 + 权限码」必须能换行，否则长权限码会顶破抽屉 */
  flex-wrap: wrap;
  word-break: break-all;
}

.perm-code {
  margin-left: 6px;
  font-size: 12px;
  color: #909399;
}

.menu-drawer {
  display: flex;
  gap: 16px;
  min-height: 320px;

  &__tree {
    flex: 1;
    min-width: 0;
    max-height: 60vh;
    overflow: auto;
  }

  &__selected {
    flex: 0 0 200px;
    max-height: 60vh;
    overflow: auto;
    padding-left: 16px;
    border-left: 1px solid #ebeef5;
  }

  &__title {
    font-weight: 600;
    margin-bottom: 8px;
    padding-bottom: 6px;
    border-bottom: 1px solid #ebeef5;
  }

  &__empty {
    font-size: 12px;
    color: #909399;
  }

  &__tag {
    margin: 0 6px 6px 0;
  }
}

/* 窄屏「角色」单元格里的名片 */
.role-cell {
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
  }

  &__code {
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

/*
 * ★ 窄屏抽屉内部：树和「已选菜单」改成上下堆叠
 *   原来是左右两栏（树 1fr + 已选 200px），
 *   在 390px 视口下会把树压到只剩几十像素。
 */
@media screen and (max-width: 768px) {
  .menu-drawer {
    flex-direction: column;
    min-height: 0;

    &__tree {
      max-height: 40vh;
    }

    &__selected {
      flex: none;
      width: 100%;
      max-height: 30vh;
      padding-left: 0;
      padding-top: 12px;
      border-left: none;
      border-top: 1px solid #ebeef5;
    }
  }
}
</style>
