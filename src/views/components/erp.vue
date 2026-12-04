<template>
  <div class="erp-page">
    <el-card shadow="never" class="erp-page__card">
      <div class="intro">
        <div class="intro__title">ERP 公共组件</div>
        <p class="intro__desc">
          这一页是给二次开发者看的「活文档」：每个组件都有可运行的示例、属性说明和可直接复制的代码。
          正式开发业务模块时，<strong>优先复用这里的组件</strong>，不要重写表格和查询区。
        </p>
        <div class="intro__links">
          <el-link
            v-for="item in catalog"
            :key="item.id"
            type="primary"
            :underline="false"
            @click="scrollTo(item.id)"
          >
            {{ item.label }}
          </el-link>
        </div>
      </div>
    </el-card>

    <!-- ================= 1. CrudTable ================= -->
    <el-card id="crud-table" shadow="never" class="erp-page__card">
      <template #header>
        <span class="section-title">1. CrudTable —— 表格 + 分页</span>
      </template>
      <p class="section-desc">
        只负责渲染：数据、列定义、分页状态都由父页面传入；
        列内容可用具名插槽 <code>#col-字段名</code> 覆盖，
        内置编辑/删除按钮支持 <code>edit-permission</code> / <code>delete-permission</code>。
      </p>

      <crud-table
        v-model:page="tablePage"
        v-model:size="tableSize"
        :columns="tableColumns"
        :data="tableData"
        :total="tableData.length"
        selection
        show-edit
        show-delete
        :edit-permission="'demo:update'"
        :delete-permission="'demo:delete'"
        @row-edit="onDemoEdit"
        @row-delete="onDemoDelete"
      >
        <template #col-status="{ row }">
          <el-tag :type="row.status === '1' ? 'success' : 'info'" size="small">
            {{ row.status === '1' ? '启用' : '停用' }}
          </el-tag>
        </template>
      </crud-table>

      <collapse-code :code="snippets.crud" />
    </el-card>

    <!-- ================= 2. SearchForm ================= -->
    <el-card id="search-form" shadow="never" class="erp-page__card">
      <template #header>
        <span class="section-title">2. SearchForm —— 查询区</span>
      </template>
      <p class="section-desc">
        用 <code>fields</code> 描述查询项，支持 input / select / date / daterange / dict / tree；
        查询条件用 <code>v-model</code> 双向绑定，点查询时触发 <code>search</code> 事件。
      </p>

      <search-form
        v-model="searchQuery"
        :fields="searchFields"
        @search="onDemoSearch"
        @reset="onDemoReset"
      />
      <div class="result">
        <span class="result__label">当前查询条件：</span>
        <code>{{ JSON.stringify(searchQuery) }}</code>
      </div>

      <collapse-code :code="snippets.search" />
    </el-card>

    <!-- ================= 3. DictSelect ================= -->
    <el-card id="dict-select" shadow="never" class="erp-page__card">
      <template #header>
        <span class="section-title">3. DictSelect —— 字典下拉</span>
      </template>
      <p class="section-desc">
        按 <code>dictType</code> 自动请求 <code>/v1/admin/dict-items/by-type/{type}</code>，
        数据在「系统管理 → 字典管理」维护（模板已内置 sys_normal_disable / sys_yes_no 等）。
      </p>

      <el-form label-width="110px" label-position="left">
        <el-form-item label="系统状态">
          <dict-select v-model="demoDictValue" dict-type="sys_normal_disable" placeholder="请选择状态" />
          <span class="inline-value">选中值：{{ demoDictValue || "（空）" }}</span>
        </el-form-item>
        <el-form-item label="是否（多选）">
          <dict-select v-model="demoDictMulti" dict-type="sys_yes_no" multiple placeholder="可多选" />
        </el-form-item>
      </el-form>

      <collapse-code :code="snippets.dict" />
    </el-card>

    <!-- ================= 4. TreeSelect ================= -->
    <el-card id="tree-select" shadow="never" class="erp-page__card">
      <template #header>
        <span class="section-title">4. TreeSelect —— 树选择</span>
      </template>
      <p class="section-desc">
        传 <code>data</code>（树结构）与 <code>label-key</code>（默认 deptName），
        部门选择直接用 <code>getDeptTree()</code> 的返回值即可。
      </p>

      <el-form label-width="110px" label-position="left">
        <el-form-item label="所属部门">
          <tree-select v-model="demoTreeValue" :data="demoTree" label-key="deptName" />
          <span class="inline-value">选中值：{{ demoTreeValue || "（空）" }}</span>
        </el-form-item>
      </el-form>

      <collapse-code :code="snippets.tree" />
    </el-card>

    <!-- ================= 5. FileUpload ================= -->
    <el-card id="file-upload" shadow="never" class="erp-page__card">
      <template #header>
        <span class="section-title">5. FileUpload —— 文件上传</span>
      </template>
      <p class="section-desc">
        <code>action</code> 指向后端上传接口（模板内置 <code>/api/v1/attachments</code>），
        组件已开启 <code>with-credentials</code>，会带上 Session Cookie；
        上传成功回填 <code>data.url</code>。
      </p>

      <el-form label-width="110px" label-position="left">
        <el-form-item label="附件">
          <file-upload
            v-model="demoFileUrl"
            action="/api/v1/attachments"
            :file-size="10"
            tip="单个文件不超过 10MB"
          />
        </el-form-item>
        <el-form-item label="回填地址">
          <el-input :model-value="demoFileUrl" readonly placeholder="上传成功后这里会出现下载地址" />
        </el-form-item>
      </el-form>

      <collapse-code :code="snippets.upload" />
    </el-card>

    <!-- ================= 6. ExcelExportButton ================= -->
    <el-card id="excel-export" shadow="never" class="erp-page__card">
      <template #header>
        <span class="section-title">6. ExcelExportButton —— CSV 导出</span>
      </template>
      <p class="section-desc">
        纯前端 Blob 导出，不引入第三方依赖；<code>columns</code> 直接用 CrudTable 的列定义，
        <code>data</code> 传当前页或全量数据。列多时记得只传需要的列。
      </p>

      <excel-export-button
        :columns="tableColumns"
        :data="tableData"
        filename="组件示例数据"
        text="导出示例数据"
        type="primary"
      />

      <collapse-code :code="snippets.export" />
    </el-card>

    <!-- ================= 7. 按钮权限 ================= -->
    <el-card id="permission" shadow="never" class="erp-page__card">
      <template #header>
        <span class="section-title">7. v-permissions —— 按钮级权限</span>
      </template>
      <p class="section-desc">
        前端权限 = 角色标识（admin / user）+ 后端 <code>/auth/me</code> 下发的权限码
        （如 <code>system:user:create</code>）。指令支持「任一 / 全部 / 置灰」三种语义。
      </p>

      <div class="demo-row">
        <el-button v-permissions="'system:user:create'" type="primary">
          我有 system:user:create，能看到
        </el-button>
        <el-button v-permissions.disable="'demo:not-exist'" type="primary">
          没有权限 → 置灰（.disable）
        </el-button>
        <el-button v-permissions="'demo:not-exist'" type="danger">
          没有权限 → 直接移除（默认）
        </el-button>
      </div>
      <p class="hint">
        第三个按钮在页面上已经消失了 —— 这就是默认行为；需要「可见但不可点」时加
        <code>.disable</code>。
      </p>

      <collapse-code :code="snippets.permission" />
    </el-card>

    <!-- ================= 8. 页面权限 ================= -->
    <el-card id="page-permission" shadow="never" class="erp-page__card">
      <template #header>
        <span class="section-title">8. 页面级权限 —— 路由 meta.permissions</span>
      </template>
      <p class="section-desc">
        在 <code>src/router/index.js</code> 里给路由加 <code>meta.permissions</code>，
        路由守卫会按 <code>/auth/me</code> 返回的权限码过滤整棵路由树；
        某个分组下的页面全被过滤时，这个分组会一起隐藏，不会留空目录。
      </p>
      <p class="section-desc">
        你当前拥有的权限码：<strong>{{ userStore.permissionCodes.length }}</strong> 个，
        详见「系统设置」或「个人中心」。
      </p>

      <collapse-code :code="snippets.route" />
    </el-card>
  </div>
