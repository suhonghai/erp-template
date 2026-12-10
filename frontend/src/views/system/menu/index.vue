<template>
  <div class="erp-page">
    <el-card shadow="never" class="erp-page__card">
      <template #header>
        <div class="erp-page__toolbar">
          <div class="erp-page__toolbar-left">
            <el-button
              v-permissions="'system:menu:create'"
              type="primary"
              :icon="Plus"
              @click="handleCreate()"
            >
              新增
            </el-button>
            <el-button :icon="Refresh" @click="handleRefresh">刷新</el-button>
          </div>
          <el-input
            v-model="keyword"
            :prefix-icon="Search"
            placeholder="搜索菜单名称"
            clearable
            style="width: 220px"
          />
        </div>
      </template>

      <!-- 树形表格：目录 / 菜单 / 按钮 三级 -->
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
        <el-table-column prop="menuName" label="菜单名称" min-width="200" />
        <el-table-column label="类型" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="menuTypeTag(row.menuType)" effect="light">
              {{ menuTypeText(row.menuType) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column
          prop="path"
          label="路由路径"
          min-width="180"
          show-overflow-tooltip
        >
          <template #default="{ row }">{{ row.path || "-" }}</template>
        </el-table-column>
        <el-table-column
          prop="component"
          label="组件路径"
          min-width="180"
          show-overflow-tooltip
        >
          <template #default="{ row }">{{ row.component || "-" }}</template>
        </el-table-column>
        <el-table-column
          prop="permissionCode"
          label="权限标识"
          min-width="170"
          show-overflow-tooltip
        >
          <template #default="{ row }">{{ row.permissionCode || "-" }}</template>
        </el-table-column>
        <el-table-column label="排序" width="80" align="center">
          <template #default="{ row }">{{ row.orderNum ?? 0 }}</template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="isDisabled(row) ? 'info' : 'success'">
              {{ isDisabled(row) ? "停用" : "启用" }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="220" align="center" fixed="right">
          <template #default="{ row }">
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
      width="680px"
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
import { Plus, Refresh, Search } from "@element-plus/icons-vue";
import {
  createMenu,
  deleteMenu,
  getMenuTree,
  updateMenu,
} from "@/api/menu";
import { STATUS_OPTIONS } from "../constants";

defineOptions({
  name: "SystemMenu",
});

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

.form-tip {
  font-size: 12px;
  color: #909399;
  line-height: 1.6;
}
</style>
