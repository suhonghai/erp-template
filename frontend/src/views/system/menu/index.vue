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
          <el-input
            v-model="keyword"
            :prefix-icon="Search"
            placeholder="搜索菜单名称"
            clearable
            class="erp-page__search"
          />
        </div>
      </template>

      <!--
        ★ 树形表格：目录 / 菜单 / 按钮 三级
           列随视口裁剪（isMobile / isCompact）：
           - 手机：只留「菜单名称（类型标签合并进去）」+「操作」；
           - 平板：去掉「组件路径 / 排序」，操作列不 fixed（fixed 会压住路由路径列）；
           - PC  ：完整列 + 操作列 fixed="right"。
      -->
      <el-table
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
            </el-dropdown>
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
    </el-card>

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
          <el-input v-model="form.icon" placeholder="如 cog" />
          <div class="form-tip">
            图标名需在 utils/erp.ts 的 faToElIcon 映射表内，否则显示默认图标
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
import { ArrowDown, Plus, Search } from "@element-plus/icons-vue";
import {
  createMenu,
  deleteMenu,
  getMenuTree,
  updateMenu,
} from "@/api/menu";
import { useUserStore } from "@/stores/user";
import { useViewport } from "@/components/erp/useViewport";
import { STATUS_OPTIONS } from "../constants";

defineOptions({
  name: "SystemMenu",
});

/** 视口断点：决定表格保留哪些列 */
const { isMobile, isCompact } = useViewport();

const userStore = useUserStore();
/** 按钮级权限（下拉菜单项没法用 v-permissions 指令，只能走 store 判断） */
const canCreate = computed(() => userStore.hasPermission("system:menu:create"));
const canUpdate = computed(() => userStore.hasPermission("system:menu:update"));
const canDelete = computed(() => userStore.hasPermission("system:menu:delete"));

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

const menuTypeText = (type: any) => MENU_TYPE_TEXT[String(type || "").toUpperCase()] || "-";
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

const filteredTree = computed(() =>
  filterTreeByKeyword(tree.value, keyword.value.trim())
);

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
  padding: $base-padding;

  &__card {
    margin-bottom: $base-padding;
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
</style>