</template>

<script setup lang="ts">
/**
 * ★ 公共组件示例页
 *
 *   目的：让接手的人不用读源码就知道组件怎么用。
 *   每个区块 = 可运行 demo + 说明 + 可复制代码。
 */
import { ref } from "vue";
import { ElMessage } from "element-plus";
import CrudTable from "@/components/erp/CrudTable.vue";
import SearchForm from "@/components/erp/SearchForm.vue";
import DictSelect from "@/components/erp/DictSelect.vue";
import TreeSelect from "@/components/erp/TreeSelect.vue";
import FileUpload from "@/components/erp/FileUpload.vue";
import ExcelExportButton from "@/components/erp/ExcelExportButton.vue";
import CollapseCode from "./CollapseCode.vue";
import { useUserStore } from "@/stores/user";

defineOptions({
  name: "ErpComponents",
});

const userStore = useUserStore();

const catalog = [
  { id: "crud-table", label: "CrudTable" },
  { id: "search-form", label: "SearchForm" },
  { id: "dict-select", label: "DictSelect" },
  { id: "tree-select", label: "TreeSelect" },
  { id: "file-upload", label: "FileUpload" },
  { id: "excel-export", label: "ExcelExportButton" },
  { id: "permission", label: "按钮权限" },
  { id: "page-permission", label: "页面权限" },
];

