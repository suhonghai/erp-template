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
          <el-space wrap :size="8" class="erp-page__toolbar-left">
            <!--
              ★ 工具栏
                电脑 / 平板 —— 批量启用 / 批量禁用 / 导出 三个按钮；
                手机（≤767）—— 批量操作挪到底部的「批量操作条」，
                  工具栏只剩「导出」一个按钮，占满整行。
            -->
            <el-button
              v-if="!isPhone"
              v-permissions="'system:user:update'"
              type="success"
              :icon="CircleCheck"
              :disabled="!selection.length"
              @click="handleBatchStatus('ACTIVE')"
            >
              批量启用
            </el-button>
            <el-button
              v-if="!isPhone"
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

      <!--
        ★ 平板（768~1023）：提示右边还有列
          平板档保留完整字段，列宽合计比容器宽 → 表格要左右滑。
          没有这句提示，用户不知道右边还有内容（检查脚本也提示过这一点）。
          ★ 只在窄屏出现 —— 电脑版表格不横滑，多这一行会挤走布局。
      -->
      <div class="erp-page__scroll-hint">
        ← 左右滑动查看更多 →
      </div>

      <crud-table
        v-model:page="page"
        v-model:size="size"
        card-title-prop="displayName"
        row-key="userId"
        :columns="columns"
        :data="list"
        :total="total"
        :loading="loading"
        :fill-height="!isPhone"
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
            电脑 / 平板 —— 纯文本（那一档本来就单独有「邮箱 / 角色 / 状态」列）；
            手机（卡片模式）—— 姓名 + 一个状态小标签。
                ★ 卡片模式下不能再合并「状态 + 角色 + 邮箱」：
                  那三样在卡片的字段区各自占一行（见 columns），
                  合并进来就重复两遍了。
        -->
        <template #col-displayName="{ row }">
          <span v-if="isPhone" class="erp-card__title">
            <span class="erp-card__name">{{ row.displayName || row.username || "-" }}</span>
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
            平板  —— 收进「更多」下拉；
            手机  —— 卡片底部一个「更多」按钮，点开是底部操作面板
                    （按钮占满一行、≥44px，手指点得准）。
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
          </erp-dropdown>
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

    <!--
      ★ 手机端：行内操作面板（从底部弹出）
        平板 / 电脑不会用到它（那边是「更多」下拉）。
    -->
    <mobile-action-sheet
      v-model="actionSheet.open"
      :title="actionSheetTitle"
      :actions="actionSheetActions"
      @select="handleActionSelect"
    />

    <!--
      ★ 手机端：批量操作条
        选中行之后才从屏幕底部浮出来；没选中时不占位置。
        页面底部留了同样高的空白（.erp-page--has-batch），最后一条内容不会被盖住。
    -->
    <div v-if="isPhone && selection.length" class="erp-batch">
      <span class="erp-batch__count">已选 {{ selection.length }} 项</span>
      <div class="erp-batch__actions">
        <el-button
          v-permissions="'system:user:update'"
          type="success"
          @click="handleBatchStatus('ACTIVE')"
        >
          批量启用
        </el-button>
        <el-button
          v-permissions="'system:user:update'"
          type="warning"
          @click="handleBatchStatus('DISABLED')"
        >
          批量禁用
        </el-button>
      </div>
    </div>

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
          <!--
            ★ :clearable="false" —— 迁移前这个 el-select 没写 clearable，
              也就是**不能清空**（角色是必填项，清了只能提交失败）。
              ErpSelect 的默认值是 clearable，这里显式关掉，保持原行为不变。
          -->
          <erp-select
            v-model="form.role"
            placeholder="请选择角色"
            :clearable="false"
            class="erp-page__full"
          >
            <el-option
              v-for="option in roleOptions"
              :key="option.value"
              :label="option.label"
              :value="option.value"
            />
          </erp-select>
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
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { ArrowDown, CircleCheck, CircleClose } from "@element-plus/icons-vue";
import CrudTable from "@/components/erp/CrudTable.vue";
import SearchForm from "@/components/erp/SearchForm.vue";
import ExcelExportButton from "@/components/erp/ExcelExportButton.vue";
import ErpDropdown from "@/components/erp/ErpDropdown.vue";
import ErpSelect from "@/components/erp/ErpSelect.vue";
import MobileActionSheet from "../MobileActionSheet.vue";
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
  {
    prop: "role",
    label: "角色",
    type: "select",
    options: USER_ROLE_OPTIONS,
    placeholder: "请选择角色",
  },
  // ★ 以下为演示/联调用扩展条件：超出 SearchForm 默认展示上限后会折叠进「更多筛选」浮层。
  {
    prop: "createdRange",
    label: "创建时间",
    type: "daterange",
  },
  {
    prop: "source",
    label: "用户来源",
    type: "select",
    options: [
      { label: "本地注册", value: "LOCAL" },
      { label: "OAuth", value: "OAUTH" },
      { label: "内置账号", value: "BUILTIN" },
    ],
    placeholder: "请选择用户来源",
  },
  {
    prop: "phone",
    label: "手机号",
    type: "input",
    placeholder: "请输入手机号",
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
 *   平板  —— 完整列（头像也留着），列宽按内容需要给足，
 *            操作列同样 fixed="right"（操作按钮必须一直看得见、点得到）。
 *            ★ 放不下就横向滚动 —— 不压扁列、不删列。
 *   手机  —— CrudTable 渲染成卡片：列**一个都不裁**，
 *            卡片标题是「用户」，下面逐条列出邮箱 / 角色 / 状态。
 *            （以前这里只留「用户 + 操作」两列，把邮箱、角色全丢了。）
 */
const { isCompact, isPhone } = useViewport();

const columns = computed<CrudColumn[]>(() => {
  if (isPhone.value) {
    // ★ 卡片模式：列一个都不裁，CrudTable 把每行排成一张卡。
    //   「状态」不在这里单独成行 —— 它显示在卡片标题的姓名旁边（小标签），
    //   再占一行就是同一个状态显示两遍。
    return [
      {
        prop: "displayName",
        label: "用户",
        minWidth: 150,
      },
      { prop: "email", label: "邮箱", minWidth: 140 },
      {
        prop: "platformRoles",
        label: "角色",
        minWidth: 140,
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
    //   「宁可少一列也不横滚」的做法用户明确不接受 ——
    //   「表格部分在宽度较小时为什么字段变少了」。
    //   这里只压缩列宽，放不下就让 el-table 自己横向滚动，
    //   用户能滑到看全所有字段。
    return [
      { prop: "index", label: "序号", render: "index", width: 56, align: "center" },
      { prop: "avatarUrl", label: "头像", width: 64, align: "center" },
      {
        prop: "displayName",
        label: "用户",
        // ★ 120px 放不下最长的用户名（"Built-in System Account" 文字宽约 145px）。
        //   加悬停提示：超出的部分省略号显示，指针悬停 / 触摸时弹出完整内容，
        //   而不是硬折成三行把行高撑开。
        minWidth: 120,
        showOverflowTooltip: true,
      },
      {
        prop: "email",
        label: "邮箱",
        // ★ 200px：实测最长的邮箱 "local-admin@example.test" 文字宽 164px，
        //   加上单元格左右内边距（12+12）要 188px —— 110px 会把文字截成
        //   "admin@erp..."，还会跟右边「角色」列的字叠在一起。
        //   ★ 宁可让表格横滚，也不压扁列（用户要的是「看得到」）。
        minWidth: 200,
        showOverflowTooltip: true,
      },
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
        // ★ 固定在右侧：操作按钮必须一直看得见、点得到
        //   （docs/responsive.md：横滚 500+px 才够得着操作按钮 = 不可用）。
        fixed: "right",
      },
    ];
  }

  return [
    { prop: "index", label: "序号", render: "index", width: 56, align: "center" },
    { prop: "avatarUrl", label: "头像", width: 64, align: "center" },
    {
      prop: "displayName",
      label: "用户",
      minWidth: 140,
    },
    { prop: "email", label: "邮箱", minWidth: 170, showOverflowTooltip: true },
    {
      prop: "platformRoles",
      label: "角色",
      minWidth: 140,
      showOverflowTooltip: true,
      formatter: (row: any) => (row.platformRoles || []).join("、"),
    },
    {
      prop: "status",
      label: "状态",
      width: 90,
      align: "center",
      render: "status",
      options: USER_STATUS_OPTIONS,
    },
    {
      prop: "operation",
      label: "操作",
      width: 160,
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

/** 状态文案（手机端卡片标题旁的小标签） */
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

/* ------------------------------------------------------------ 手机端操作面板 */
const actionSheet = reactive<{ open: boolean; row: any }>({
  open: false,
  row: null,
});

/** 面板标题：带上用户名，弹出来就知道是在操作谁 */
const actionSheetTitle = computed(() => {
  const row = actionSheet.row;
  if (!row) return "操作";
  return row.displayName || row.username || "操作";
});

/** 面板里的操作项（手机端没有下拉菜单，操作都在这里） */
const actionSheetActions = computed(() => {
  const row = actionSheet.row;
  if (!row) return [];
  return [
    { key: "role", label: "分配角色", icon: "Key" },
    {
      key: "status",
      label: isActive(row) ? "禁用" : "启用",
      danger: isActive(row),
      icon: "SwitchButton",
    },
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
 * ★ 手机端：关键词输入即搜
 *   手机端的搜索区只有一个关键词框 + 「筛选」按钮，没有「查询」按钮，
 *   不自动搜的话用户打完字按回车才发现根本没查。
 *   这里做 450ms 防抖：电脑端有「查询」按钮，行为保持原样。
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

  &__role-tag {
    margin-right: 4px;
  }

  &__full {
    width: 100%;
  }
}

/*
 * ★ 平板（768~1023）：表格右边还有列，提示用户左右滑动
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

/* 窄屏「更多」按钮（手机端卡片底部 / 工具栏都用它） */
.erp-page__more {
  width: 100%;
  margin-left: 0 !important;
}

/* 手机端卡片标题：姓名 + 状态小标签 */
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

/* ============================================================
 * ★ 手机端（≤767）
 * ============================================================ */
@media screen and (max-width: 767px) {
  /* 左右留白统一成 16px（SKILL.md 的手机端留白） */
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

  /* 工具栏：按钮占满整行 */
  .erp-page__toolbar-left {
    width: 100%;

    :deep(.el-space__item) {
      width: 100%;
    }

    :deep(.el-button) {
      width: 100%;
    }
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
