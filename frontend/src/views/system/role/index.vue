<template>
  <div
    class="erp-page"
    :class="{
      'erp-page--has-batch': isPhone && selection.length,
      'erp-page--fill': !isPhone,
    }"
  >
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
          <!-- 电脑 / 平板：新增 + 批量删除 + 导出 -->
          <el-space
            v-if="!isPhone"
            wrap
            :size="8"
            class="erp-page__toolbar-left"
          >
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

          <!--
            ★ 手机端（≤767）：
              主按钮「新增」单独一行占满宽；
              其余（导出）收进「···」底部操作面板；
              批量删除挪到选中行之后才出现的底部批量条。
          -->
          <div v-else class="erp-page__phone-bar">
            <el-button
              v-permissions="'system:role:create'"
              type="primary"
              :icon="Plus"
              class="erp-page__phone-primary"
              @click="handleCreate"
            >
              新增
            </el-button>
            <button
              type="button"
              class="erp-page__more-btn"
              aria-label="更多操作"
              @click="overflowOpen = true"
            >
              <MoreFilled class="erp-page__more-icon" />
              <span>···</span>
            </button>
          </div>
        </div>
      </template>

      <!--
        ★ 平板（768~1023）：提示右边还有列
          平板档保留完整字段，列宽合计比容器宽 → 表格要左右滑。
          ★ 只在窄屏出现 —— 电脑版表格不横滑，多这一行会挤走布局。
      -->
      <div class="erp-page__scroll-hint">
        ← 左右滑动查看更多 →
      </div>

      <crud-table
        v-model:page="page"
        v-model:size="size"
        card-title-prop="roleName"
        :columns="columns"
        :data="list"
        :total="total"
        :loading="loading"
        :fill-height="!isPhone"
        selection
        :row-selectable="isRowSelectable"
        @query="handleQuery"
        @refresh="handleRefresh"
        @selection-change="handleSelectionChange"
      >
        <!--
          ★ 角色列：
            电脑 / 平板 —— 纯文本（那一档本来就单独有「编码 / 状态 / 描述」列）；
            手机（卡片模式）—— 角色名 + 状态小标签。
        -->
        <template #col-roleName="{ row }">
          <span v-if="isPhone" class="erp-card__title">
            <span class="erp-card__name">{{ row.roleName || "-" }}</span>
            <el-tag
              :type="statusType(row)"
              size="small"
              effect="light"
              disable-transitions
              class="erp-card__status"
            >
              {{ statusText(row) }}
            </el-tag>
          </span>
          <span v-else>{{ row.roleName || "-" }}</span>
        </template>

        <!--
          ★ 操作列：编辑 / 删除 / 分配权限 / 分配菜单
            PC   —— 4 个文字按钮并排（操作列 290px）；
            平板  —— 收进「更多」下拉；
            手机  —— 卡片底部一个「更多」按钮，点开是底部操作面板
                    （一项一行、≥44px，手指点得准）。
        -->
        <template #col-operation="{ row }">
          <el-button
            v-if="isPhone"
            type="default"
            class="erp-page__more"
            @click="openActionSheet(row)"
          >
            更多
            <el-icon><ArrowDown /></el-icon>
          </el-button>
          <erp-dropdown
            v-else-if="isCompact"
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
                  command="edit"
                  :disabled="isSuperAdmin(row)"
                >
                  编辑
                </el-dropdown-item>
                <el-dropdown-item
                  v-if="canDelete"
                  command="delete"
                  :disabled="isSuperAdmin(row)"
                >
                  删除
                </el-dropdown-item>
                <el-dropdown-item v-if="canAssignPermission" command="permission">
                  分配权限
                </el-dropdown-item>
                <!-- ★ 后端驱动路由：给角色分配「菜单」 -->
                <el-dropdown-item v-if="canAssignMenu" command="menu">
                  分配菜单
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </erp-dropdown>
          <template v-else>
            <el-button
              v-permissions="'system:role:update'"
              type="primary"
              link
              :disabled="isSuperAdmin(row)"
              @click="handleEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-permissions="'system:role:delete'"
              type="danger"
              link
              :disabled="isSuperAdmin(row)"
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
            <!-- ★ 后端驱动路由：给角色分配「菜单」（菜单管理页管的是菜单表） -->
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

    <!-- 手机端：工具栏「···」里的操作（导出） -->
    <mobile-action-sheet
      v-model="overflowOpen"
      title="更多操作"
    >
      <excel-export-button
        :columns="allColumns"
        :data="list"
        filename="角色管理"
        class="erp-page__sheet-export"
      />
    </mobile-action-sheet>

    <!-- 手机端：行内操作面板（从底部弹出） -->
    <mobile-action-sheet
      v-model="actionSheet.open"
      :title="actionSheetTitle"
      :actions="actionSheetActions"
      @select="handleActionSelect"
    />

    <!--
      ★ 手机端：批量操作条
        选中行之后才从屏幕底部浮出来；没选中时不占位置。
    -->
    <div v-if="isPhone && selection.length" class="erp-batch">
      <span class="erp-batch__count">已选 {{ selection.length }} 项</span>
      <div class="erp-batch__actions">
        <el-button
          v-permissions="'system:role:delete'"
          type="danger"
          @click="handleBatchDelete"
        >
          批量删除
        </el-button>
      </div>
    </div>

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
      :size="isPhone ? '100%' : 'min(480px, 92vw)'"
      destroy-on-close
    >
      <div v-loading="permLoading" class="perm-drawer">
        <!--
          ★ 超级管理员：后端鉴权直接放行全部权限（角色本身不可改）
            —— 抽屉只做「展示」，不能改。
        -->
        <el-alert
          v-if="permIsSuperAdmin"
          title="超级管理员默认拥有全部权限，不可修改"
          type="warning"
          :closable="false"
          show-icon
          class="perm-alert"
        />

        <!-- ★ 工具行：搜索 + 批量勾选（权限多的时候不用一个个点） -->
        <div class="perm-toolbar">
          <el-input
            v-model="permKeyword"
            class="perm-toolbar__search"
            placeholder="搜索权限名称或编码"
            clearable
            :prefix-icon="Search"
          />
          <div class="perm-toolbar__actions">
            <el-button
              size="small"
              :disabled="permIsSuperAdmin || !filteredPermissions.length"
              @click="selectFilteredPermissions"
            >
              全选
            </el-button>
            <el-button
              size="small"
              :disabled="permIsSuperAdmin || !checkedPermissions.length"
              @click="clearPermissions"
            >
              清空
            </el-button>
          </div>
        </div>
        <div class="perm-toolbar__summary">{{ permSummaryText }}</div>

        <el-alert
          v-if="!permGroups.length"
          title="暂无可分配的权限"
          type="info"
          :closable="false"
          show-icon
        />
        <div v-for="group in permGroups" :key="group.groupCode" class="perm-group">
          <!--
            ★ 组复选框：整组全选 / 取消全选，部分选中时半选。
              用 :model-value（单向）+ @change，**不**用 v-model ——
              组头不在 el-checkbox-group 里，永远不会混进 checkedPermissions。
          -->
          <!--
            ★ 整行可点：点标题行折叠 / 展开本组
              组复选框上 @click.stop，点它只做整组勾选、不触发折叠。
          -->
          <div
            class="perm-group__title"
            role="button"
            tabindex="0"
            :aria-expanded="!isGroupCollapsed(group.groupCode)"
            :aria-label="`${isGroupCollapsed(group.groupCode) ? '展开' : '折叠'}${group.name}`"
            @click="toggleGroupCollapse(group.groupCode)"
            @keydown.enter.prevent="toggleGroupCollapse(group.groupCode)"
            @keydown.space.prevent="toggleGroupCollapse(group.groupCode)"
          >
            <el-checkbox
              class="perm-group__check"
              :model-value="isGroupChecked(group)"
              :indeterminate="isGroupIndeterminate(group)"
              :disabled="permIsSuperAdmin"
              @click.stop
              @change="toggleGroup(group, $event)"
            >
              {{ group.name }}
            </el-checkbox>
            <div class="perm-group__meta">
              <span class="perm-group__count">
                {{ groupCheckedCount(group) }}/{{ group.items.length }}
              </span>
              <span
                class="perm-group__toggle"
                :class="{ 'is-collapsed': isGroupCollapsed(group.groupCode) }"
              >
                <el-icon><ArrowDown /></el-icon>
              </span>
            </div>
          </div>
          <!-- ★ 用 grid 0fr↔1fr 做高度过渡，展开/收起有动画 -->
          <div
            class="perm-group__items"
            :class="{ 'is-collapsed': isGroupCollapsed(group.groupCode) }"
          >
            <div class="perm-group__items-inner">
              <!--
                ★ 不用 el-checkbox-group 的 v-model 自动同步：
                  搜索过滤会让分组反复挂载 / 卸载，多组共享同一个数组时
                  复选框内部缓存的旧数组可能把别的搜索结果里勾的项冲掉。
                  这里每个复选框只按当前 checkedPermissions 计算勾选态，
                  @change 时由 togglePermission 显式增删自己的 code，绝不会丢。
              -->
              <el-checkbox
                v-for="perm in group.items"
                :key="perm.code"
                :model-value="checkedPermissions.includes(perm.code)"
                :disabled="permIsSuperAdmin"
                class="perm-item"
                @change="togglePermission(perm.code, $event)"
              >
                {{ perm.name }}
                <span class="perm-code">{{ perm.code }}</span>
              </el-checkbox>
            </div>
          </div>
        </div>
      </div>
      <template #footer>
        <el-button @click="permDrawerVisible = false">
          {{ permIsSuperAdmin ? "关 闭" : "取 消" }}
        </el-button>
        <el-button
          v-if="!permIsSuperAdmin"
          type="primary"
          :loading="permSubmitting"
          @click="savePermissions"
        >
          保 存
        </el-button>
      </template>
    </el-drawer>

    <!-- ★ 分配菜单（后端驱动路由：角色 → 菜单） -->
    <el-drawer
      v-model="menuDrawerVisible"
      :title="`分配菜单 · ${currentRole?.roleName || ''}`"
      :size="isPhone ? '100%' : 'min(640px, 92vw)'"
      destroy-on-close
    >
      <!--
        ★ 超级管理员：后端鉴权直接放行全部菜单（角色本身不可改）
          —— 抽屉只做「展示」，不能改。
      -->
      <el-alert
        v-if="menuIsSuperAdmin"
        title="超级管理员默认拥有全部菜单，不可修改"
        type="warning"
        :closable="false"
        show-icon
        class="perm-alert"
      />
      <div v-loading="menuLoading" class="menu-drawer">
        <div class="menu-drawer__tree">
          <div class="menu-drawer__title">菜单树</div>
          <el-tree
            ref="menuTreeRef"
            :data="menuTreeData"
            :props="menuTreeProps"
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
          <!-- ★ 物理掉落：已选菜单标签从上方掉下来，互相碰撞堆在底部，可拖拽 -->
          <physics-drop :tags="selectedMenuTags" class="menu-drawer__drop">
            <template #empty>暂未选择</template>
          </physics-drop>
        </div>
      </div>
      <template #footer>
        <el-button @click="menuDrawerVisible = false">
          {{ menuIsSuperAdmin ? "关 闭" : "取 消" }}
        </el-button>
        <el-button
          v-if="!menuIsSuperAdmin"
          type="primary"
          :loading="menuSubmitting"
          @click="saveMenus"
        >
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
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { ArrowDown, Delete, MoreFilled, Plus, Search } from "@element-plus/icons-vue";
import CrudTable from "@/components/erp/CrudTable.vue";
import PhysicsDrop from "@/components/erp/PhysicsDrop.vue";
import SearchForm from "@/components/erp/SearchForm.vue";
import ExcelExportButton from "@/components/erp/ExcelExportButton.vue";
import ErpDropdown from "@/components/erp/ErpDropdown.vue";
import MobileActionSheet from "../MobileActionSheet.vue";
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
import type { PermissionItem, RoleItem } from "@/api/role";
import type { PhysicsTag } from "@/components/erp/PhysicsDrop.vue";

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
 *   PC    —— 完整列（编码 / 名称 / 用户数 / 状态 / 描述 / 操作 290px）；
 *   平板  —— 列宽压缩，操作列收窄成「更多」下拉；
 *   手机  —— CrudTable 渲染成卡片：列**一个都不裁**，
 *            卡片标题是「角色名称」（旁边带状态小标签），
 *            下面逐条列出编码 / 用户数 / 描述。
 *
 *   ★ 操作列的 prop 必须是 "operation"：
 *     CrudTable 靠 prop === "operation" 认出「哪一列是操作列」，
 *     手机卡片模式会把这一列挪到卡片底部（占满一行、≥44px）。
 *     写成 "actions" 的话，操作会掉进字段区，变成一行「操作: 按钮」。
 */