const scrollTo = (id: string) => {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
};

/* ---------------- CrudTable ---------------- */
const tablePage = ref(1);
const tableSize = ref(10);

const tableColumns = [
  { prop: "code", label: "编码", minWidth: 120 },
  { prop: "name", label: "名称", minWidth: 140 },
  { prop: "owner", label: "负责人", width: 120 },
  { prop: "status", label: "状态", width: 100, align: "center" },
  { prop: "createdAt", label: "创建时间", width: 180 },
];

const tableData = ref([
  { id: 1, code: "DEMO-001", name: "示例数据一", owner: "张三", status: "1", createdAt: "2026-12-01 09:12:00" },
  { id: 2, code: "DEMO-002", name: "示例数据二", owner: "李四", status: "0", createdAt: "2026-12-02 14:30:00" },
  { id: 3, code: "DEMO-003", name: "示例数据三", owner: "王五", status: "1", createdAt: "2026-12-03 10:05:00" },
]);

const onDemoEdit = (row: any) => ElMessage.info(`编辑：${row.name}`);
const onDemoDelete = (row: any) => {
  tableData.value = tableData.value.filter((item) => item.id !== row.id);
  ElMessage.success(`已删除：${row.name}`);
};

/* ---------------- SearchForm ---------------- */
const searchQuery = ref<any>({ keyword: "", status: "", dateRange: [] });

const searchFields = [
  { prop: "keyword", label: "关键字", type: "input", placeholder: "名称/编码" },
  {
    prop: "status",
    label: "状态",
    type: "select",
    options: [
      { label: "启用", value: "1" },
      { label: "停用", value: "0" },
    ],
  },
  { prop: "dateRange", label: "创建日期", type: "daterange" },
  { prop: "dictStatus", label: "字典下拉", type: "dict", dictType: "sys_normal_disable" },
];

const onDemoSearch = () => ElMessage.success("已触发 search 事件（真实页面在这里请求后端）");
const onDemoReset = () => ElMessage.info("已重置查询条件");

/* ---------------- DictSelect ---------------- */
const demoDictValue = ref<string>("");
const demoDictMulti = ref<string[]>([]);

/* ---------------- TreeSelect ---------------- */
const demoTreeValue = ref<any>("");
const demoTree = [
  {
    id: 1,
    deptName: "总公司",
    children: [
      { id: 11, deptName: "研发部" },
      { id: 12, deptName: "财务部" },
    ],
  },
  {
    id: 2,
    deptName: "分公司",
    children: [{ id: 21, deptName: "销售部" }],
  },
];

/* ---------------- FileUpload ---------------- */
const demoFileUrl = ref<string>("");

