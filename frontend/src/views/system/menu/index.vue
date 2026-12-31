<template>
  <div class="erp-page">
    <el-card shadow="never" class="erp-page__card">
      <template #header>
        <div class="erp-page__toolbar">
          <el-space wrap :size="8" class="erp-page__toolbar-left">
            <el-button
              v-permissions="'system:menu:create'"
              type="primary"
              :icon="Plus"
              @click="handleCreate()"
            >
              新增
            </el-button>
          </el-space>
          <div class="erp-page__toolbar-right">
            <!--
              ★ 电脑 / 平板：菜单类型直接行内下拉筛选；
                手机端放不下，收进「筛选」按钮的底部面板。
            -->
            <ErpSelect
              v-if="!isPhone"
              v-model="typeFilter"
              :options="MENU_TYPE_FILTER_OPTIONS"
              placeholder="全部类型"
              clearable
              class="erp-page__type-filter"
            />
            <el-input
              v-model="keyword"
              :prefix-icon="Search"
              placeholder="搜索菜单名称"
              clearable
              class="erp-page__search"
            />
            <button
              v-if="isPhone"
              type="button"
              class="erp-filter-toggle erp-page__filter"
              @click="filterOpen = true"
            >
              <Filter class="erp-page__filter-icon" />
              <span>筛选</span>
              <span v-if="typeFilter" class="erp-page__filter-count">1</span>
            </button>
          </div>
        </div>
      </template>

      <!--
        ★ 树形表格：目录 / 菜单 / 按钮 三级
           列随视口裁剪（isMobile / isCompact）：
           - 平板：去掉「组件路径 / 排序」，操作列不 fixed（fixed 会压住路由路径列）；
           - PC  ：完整列 + 操作列 fixed="right"。
           - 手机：树形表格排成卡片列表（下面的 menu-cards），
                   子节点用缩进表示层级，父子关系不丢。
      -->
      <el-table
        v-if="!isPhone"
        v-loading="loading"
        :data="filteredTree"
        row-key="id"
        :tree-props="{ children: 'children' }"
        default-expand-all
        border
        stripe
        style="width: 100%"
      >
        <el-table-column prop="menuName" label="菜单名称" min-width="140">
          <template #default="{ row }">
            <div class="menu-cell">
              <span class="menu-cell__name">{{ row.menuName || "-" }}</span>
              <el-tag
                v-if="isMobile"
                :type="menuTypeTag(row.menuType)"
                size="small"
                effect="light"
                disable-transitions
              >
                {{ menuTypeText(row.menuType) }}
              </el-tag>
            </div>
          </template>
        </el-table-column>
        <el-table-column
          v-if="!isMobile"
          label="类型"
          width="84"
          align="center"
        >
          <template #default="{ row }">
            <el-tag :type="menuTypeTag(row.menuType)" effect="light">
              {{ menuTypeText(row.menuType) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column
          v-if="!isMobile"
          prop="path"
          label="路由路径"
          min-width="100"
          show-overflow-tooltip
        >
          <template #default="{ row }">{{ row.path || "-" }}</template>
        </el-table-column>
        <el-table-column
          v-if="!isMobile"
          prop="component"
          label="组件路径"
          min-width="100"
          show-overflow-tooltip
        >
          <template #default="{ row }">{{ row.component || "-" }}</template>
        </el-table-column>
        <el-table-column
          v-if="!isMobile"
          prop="permissionCode"
          label="权限标识"
          min-width="100"
          show-overflow-tooltip
        >
          <template #default="{ row }">{{ row.permissionCode || "-" }}</template>
        </el-table-column>
        <el-table-column
          v-if="!isMobile"
          label="排序"
          width="64"
          align="center"
        >
          <template #default="{ row }">{{ row.orderNum ?? 0 }}</template>
        </el-table-column>
        <el-table-column
          v-if="!isMobile"
          label="状态"
          width="84"
          align="center"
        >
          <template #default="{ row }">
            <el-tag :type="isDisabled(row) ? 'info' : 'success'">
              {{ isDisabled(row) ? "停用" : "启用" }}
            </el-tag>
          </template>
        </el-table-column>
        <!--
          ★ 操作列：
            PC   —— 3 个文字按钮 + fixed="right"；
            窄屏 —— 收进「更多」下拉，且**取消 fixed**
                    （fixed 列会浮在表格上层，820px 视口下会盖住右侧的列）。
        -->
        <el-table-column
          label="操作"
          :width="isCompact ? 90 : 200"
          align="center"
          :fixed="isCompact ? false : 'right'"
        >
          <template #default="{ row }">
            <erp-dropdown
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
                  <el-dropdown-item v-if="canCreate" command="child">
                    新增下级
                  </el-dropdown-item>
                  <el-dropdown-item v-if="canUpdate" command="edit">
                    编辑
                  </el-dropdown-item>
                  <el-dropdown-item v-if="canDelete" command="delete">
                    删除
                  </el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </erp-dropdown>
            <template v-else>
              <el-button
                v-permissions="'system:menu:create'"
                type="primary"
                link
                @click="handleCreate(row)"
              >
                新增下级
              </el-button>
              <el-button
                v-permissions="'system:menu:update'"
                type="primary"
                link
                @click="handleEdit(row)"
              >
                编辑
              </el-button>
              <el-button
                v-permissions="'system:menu:delete'"
                type="danger"
                link
                @click="handleDelete(row)"
              >
                删除
              </el-button>
            </template>
          </template>
        </el-table-column>

        <template #empty>
          <el-empty description="暂无菜单数据" :image-size="90" />
        </template>
      </el-table>

      <!--
        ★ 手机端（≤767）：树形表格 → 卡片列表
          一行表格 = 一张卡；子节点按层级缩进，父子关系不会丢。
          字段一个都不少：路由路径 / 组件路径 / 权限标识 / 排序 / 状态。
      -->
      <div v-else class="menu-cards">
        <!--
          ★ 空态：卡片模式下也要有（表格那边是 el-empty 的「暂无菜单数据」）。
            没有它的话，手机上一片空白，用户不知道是「没数据」还是「没加载出来」。
        -->
        <el-empty
          v-if="!flatTree.length"
          class="menu-cards__empty"
          description="暂无菜单数据"
          :image-size="90"
        />
        <div
          v-for="item in flatTree"
          :key="item.row.id"
          class="menu-cards__slot"
          :class="{ 'is-nested': item.depth > 0 }"
          :style="{
            paddingLeft: item.depth * 16 + 'px',
            '--menu-depth': item.depth,
          }"
        >
          <article class="menu-card">
            <header class="menu-card__head">
              <span class="menu-card__name">{{ item.row.menuName || "-" }}</span>
              <el-tag
                :type="menuTypeTag(item.row.menuType)"
                size="small"
                effect="light"
                disable-transitions
              >
                {{ menuTypeText(item.row.menuType) }}
              </el-tag>
            </header>

            <div class="menu-card__body">
              <div class="menu-card__row">
                <span class="menu-card__label">路由路径</span>
                <span class="menu-card__value">{{ item.row.path || "-" }}</span>
              </div>
              <div class="menu-card__row">
                <span class="menu-card__label">组件路径</span>
                <span class="menu-card__value">{{ item.row.component || "-" }}</span>
              </div>
              <div class="menu-card__row">
                <span class="menu-card__label">权限标识</span>
                <span class="menu-card__value">
                  {{ item.row.permissionCode || "-" }}
                </span>
              </div>
              <div class="menu-card__row">
                <span class="menu-card__label">排序</span>
                <span class="menu-card__value">{{ item.row.orderNum ?? 0 }}</span>
              </div>
              <div class="menu-card__row">
                <span class="menu-card__label">状态</span>
                <span class="menu-card__value">
                  <el-tag
                    :type="isDisabled(item.row) ? 'info' : 'success'"
                    size="small"
                    effect="light"
                    disable-transitions
                  >
                    {{ isDisabled(item.row) ? "停用" : "启用" }}
                  </el-tag>
                </span>
              </div>
            </div>

            <footer class="menu-card__actions">
              <el-button
                type="default"
                class="erp-page__more"
                @click="openActionSheet(item.row)"
              >
                更多
                <el-icon><ArrowDown /></el-icon>
              </el-button>
            </footer>
          </article>
        </div>

        <el-empty
          v-if="!flatTree.length"
          class="menu-cards__empty"
          description="暂无菜单数据"
          :image-size="90"
        />
      </div>
    </el-card>

    <!-- 手机端：筛选面板（菜单类型） -->
    <mobile-action-sheet
      v-model="filterOpen"
      title="筛选条件"
      :actions="filterActions"
      @select="handleFilterSelect"
    />

    <!-- 手机端：行内操作面板（从底部弹出） -->
    <mobile-action-sheet
      v-model="actionSheet.open"
      :title="actionSheetTitle"
      :actions="actionSheetActions"
      @select="handleActionSelect"
    />

    <!-- 新增 / 编辑菜单 -->
    <el-dialog
      v-model="dialogVisible"
      :title="dialogTitle"
      width="min(680px, 92vw)"
      destroy-on-close
      @closed="handleDialogClosed"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
        <el-form-item label="菜单名称" prop="menuName">
          <el-input v-model="form.menuName" placeholder="请输入菜单名称" />
        </el-form-item>
        <el-form-item label="菜单类型" prop="menuType">
          <el-radio-group v-model="form.menuType" @change="handleTypeChange">
            <el-radio value="M">目录</el-radio>
            <el-radio value="C">菜单</el-radio>
            <el-radio value="F">按钮</el-radio>
          </el-radio-group>
          <div class="form-tip">
            目录：只做分组；菜单：有页面；按钮：只做权限标识（不生成路由）
          </div>
        </el-form-item>
        <el-form-item label="上级菜单" prop="parentId">
          <el-tree-select
            v-model="form.parentId"
            :data="parentTree"
            :props="{ label: 'menuName', children: 'children' }"
            node-key="id"
            :check-strictly="true"
            clearable
            placeholder="不选则为顶级菜单"
            popper-class="erp-popover"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="路由路径" prop="path">
          <el-input v-model="form.path" placeholder="如 /system/user" />
        </el-form-item>
        <el-form-item label="组件路径" prop="component">
          <el-input v-model="form.component" placeholder="如 system/user/index" />
          <div class="form-tip">相对 src/views 目录，不带 .vue 后缀</div>
        </el-form-item>
        <el-form-item label="图标" prop="icon">
          <ErpIconPicker v-model="form.icon" placeholder="点击选择图标" />
          <div class="form-tip">
            从内置图标库中点选（可搜索中文名 / 英文名），侧边栏直接按所选图标展示
          </div>
        </el-form-item>
        <el-form-item label="权限标识" prop="permissionCode">
          <el-input
            v-model="form.permissionCode"
            placeholder="如 system:menu:list"
          />
        </el-form-item>
        <el-form-item label="显示顺序" prop="orderNum">
          <el-input-number v-model="form.orderNum" :min="0" :max="9999" />
        </el-form-item>
        <el-form-item label="是否显示" prop="visible">
          <el-switch v-model="form.visible" />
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
 * ★ 系统管理 —— 菜单管理（树形表格）
 *   后端只有 /admin/menus/tree 一个接口（不分页），所以用树形表格。
 *   目录(M) / 菜单(C) / 按钮(F) 三级。
 */
import { computed, nextTick, onMounted, reactive, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { ArrowDown, Filter, Plus, Search } from "@element-plus/icons-vue";
import {
  createMenu,
  deleteMenu,
  getMenuTree,
  updateMenu,
} from "@/api/menu";
import { useUserStore } from "@/stores/user";
import { useViewport } from "@/components/erp/useViewport";
import ErpDropdown from "@/components/erp/ErpDropdown.vue";
import ErpIconPicker from "@/components/erp/ErpIconPicker.vue";
import ErpSelect from "@/components/erp/ErpSelect.vue";
import { STATUS_OPTIONS } from "../constants";
import MobileActionSheet from "../MobileActionSheet.vue";

defineOptions({
  name: "SystemMenu",
});

/** 视口断点：决定表格保留哪些列 */
const { isMobile, isCompact } = useViewport();
/**
 * ★ 菜单管理用卡片模式的宽度：≤1024（平板也算）。
 *
 *   菜单表有 8 列（名称/类型/路由路径/组件路径/权限标识/排序/状态/操作），
 *   在 768 宽的平板上整张表要横着滑才看得全 —— 手机适配的规则是
 *   「列超过 5 个就别用表格了」，所以平板也走卡片。
 */
const isPhone = computed(() => isCompact.value);

const userStore = useUserStore();
/** 按钮级权限（下拉菜单项没法用 v-permissions 指令，只能走 store 判断） */
const canCreate = computed(() => userStore.hasPermission("system:menu:create"));
const canUpdate = computed(() => userStore.hasPermission("system:menu:update"));
const canDelete = computed(() => userStore.hasPermission("system:menu:delete"));

/** 菜单类型筛选选项 */
const MENU_TYPE_FILTER_OPTIONS = [
  { label: "目录", value: "M" },
  { label: "菜单", value: "C" },
  { label: "按钮", value: "F" },
];

/** 菜单类型 → 中文 */
const MENU_TYPE_TEXT: Record<string, string> = {
  M: "目录",
  C: "菜单",
  F: "按钮",
};

/** 菜单类型 → 标签颜色 */
const MENU_TYPE_TAG: Record<string, any> = {
  M: "warning",
  C: "primary",
  F: "info",
};

const menuTypeText = (type: any) =>
  MENU_TYPE_TEXT[String(type || "").toUpperCase()] || "-";
const menuTypeTag = (type: any) =>
  MENU_TYPE_TAG[String(type || "").toUpperCase()] || "info";

/** 状态是否停用（后端可能是 "0" / 0 / false） */
const isDisabled = (row: any) => {
  const status = row.status;
  if (status === undefined || status === null || status === "") return false;
  if (typeof status === "boolean") return !status;
  return String(status) === "0";
};

/** 是否显示（后端可能是 true / 1 / "1"） */
const isShown = (value: any) => {
  if (value === undefined || value === null || value === "") return true;
  if (typeof value === "boolean") return value;
  return String(value) !== "0" && String(value).toLowerCase() !== "false";
};

const loading = ref<boolean>(false);
const submitting = ref<boolean>(false);
const tree = ref<any[]>([]);
const keyword = ref<string>("");

const dialogVisible = ref<boolean>(false);
const dialogTitle = ref<string>("");
const formRef = ref<any>();
const form = reactive<any>({
  id: undefined,
  // ★ 用 undefined 表示「顶级菜单」，提交时再转成 0
  parentId: undefined,
  menuName: "",
  menuType: "C",
  path: "",
  component: "",
  icon: "",
  permissionCode: "",
  orderNum: 0,
  visible: true,
  status: "1",
});

/**
 * @description 校验规则随「菜单类型」变化：
 *   目录(M) / 菜单(C) 必须填路由路径；菜单(C) 还必须填组件路径。
 */
const rules = computed(() => ({
  menuName: [{ required: true, message: "请输入菜单名称", trigger: "blur" }],
  menuType: [{ required: true, message: "请选择菜单类型", trigger: "change" }],
  path: [
    {
      required: form.menuType !== "F",
      message: "目录/菜单必须填写路由路径",
      trigger: "blur",
    },
  ],
  component: [
    {
      required: form.menuType === "C",
      message: "菜单必须填写组件路径",
      trigger: "blur",
    },
  ],
}));

/** 按关键字过滤菜单树（保留命中的节点及其祖先） */
const filterTreeByKeyword = (nodes: any[], word: string): any[] => {
  const result: any[] = [];
  (nodes || []).forEach((node) => {
    if (!node) return;
    const children = filterTreeByKeyword(node.children || [], word);
    const hit = !word || String(node.menuName || "").includes(word);
    if (hit || children.length) {
      result.push({ ...node, children });
    }
  });
  return result;
};

/**
 * @description 按「菜单类型」过滤菜单树
 *   命中的节点保留，祖先节点也保留（不然子节点就找不到位置了）。
 */
const filterTreeByType = (nodes: any[], type: string): any[] => {
  const result: any[] = [];
  (nodes || []).forEach((node) => {
    if (!node) return;
    const children = filterTreeByType(node.children || [], type);
    const hit = String(node.menuType || "").toUpperCase() === type;
    if (hit || children.length) {
      result.push({ ...node, children });
    }
  });
  return result;
};

/** 手机端筛选：菜单类型（空 = 全部） */
const typeFilter = ref<string>("");

const filteredTree = computed(() => {
  const base = filterTreeByKeyword(tree.value, keyword.value.trim());
  if (!typeFilter.value) return base;
  return filterTreeByType(base, typeFilter.value);
});

/**
 * ★ 手机端：把树摊平成带层级的列表
 *   卡片列表是一张张平铺的，层级关系靠缩进表示 —— 父子关系不会丢。
 */
const flatTree = computed(() => {
  const result: { row: any; depth: number }[] = [];
  const walk = (nodes: any[], depth: number) => {
    (nodes || []).forEach((node) => {
      if (!node) return;
      result.push({ row: node, depth });
      if (node.children && node.children.length) {
        walk(node.children, depth + 1);
      }
    });
  };
  walk(filteredTree.value, 0);
  return result;
});

/* ------------------------------------------------------------ 手机端筛选面板 */
const filterOpen = ref<boolean>(false);

const filterActions = computed(() => [
  { key: "", label: "全部类型", active: !typeFilter.value },
  { key: "M", label: "目录", active: typeFilter.value === "M" },
  { key: "C", label: "菜单", active: typeFilter.value === "C" },
  { key: "F", label: "按钮", active: typeFilter.value === "F" },
]);

const handleFilterSelect = (key: string) => {
  typeFilter.value = key;
  filterOpen.value = false;
};

/* ------------------------------------------------------------ 手机端操作面板 */
const actionSheet = reactive<{ open: boolean; row: any }>({
  open: false,
  row: null,
});

/** 面板标题：带上菜单名 */
const actionSheetTitle = computed(() => {
  const row = actionSheet.row;
  if (!row) return "操作";
  return row.menuName || "操作";
});

/** 面板里的操作项 */
const actionSheetActions = computed(() => {
  const row = actionSheet.row;
  if (!row) return [];
  return [
    { key: "child", label: "新增下级", icon: "Plus" },
    { key: "edit", label: "编辑", icon: "Edit" },
    { key: "delete", label: "删除", danger: true, icon: "Delete" },
  ];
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

/**
 * @description 上级菜单候选项：取「目录(M)」和「菜单(C)」，
 *   并排除正在编辑的节点及其子树（否则会出现把自己挂到自己下面）。
 *   ★ 按钮(F)不能有下级，所以不作为候选项。
 */
const buildParentTree = (nodes: any[], excludeId: any): any[] => {
  const result: any[] = [];
  (nodes || []).forEach((node) => {
    if (!node) return;
    if (excludeId !== undefined && node.id === excludeId) return;
    const type = String(node.menuType || "").toUpperCase();
    if (type !== "M" && type !== "C") return;
    result.push({
      id: node.id,
      menuName: node.menuName,
      children: buildParentTree(node.children || [], excludeId),
    });
  });
  return result;
};

const parentTree = computed(() => buildParentTree(tree.value, form.id));

const fetchTree = async () => {
  loading.value = true;
  try {
    const res = await getMenuTree();
    const data = (res && res.data) || [];
    tree.value = Array.isArray(data) ? data : [];
  } catch (error) {
    tree.value = [];
  } finally {
    loading.value = false;
  }
};

const handleRefresh = () => fetchTree();

const resetForm = () => {
  form.id = undefined;
  form.parentId = undefined;
  form.menuName = "";
  form.menuType = "C";
  form.path = "";
  form.component = "";
  form.icon = "";
  form.permissionCode = "";
  form.orderNum = 0;
  form.visible = true;
  form.status = "1";
};

/**
 * @description 新增菜单
 * @param row 传入则为「新增下级」，自动带出上级菜单
 */
const handleCreate = (row?: any) => {
  resetForm();
  if (row) {
    form.parentId = row.id;
    // 下级默认是菜单(C)；目录下面再挂目录也允许
    form.menuType = "C";
    dialogTitle.value = `新增下级 · ${row.menuName}`;
  } else {
    dialogTitle.value = "新增菜单";
  }
  dialogVisible.value = true;
};

const handleEdit = (row: any) => {
  resetForm();
  form.id = row.id;
  form.parentId = row.parentId ? row.parentId : undefined;
  form.menuName = row.menuName || "";
  form.menuType = String(row.menuType || "C").toUpperCase();
  form.path = row.path || "";
  form.component = row.component || "";
  form.icon = row.icon || "";
  form.permissionCode = row.permissionCode || "";
  form.orderNum = Number(row.orderNum ?? 0);
  form.visible = isShown(row.visible);
  form.status = String(row.status ?? "1");
  dialogTitle.value = "编辑菜单";
  dialogVisible.value = true;
};

const handleDialogClosed = () => {
  if (formRef.value) formRef.value.clearValidate();
};

/** 切换菜单类型后立刻重新校验路径/组件，避免残留的必填红字 */
const handleTypeChange = () => {
  nextTick(() => {
    formRef.value?.clearValidate();
    formRef.value?.validateField(["path", "component"]);
  });
};

const buildPayload = () => ({
  parentId: form.parentId ?? 0,
  menuName: form.menuName,
  menuType: form.menuType,
  path: form.path,
  component: form.component,
  icon: form.icon,
  permissionCode: form.permissionCode,
  orderNum: form.orderNum,
  visible: form.visible,
  status: form.status,
});

const handleSubmit = async () => {
  if (!formRef.value) return;
  await formRef.value.validate();
  submitting.value = true;
  try {
    if (form.id) {
      await updateMenu(form.id, buildPayload());
      ElMessage.success("修改成功");
    } else {
      await createMenu(buildPayload());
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
      `确定要删除菜单「${row.menuName}」吗？`,
      "提示",
      { type: "warning" }
    );
    await deleteMenu(row.id);
    ElMessage.success("删除成功");
    fetchTree();
  } catch (error) {
    // 用户取消
  }
};

/** 窄屏「更多」下拉的命令分发 */
const handleRowCommand = (command: string, row: any) => {
  if (command === "child") handleCreate(row);
  if (command === "edit") handleEdit(row);
  if (command === "delete") handleDelete(row);
};

onMounted(fetchTree);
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
    /* ★ 窄屏时按钮组必须能换行，否则「刷新 / 搜索框」直接被挤出视口 */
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

  /* 工具栏右侧：类型筛选 + 搜索框 + 手机端筛选按钮 */
  &__toolbar-right {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    min-width: 0;
  }

  &__type-filter {
    width: 132px;
  }

  /* 搜索框：PC 固定 220px，窄屏撑满一行 */
  &__search {
    width: 220px;
    max-width: 100%;
  }
}

/* 菜单名称单元格（手机端把「类型」标签并进来） */
.menu-cell {
  /*
   * ★ 必须 inline-flex，不能是 flex ——
   *   el-table 树形行的展开箭头是 cell 里的 inline-block 元素（.el-table__expand-icon），
   *   一旦本单元格内容是**块级** flex，箭头就被挤到上一行、
   *   菜单名落到下一行（看起来像树形结构错位）。
   *   inline-flex 才能和箭头保持同一行。
   */
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  vertical-align: middle;

  &__name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.form-tip {
  font-size: 12px;
  color: #909399;
  line-height: 1.6;
}

/* 窄屏「更多」按钮（手机端卡片底部用） */
.erp-page__more {
  width: 100%;
  margin-left: 0 !important;
}

/* ============================================================
 * ★ 手机端（≤767）：树 → 卡片列表
 * ============================================================ */
.menu-cards {
  display: flex;
  flex-direction: column;
  gap: 12px;

  /* 层级缩进：子节点往右让一格，父子关系一眼能看出来 */
  &__slot {
    position: relative;
    min-width: 0;

    /* 子节点左边画一条竖线（父 → 子的连接线），层级一眼看得出 */
    &.is-nested::before {
      content: "";
      position: absolute;
      top: -12px;
      bottom: 12px;
      left: calc((var(--menu-depth) - 1) * 16px + 7px);
      width: 2px;
      border-radius: 1px;
      background: rgba(38, 51, 84, 0.14);
    }
  }

  &__empty {
    margin: 0;
  }
}

.menu-card {
  padding: 12px 14px;
  border: 1px solid rgba(38, 51, 84, 0.1);
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.72);
  box-shadow: 0 4px 14px rgba(24, 34, 58, 0.06);

  &__head {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    min-width: 0;
  }

  &__name {
    min-width: 0;
    font-size: 15px;
    font-weight: 600;
    color: var(--erp-side-ink-strong);
    word-break: break-word;
  }

  &__body {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-top: 8px;
  }

  &__row {
    display: flex;
    align-items: baseline;
    gap: 10px;
    font-size: 14px;
    line-height: 1.5;
  }

  &__label {
    flex: 0 0 64px;
    font-size: 13px;
    color: var(--erp-side-ink-soft);
  }

  &__value {
    flex: 1;
    min-width: 0;
    color: var(--erp-side-ink);
    word-break: break-word;
  }

  /* 操作区：按钮占满一行，高度 ≥44px */
  &__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 12px;
    padding-top: 10px;
    border-top: 1px solid rgba(38, 51, 84, 0.08);
  }
}

/* ★ 窄屏：整页内边距收窄，给表格留出更多可用宽度 */
@media screen and (max-width: 768px) {
  .erp-page {
    padding: 10px;

    /* 卡片内边距也收一收，把宽度让给表格 */
    :deep(.el-card__body) {
      padding: 12px;
    }

    &__search {
      width: 100%;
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

  /* 工具栏：「新增」占满整行，关键词 + 筛选按钮在下一行 */
  .erp-page__toolbar-left {
    width: 100%;

    :deep(.el-space__item) {
      width: 100%;
    }

    :deep(.el-button) {
      width: 100%;
    }
  }

  .erp-page__toolbar-right {
    width: 100%;
  }

  .erp-page__search {
    flex: 1;
    width: auto;
    min-width: 0;
  }

  /* 「筛选」按钮：可点范围 ≥44×44，视觉高度 36px（底色画在伪元素上） */
  .erp-page__filter {
    position: relative;
    z-index: 0;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex: 0 0 auto;
    height: 44px;
    padding: 0 14px;
    border: 1px solid transparent;
    border-radius: 12px;
    background: transparent;
    color: var(--el-text-color-primary);
    font-size: 15px;
    white-space: nowrap;
    cursor: pointer;

    &::after {
      content: "";
      position: absolute;
      left: 0;
      right: 0;
      top: 50%;
      height: 36px;
      transform: translateY(-50%);
      box-sizing: border-box;
      border: 1px solid rgba(38, 51, 84, 0.12);
      border-radius: 10px;
      background: rgba(255, 255, 255, 0.82);
      z-index: -1;
      pointer-events: none;
    }
  }

  .erp-page__filter-icon {
    width: 16px;
    height: 16px;
  }

  /* 已选筛选条件的数量角标 */
  .erp-page__filter-count {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    border-radius: 9px;
    background: var(--el-color-primary);
    color: #fff;
    font-size: 12px;
    line-height: 1;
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