const { isCompact, isPhone } = useViewport();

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
  {
    prop: "operation",
    label: "操作",
    width: 290,
    align: "center",
    // ★ 固定在右侧：窗口变窄、表格出现横向滚动时，操作按钮也要一直看得见
    fixed: "right",
  },
];

const columns = computed<CrudColumn[]>(() => {
  if (isPhone.value) {
    // ★ 卡片模式：列一个都不裁，CrudTable 把每行排成一张卡。
    //   「状态」不在这里单独成行 —— 它显示在卡片标题的角色名旁边（小标签）。
    return [
      { prop: "roleName", label: "角色名称", minWidth: 130 },
      { prop: "roleCode", label: "角色编码", minWidth: 120 },
      { prop: "userCount", label: "用户数", width: 80, align: "center" },
      {
        prop: "description",
        label: "描述",
        minWidth: 140,
      },
      { prop: "operation", label: "操作", width: 90, align: "center" },
    ];
  }

  if (isCompact.value) {
    // ★ 平板档保留完整字段（含「描述」），放不下就横向滚动
    return [
      { prop: "index", label: "序号", render: "index", width: 50, align: "center" },
      {
        prop: "roleCode",
        label: "角色编码",
        // ★ 130px："SUPER_ADMIN" 约 92px + 单元格内边距 24px = 116px，
        //   110px 会把它折成 "SUPER_ADM / IN"（编码被从中间断开）。
        minWidth: 130,
      },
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
        // ★ 240px：实测「准入审批、封禁/解封、角色分配」文字宽 205px，
        //   加单元格左右内边距（12+12）要 229px —— 120px 会把它截成
        //   「准入审批、封禁/解...」，还会跟右边的字叠在一起。
        //   ★ 宁可横滚也不截字段（用户要的是「看得到」）。
        minWidth: 240,
        showOverflowTooltip: true,
      },
      {
        prop: "operation",
        label: "操作",
        width: 100,
        align: "center",
        // ★ 固定在右侧：操作按钮必须一直看得见、点得到
        //   （docs/responsive.md：横滚 500+px 才够得着操作按钮 = 不可用）。
        fixed: "right",
      },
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

/** 状态文案 / 颜色（手机端显示在卡片标题旁） */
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

/**
 * ★ 超级管理员（角色编码 SUPER_ADMIN）
 *   后端鉴权时对这个角色直接放行全部权限（见后端 RbacService），
 *   所以它不能被改名 / 禁用 / 删掉，也不能改它的权限绑定。
 *   前端先把入口禁用，后端也会拒 —— 两边都拦才不会出现「前端能点、后端报错」。
 */
const SUPER_ADMIN_CODE = "SUPER_ADMIN";

const isSuperAdmin = (row: { roleCode?: unknown } | null | undefined): boolean =>
  String(row?.roleCode ?? "").toUpperCase() === SUPER_ADMIN_CODE;

/** 超级管理员行不可勾选（不能被批量删除选中） */
const isRowSelectable = (row: { roleCode?: unknown } | null | undefined): boolean =>
  !isSuperAdmin(row);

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

/* ------------------------------------------------------------ 手机端操作面板 */
const overflowOpen = ref<boolean>(false);

const actionSheet = reactive<{ open: boolean; row: any }>({
  open: false,
  row: null,
});

/** 面板标题：带上角色名，弹出来就知道是在操作谁 */
const actionSheetTitle = computed(() => {
  const row = actionSheet.row;
  if (!row) return "操作";
  return row.roleName || "操作";
});

/** 面板里的操作项 */
const actionSheetActions = computed(() => {
  const row = actionSheet.row;
  if (!row) return [];
  const actions = [
    { key: "edit", label: "编辑", icon: "Edit" },
    { key: "delete", label: "删除", danger: true, icon: "Delete" },
    { key: "permission", label: "分配权限", icon: "Key" },
    { key: "menu", label: "分配菜单", icon: "Document" },
  ];
  // ★ 超级管理员：编辑 / 删除不提供；保留「分配权限」（只读查看全部已勾选）和「分配菜单」
  return isSuperAdmin(row)
    ? actions.filter((action) => action.key === "permission" || action.key === "menu")
    : actions;
});

const openActionSheet = (row: any) => {
  actionSheet.row = row;
  actionSheet.open = true;
};

const handleActionSelect = (key: string) => {
  const row = actionSheet.row;
  actionSheet.open = false;
  if (!row) return;
  handleRowCommand(key, row);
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
  lastKeyword.value = query.value?.search || "";
  fetchList();
};

const handleReset = () => {
  page.value = 1;
  lastKeyword.value = "";
  fetchList();
};

const handleQuery = () => fetchList();

const handleRefresh = () => fetchList();

const handleSelectionChange = (rows: any) => {
  selection.value = rows;
};

/**
 * ★ 手机端：关键词输入即搜（手机端的搜索区没有「查询」按钮）
 */
const lastKeyword = ref<string>("");
let keywordTimer: any = null;

watch(
  () => query.value?.search,
  (value) => {
    if (!isPhone.value) return;
    const keyword = value || "";
    if (keyword === lastKeyword.value) return;
    if (keywordTimer) clearTimeout(keywordTimer);
    keywordTimer = setTimeout(() => {
      page.value = 1;
      lastKeyword.value = keyword;
      fetchList();
    }, 450);
  }
);

onBeforeUnmount(() => {
  if (keywordTimer) clearTimeout(keywordTimer);
});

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
  // ★ 超级管理员不可改（后端同样拒绝）
  if (isSuperAdmin(row)) {
    ElMessage.warning("超级管理员角色不可修改");
    return;
  }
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
  // ★ 超级管理员不可删（后端同样拒绝）
  if (isSuperAdmin(row)) {
    ElMessage.warning("超级管理员角色不可删除");
    return;
  }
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
  // ★ 超级管理员不能删 —— 批量删除时直接跳过它（后端同样拒绝）
  const targets = selection.value.filter((row: any) => !isSuperAdmin(row));
  if (!targets.length) {
    ElMessage.warning("选中的角色不可删除");
    return;
  }
  try {
    await ElMessageBox.confirm(
      `确定要删除选中的 ${targets.length} 个角色吗？`,
      "提示",
      { type: "warning" }
    );
    for (const row of targets) {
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
const allPermissions = ref<PermissionItem[]>([]);
/** 权限搜索词（按名称 / 编码过滤，不区分大小写） */
const permKeyword = ref<string>("");

/** 按 group 分组展示；后端没给 group 时统一归到「未分组」 */
/** 权限分组的中文名（后端存的是 group_code，直接展示会是 system / user 这种生硬的词） */
const GROUP_LABELS: Record<string, string> = {
  system: "系统管理",
  user: "用户与账号",
  audit: "审计",
};

/** 抽屉里的一个权限分组 */
interface PermGroup {
  /** 分组编码（后端的 group_code） */
  groupCode: string;
  /** 分组显示名 */
  name: string;
  /** 该组下的权限 */
  items: PermissionItem[];
}

/** 搜索过滤后的权限（没搜索词 = 全部） */
const filteredPermissions = computed<PermissionItem[]>(() => {
  const keyword = permKeyword.value.trim().toLowerCase();
  const all = allPermissions.value || [];
  if (!keyword) return all;
  return all.filter(
    (perm) =>
      String(perm?.name ?? "").toLowerCase().includes(keyword) ||
      String(perm?.code ?? "").toLowerCase().includes(keyword)
  );
});

const permGroups = computed<PermGroup[]>(() => {
  const map = new Map<string, PermissionItem[]>();
  filteredPermissions.value.forEach((perm) => {
    const groupCode = perm.group || "other";
    if (!map.has(groupCode)) map.set(groupCode, []);
    map.get(groupCode)!.push(perm);
  });
  return Array.from(map.entries()).map(([groupCode, items]) => ({
    groupCode,
    name: GROUP_LABELS[groupCode] || groupCode,
    items,
  }));
});

/** 当前角色是超级管理员 → 抽屉只读 */
const permIsSuperAdmin = computed(() => isSuperAdmin(currentRole.value));

/** 权限统计文案：有搜索词时报「匹配数 / 总数」，没搜索时报「总数」 */
const permSummaryText = computed(() => {
  const total = allPermissions.value.length;
  const selected = checkedPermissions.value.length;
  if (permKeyword.value.trim()) {
    return `匹配 ${filteredPermissions.value.length} 项（共 ${total} 项），已选 ${selected} 项`;
  }
  return `共 ${total} 项权限，已选 ${selected} 项`;
});

/** 折叠起来的分组（存 groupCode；默认全部折叠） */
const collapsedGroups = ref<Set<string>>(new Set());

const isGroupCollapsed = (groupCode: string): boolean =>
  collapsedGroups.value.has(groupCode);

const toggleGroupCollapse = (groupCode: string) => {
  const next = new Set(collapsedGroups.value);
  if (next.has(groupCode)) next.delete(groupCode);
  else next.add(groupCode);
  collapsedGroups.value = next;
};

/** 全部权限的分组编码（用于「默认全部折叠」） */
const allGroupCodes = (): string[] =>
  Array.from(
    new Set((allPermissions.value || []).map((perm) => perm.group || "other"))
  );

/** 把当前所有分组都折叠起来 */
const collapseAllGroups = () => {
  collapsedGroups.value = new Set(allGroupCodes());
};

/** 组内已勾选数量（折叠后也能看出这组选了多少） */
const groupCheckedCount = (group: PermGroup): number =>
  group.items.filter((perm) => checkedPermissions.value.includes(perm.code)).length;

/**
 * ★ 单个权限勾选切换：显式增删当前 code。
 *   不依赖 el-checkbox-group 的内部缓存数组 —— 搜索切换分组时，
 *   之前搜索结果里勾选的项不会被下一次勾选覆盖掉。
 */
const togglePermission = (code: string, checked: boolean | string | number) => {
  const next = new Set(checkedPermissions.value);
  if (checked === true) next.add(code);
  else next.delete(code);
  checkedPermissions.value = Array.from(next);
};

/** 有搜索词时自动展开全部分组，避免命中项被折叠藏住；清空搜索回到默认全折叠 */
watch(permKeyword, (keyword) => {
  if (String(keyword || "").trim()) collapsedGroups.value = new Set();
  else collapseAllGroups();
});

/** 组内是不是全选了 */
const isGroupChecked = (group: PermGroup): boolean =>
  group.items.length > 0 &&
  group.items.every((perm) => checkedPermissions.value.includes(perm.code));

/** 组内是不是半选（一部分勾了、一部分没勾） */
const isGroupIndeterminate = (group: PermGroup): boolean => {
  const selected = group.items.filter((perm) =>
    checkedPermissions.value.includes(perm.code)
  ).length;
  return selected > 0 && selected < group.items.length;
};

/**
 * ★ 点组复选框：整组勾上 / 取消。
 *   只动「当前看得见的」那几项 —— 有搜索词时不该把被过滤掉的权限顺手改掉。
 *   ★ 组复选框不在 el-checkbox-group 里（用 :model-value 单向绑定），
 *     所以它永远不会混进 checkedPermissions，保存的仍然只有权限码。
 *
 * @param checked el-checkbox 的 change 载荷（string | number | boolean）
 */
const toggleGroup = (group: PermGroup, checked: boolean | string | number) => {
  const on = checked === true;
  const next = new Set(checkedPermissions.value);
  group.items.forEach((perm) => {
    if (on) next.add(perm.code);
    else next.delete(perm.code);
  });
  checkedPermissions.value = Array.from(next);
};

/** 全选：把当前搜索结果全部勾上 */
const selectFilteredPermissions = () => {
  const next = new Set(checkedPermissions.value);
  filteredPermissions.value.forEach((perm) => next.add(perm.code));
  checkedPermissions.value = Array.from(next);
};

/** 清空：全部取消 */
const clearPermissions = () => {
  checkedPermissions.value = [];
};

const openPermission = async (row: any) => {
  currentRole.value = row;
  checkedPermissions.value = [];
  permKeyword.value = "";
  collapsedGroups.value = new Set();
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
    // ★ 打开抽屉时默认全部折叠（点分组行再展开）
    collapseAllGroups();
  } catch (error) {
    allPermissions.value = [];
  } finally {
    permLoading.value = false;
  }
};

const savePermissions = async () => {
  if (!currentRole.value) return;
  // ★ 超级管理员的权限不可改（后端同样拒绝）
  if (permIsSuperAdmin.value) {
    ElMessage.warning("超级管理员默认拥有全部权限，不可修改");
    return;
  }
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

/** 当前角色是超级管理员 → 菜单抽屉只读 */
const menuIsSuperAdmin = computed(() => isSuperAdmin(currentRole.value));

/**
 * ★ 已选菜单 → 物理掉落标签
 *   颜色全部走主题 CSS 变量（--el-color-*），切换主题自动跟着变。
 */
const MENU_DROP_COLORS = [
  "var(--el-color-primary)",
  "var(--el-color-warning)",
  "var(--el-color-danger)",
  "var(--el-color-success)",
  "var(--el-color-info)",
  "var(--el-color-primary-dark-2)",
];

/**
 * ★ 物理舞台只放得下约 18 个标签（右栏 220×400px）：
 *   生产环境菜单可能几百个，全部生成 DOM + Matter 刚体会卡顿且堆不下，
 *   所以超过上限时只展示前 17 个 + 一个「+N」提示标签；
 *   完整数量看标题「已选菜单（N）」，具体勾选状态看左侧菜单树。
 */
const MAX_DROP_TAGS = 18;

const selectedMenuTags = computed<PhysicsTag[]>(() => {
  const menus = selectedMenus.value;
  const truncated = menus.length > MAX_DROP_TAGS;
  const visible = truncated ? menus.slice(0, MAX_DROP_TAGS - 1) : menus;
  const tags: PhysicsTag[] = visible.map((menu, index) => ({
    key: menu.id,
    label: String(menu.menuName ?? ""),
    bg: MENU_DROP_COLORS[index % MENU_DROP_COLORS.length],
    fg: "#ffffff",
    round: String(menu.menuName ?? "").length <= 2,
  }));
  if (truncated) {
    tags.push({
      key: "__more__",
      label: `+${menus.length - visible.length}`,
      bg: "var(--el-color-info)",
      fg: "#ffffff",
      round: false,
    });
  }
  return tags;
});

/** el-tree 配置：超级管理员时禁用所有复选框（只读展示） */
const menuTreeProps = computed(() => ({
  label: "menuName",
  children: "children",
  disabled: () => menuIsSuperAdmin.value,
}));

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
  // ★ 超级管理员的菜单不可改（后端同样拒绝）
  if (menuIsSuperAdmin.value) {
    ElMessage.warning("超级管理员默认拥有全部菜单，不可修改");
    return;
  }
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
  padding: $base-page-padding;

  &__card {
    margin-bottom: $base-page-padding;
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

/*
 * ★ 平板（768~1023）：表格右边还有列，提醒用户左右滑动
 *   ★ 只在**平板**这一档显示：
 *     手机（≤767）表格走卡片模式，根本不用横滑 —— 提示是假的；
 *     电脑（≥1024）表格也不横滑。
 */
.erp-page__scroll-hint {
  display: none;
  margin-bottom: 8px;
  font-size: 12px;
  line-height: 1.4;
  color: var(--erp-side-ink-soft);
  text-align: right;
}

@media screen and (min-width: 768px) and (max-width: 1023px) {
  .erp-page__scroll-hint {
    display: block;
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

.perm-alert {
  margin-bottom: 12px;
}

/*
 * ★ 权限抽屉顶部工具行：搜索 + 全选 / 清空
 *   窄屏时按钮换行（flex-wrap），搜索框自己占满一行。
 */
.perm-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 8px;

  &__search {
    flex: 1 1 160px;
    min-width: 0;
  }

  &__actions {
    display: flex;
    flex: 0 0 auto;
    gap: 8px;

    /* el-button 自带 margin-left，这里归零，免得两个按钮隔太开 */
    :deep(.el-button + .el-button) {
      margin-left: 0;
    }
  }
}

.perm-toolbar__summary {
  margin-bottom: 12px;
  font-size: 12px;
  color: var(--erp-aurora-ink-soft);
}

.perm-group {
  margin-bottom: 18px;

  &__title {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-weight: 600;
    margin: 0 -6px 8px;
    padding: 4px 6px 6px;
    border-radius: 10px;
    border-bottom: 1px solid rgba(38, 51, 84, 0.1);
    /* ★ 整行可点击折叠：手型光标 + 悬停淡染 */
    cursor: pointer;
    transition: background-color 0.2s ease;

    &:hover,
    &:focus-visible {
      background-color: var(--erp-popover-item-hover, rgba(var(--el-color-primary-rgb), 0.12));
      outline: none;
    }

    /* 组内复选框保持自己的手型，点击它只勾选不折叠（@click.stop） */
    :deep(.el-checkbox) {
      cursor: pointer;
    }
  }

  /* 组复选框：标题行里的「整组全选 / 半选」 */
  &__check {
    min-width: 0;

    :deep(.el-checkbox__label) {
      font-weight: 600;
    }
  }

  &__meta {
    display: flex;
    align-items: center;
    gap: 4px;
    flex: 0 0 auto;
  }

  &__count {
    font-size: 12px;
    font-weight: 400;
    color: var(--erp-aurora-ink-soft);
  }

  /* 折叠 / 展开箭头：旋转动画，折叠时朝右 */
  &__toggle {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    color: var(--erp-aurora-ink-soft);
    font-size: 14px;
    transform: rotate(0deg);
    transition: transform 0.25s ease, color 0.2s ease;

    &.is-collapsed {
      transform: rotate(-90deg);
    }
  }

  &__title:hover &__toggle {
    color: var(--el-color-primary);
  }

  /*
   * ★ 展开 / 收起动画：grid-template-rows 0fr ↔ 1fr
   *   不写死高度，内容多少都能平滑过渡。
   */
  &__items {
    display: grid;
    grid-template-rows: 1fr;
    opacity: 1;
    transition: grid-template-rows 0.25s ease, opacity 0.2s ease,
      visibility 0s linear 0s;

    &.is-collapsed {
      grid-template-rows: 0fr;
      opacity: 0;
      visibility: hidden;
      /* 等高度动画播完再隐藏，避免收起瞬间闪一下 */
      transition: grid-template-rows 0.25s ease, opacity 0.2s ease,
        visibility 0s linear 0.25s;
    }
  }

  &__items-inner {
    min-height: 0;
    overflow: hidden;
    padding-top: 2px;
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
  color: var(--erp-aurora-ink-soft);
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
    /* ★ 跟抽屉同一套主题玻璃材质，不再是一块白底 */
    padding: 8px 6px;
    border: 1px solid var(--erp-popover-border);
    border-radius: 14px;
    background-color: var(--erp-glass-card-bg);
    background-image: radial-gradient(
      120% 160% at 0% 0%,
      var(--erp-card-glow),
      transparent 60%
    );
    box-shadow: inset 0 1px 0 var(--erp-glass-card-edge);
    /* Element 树节点默认的悬停底色是 #f5f7fa，改成主题变量 */
    --el-tree-node-hover-bg-color: var(--erp-popover-item-hover, rgba(var(--el-color-primary-rgb), 0.16));

    :deep(.el-tree) {
      background-color: transparent;
      color: var(--erp-popover-ink-strong, var(--el-text-color-primary));
    }

    :deep(.el-tree-node__content) {
      height: 34px;
      margin: 1px 0;
      border-radius: var(--erp-popover-item-radius, 10px);
      color: var(--erp-popover-ink-strong, var(--el-text-color-primary));
      transition: background-color 0.2s ease;

      &:hover {
        background-color: var(--erp-popover-item-hover, rgba(var(--el-color-primary-rgb), 0.16));
      }
    }

    :deep(.el-tree-node:focus > .el-tree-node__content) {
      background-color: var(--erp-popover-item-hover, rgba(var(--el-color-primary-rgb), 0.16));
    }

    :deep(.el-tree-node.is-current > .el-tree-node__content) {
      background-color: var(--erp-popover-item-selected, rgba(var(--el-color-primary-rgb), 0.24));
    }
  }

  &__selected {
    flex: 0 0 220px;
    max-height: 60vh;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    padding-left: 16px;
    border-left: 1px solid rgba(38, 51, 84, 0.1);
  }

  /* ★ Physics Drop 舞台：占满右栏剩余高度，标签在里面碰撞堆叠 */
  &__drop {
    flex: 1 1 auto;
    height: 400px;
    min-height: 240px;
    border: 1px solid var(--erp-popover-border);
    border-radius: 14px;
    background-color: var(--erp-glass-card-bg);
    box-shadow: inset 0 1px 0 var(--erp-glass-card-edge);
    /* 右栏只有 220px 宽，标签按容器收紧（默认 56/20/92），后续菜单多也堆得下 */
    --pd-pill-h: 36px;
    --pd-pill-px: 14px;
    --pd-pill-font: 13px;
    --pd-round-size: 52px;
    --pd-round-font: 12px;
  }

  &__title {
    font-weight: 600;
    margin-bottom: 8px;
    padding-bottom: 6px;
    border-bottom: 1px solid rgba(38, 51, 84, 0.1);
  }

  &__empty {
    font-size: 12px;
    color: var(--erp-aurora-ink-soft);
  }

  &__tag {
    margin: 0 6px 6px 0;
  }
}

/* 窄屏「更多」按钮（手机端卡片底部用） */
.erp-page__more {
  width: 100%;
  margin-left: 0 !important;
}

/* 手机端卡片标题：角色名 + 状态小标签 */
.erp-card__title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  /* ★ 长名字要能换行，不能被裁掉 */
  flex-wrap: wrap;
}

.erp-card__name {
  min-width: 0;
  word-break: break-word;
}

.erp-card__status {
  flex: 0 0 auto;
}

/*
 * ★ 手机端底部批量操作条
 *   选中行之后才出现；页面底部留同样高的空白，最后一条内容不会被盖住。
 */
.erp-batch {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 1500;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 16px;
  /* iPhone 底部横条 */
  padding-bottom: calc(10px + env(safe-area-inset-bottom));
  border-top: 1px solid rgba(38, 51, 84, 0.1);
  background: #ffffff;
  box-shadow: 0 -6px 18px rgba(24, 34, 58, 0.08);

  &__count {
    flex: 0 0 auto;
    font-size: 14px;
    color: var(--el-text-color-regular);
  }

  &__actions {
    flex: 1;
    display: flex;
    gap: 8px;

    :deep(.el-button) {
      flex: 1;
      margin-left: 0;
    }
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
 *   左右两栏（树 1fr + 已选 200px）在 390px 视口下
 *   会把树压到只剩几十像素。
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
      max-height: none;
      overflow: visible;
      padding-left: 0;
      padding-top: 12px;
      border-left: none;
      border-top: 1px solid rgba(38, 51, 84, 0.1);
    }

    &__drop {
      height: 280px;
      min-height: 220px;
    }
  }
}

/* ============================================================
 * ★ 手机端（≤767）
 * ============================================================ */
@media screen and (max-width: 767px) {
  /* 左右留白统一成 16px */
  .erp-page {
    padding: 12px 16px;

    :deep(.el-card__body) {
      padding: 12px;
    }
  }

  /* 底部批量条出现时，页面底部留出同样高的空白 */
  .erp-page--has-batch {
    padding-bottom: calc(84px + env(safe-area-inset-bottom));
  }

  /*
   * 工具栏（手机端）：「···」在左，「新增」占满右边。
   *
   * ★ 为什么「···」必须放左边：
   *   标签栏右上角的「更多操作」下拉面板实测占 x 266..374 / y 110..336，
   *   「···」在右下角（x 280..343 / y 288..332）——正好被下拉的最后一项
   *   「关闭全部」整个盖住，两个字还叠在一起（检查脚本判为文字重叠）。
   *   挪到左边就彻底让开了。
   */
  .erp-page__phone-bar {
    display: flex;
    flex-direction: row;
    align-items: center;
    gap: 8px;
    width: 100%;
  }

  .erp-page__phone-primary {
    flex: 1 1 auto;
    width: auto;
    margin-left: 0 !important;
  }

  /* 「···」按钮：可点范围 ≥44×44 */
  .erp-page__more-btn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-height: 44px;
    padding: 0 14px;
    order: -1;
    border: 1px solid rgba(38, 51, 84, 0.14);
    border-radius: 12px;
    background: rgba(255, 255, 255, 0.82);
    color: var(--el-text-color-primary);
    font-size: 15px;
    cursor: pointer;
  }

  .erp-page__more-icon {
    width: 16px;
    height: 16px;
  }

  /* 操作面板里的导出按钮占满一行 */
  .erp-page__sheet-export {
    width: 100%;
    margin-left: 0 !important;
  }

  /* 弹窗里的表单：单列、标签在上 */
  :deep(.el-form-item__label) {
    display: block;
    width: auto !important;
    height: auto;
    text-align: left;
    margin-bottom: 6px;
  }

  :deep(.el-form-item__content) {
    margin-left: 0 !important;
  }
}
</style>