/* ---------------- 代码片段 ---------------- */
const snippets = {
  crud: `<crud-table
  v-model:page="page"
  v-model:size="size"
  :columns="columns"
  :data="list"
  :total="total"
  :loading="loading"
  selection
  show-edit
  show-delete
  edit-permission="system:user:update"
  delete-permission="system:user:delete"
  @query="fetchList"
  @row-edit="handleEdit"
  @row-delete="handleDelete"
>
  <template #col-status="{ row }">
    <el-tag :type="row.status === '1' ? 'success' : 'info'">{{ row.status }}</el-tag>
  </template>
</crud-table>

// columns 支持 render: 'index' | 'status'、formatter、slot、fixed、minWidth 等
const columns = [
  { prop: "code", label: "编码", minWidth: 120 },
  { prop: "status", label: "状态", render: "status", options: STATUS_OPTIONS },
]`,
  search: `<search-form
  v-model="query"
  :fields="fields"
  :loading="loading"
  @search="handleSearch"
  @reset="handleReset"
/>

const fields = [
  { prop: "keyword", label: "关键字", type: "input" },
  { prop: "status", label: "状态", type: "select", options: STATUS_OPTIONS },
  { prop: "dateRange", label: "日期", type: "daterange" },
  { prop: "dictStatus", label: "字典", type: "dict", dictType: "sys_normal_disable" },
]`,
  dict: `<dict-select v-model="value" dict-type="sys_normal_disable" />
<dict-select v-model="values" dict-type="sys_yes_no" multiple />`,
  tree: `<tree-select v-model="deptId" :data="deptTree" label-key="deptName" />

// deptTree 直接用接口返回值
const { data } = await getDeptTree()`,
  upload: `<file-upload
  v-model="fileUrl"
  action="/api/v1/attachments"
  :limit="1"
  :file-size="10"
  tip="单个文件不超过 10MB"
/>`,
  export: `<excel-export-button
  :columns="columns"
  :data="list"
  filename="用户管理"
  text="导出"
/>`,
  permission: `<!-- 任一权限即可显示 -->
<el-button v-permissions="['system:user:update', 'system:user:create']">编辑</el-button>

<!-- 必须同时具备 -->
<el-button v-permissions.all="['a', 'b']">批量操作</el-button>

<!-- 无权限时置灰而不是移除 -->
<el-button v-permissions.disable="'system:user:delete'">删除</el-button>`,
  route: `// src/router/index.js
{
  path: "/system/user",
  name: "SystemUser",
  component: () => import("@/views/system/user/index.vue"),
  meta: {
    title: "用户管理",
    icon: "user",
    permissions: ["system:user:list"],  // ← 页面级权限码
  },
}`,
};
</script>

<style lang="scss" scoped>
.erp-page {
  padding: $base-padding;

  &__card {
    margin-bottom: $base-padding;
  }
}

.intro {
  &__title {
    font-size: 18px;
    font-weight: 600;
    margin-bottom: 8px;
  }

  &__desc {
    margin: 0 0 12px;
    font-size: 13px;
    line-height: 1.8;
    color: var(--el-text-color-regular);
  }

  &__links {
    display: flex;
    flex-wrap: wrap;
    gap: 16px;
    font-size: 13px;
  }
}

.section-title {
  font-size: 15px;
  font-weight: 600;
}

.section-desc {
  margin: 0 0 14px;
  font-size: 13px;
  line-height: 1.8;
  color: var(--el-text-color-regular);

  code {
    padding: 1px 5px;
    margin: 0 2px;
    border-radius: 3px;
    background: var(--el-fill-color-light);
    font-size: 12px;
  }
}

.result {
  margin-top: 12px;
  font-size: 12px;
  color: var(--el-text-color-secondary);

  &__label {
    margin-right: 6px;
  }

  code {
    color: var(--el-color-primary);
  }
}

.inline-value {
  margin-left: 12px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.demo-row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.hint {
  margin: 12px 0 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);

  code {
    padding: 1px 5px;
    border-radius: 3px;
    background: var(--el-fill-color-light);
  }
}
</style>
