<template>
  <div class="erp-page">
    <!-- 查询区 -->
    <el-card shadow="never" class="erp-page__card">
      <search-form
        v-model="query"
        :fields="searchFields"
        :loading="loading"
        @search="handleSearch"
        @reset="handleReset"
      />
    </el-card>

    <!-- 列表 -->
    <el-card shadow="never" class="erp-page__card">
      <template #header>
        <div class="erp-page__toolbar">
          <div class="erp-page__toolbar-left">
            <excel-export-button :columns="columns" :data="list" filename="审批实例" />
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
        show-edit
        show-delete
        @query="handleQuery"
        @refresh="handleRefresh"
      >
        <!-- 状态 -->
        <template #col-status="{ row }">
          <el-tag :type="statusTagType(row.status)">{{ statusText(row.status) }}</el-tag>
        </template>

        <!-- 操作列 -->
        <template #action="{ row }">
          <el-button type="primary" link @click="handleRecords(row)">审批记录</el-button>
          <el-button
            v-if="row.status === 'PENDING'"
            v-permissions="'approval:instance:approve'"
            type="success"
            link
            @click="handleAction(row, 'approve')"
          >
            通过
          </el-button>
          <el-button
            v-if="row.status === 'PENDING'"
            v-permissions="'approval:instance:reject'"
            type="danger"
            link
            @click="handleAction(row, 'reject')"
          >
            驳回
          </el-button>
        </template>
      </crud-table>
    </el-card>

    <!-- 审批记录 -->
    <el-dialog v-model="recordsVisible" title="审批记录" width="760px">
      <el-table :data="records" border size="small">
        <el-table-column type="index" label="#" width="50" align="center" />
        <el-table-column prop="nodeName" label="审批节点" minWidth="150" />
        <el-table-column prop="approverName" label="审批人" width="130" />
        <el-table-column label="动作" width="110" align="center">
          <template #default="scope">
            {{ actionText(scope.row.action) }}
          </template>
        </el-table-column>
        <el-table-column prop="comment" label="意见" minWidth="180" show-overflow-tooltip />
        <el-table-column prop="actedAt" label="操作时间" min-width="180" />
      </el-table>
      <template #footer>
        <el-button @click="recordsVisible = false">关 闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
/**
 * ★ 审批流 —— 审批实例
 *   看谁在审、审到哪一步，并可审批通过 / 驳回。
 */
import { onMounted, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { Refresh } from "@element-plus/icons-vue";
import CrudTable from "@/components/erp/CrudTable.vue";
import SearchForm from "@/components/erp/SearchForm.vue";
import ExcelExportButton from "@/components/erp/ExcelExportButton.vue";
import {
  approvalInstanceAction,
  getApprovalInstancePage,
  getApprovalInstanceRecords,
} from "@/api/approval";
import { getDocumentSequencePage } from "@/api/document";
import { APPROVAL_ACTION_TEXT, APPROVAL_STATUS_OPTIONS } from "../constants";

defineOptions({
  name: "ApprovalInstance",
});

const searchFields = ref<any[]>([
  { prop: "docType", label: "单据类型", type: "select", options: [], placeholder: "请选择单据类型" },
  {
    prop: "status",
    label: "状态",
    type: "select",
    options: APPROVAL_STATUS_OPTIONS,
    placeholder: "请选择状态",
  },
]);

const columns = [
  { prop: "docType", label: "单据类型", width: 140 },
  { prop: "docNo", label: "单号", minWidth: 180 },
  { prop: "title", label: "标题", minWidth: 200, showOverflowTooltip: true },
  { prop: "currentNodeName", label: "当前节点", minWidth: 140 },
  {
    prop: "status",
    label: "状态",
    width: 110,
    align: "center",
    render: "status",
    options: APPROVAL_STATUS_OPTIONS,
  },
  { prop: "submittedBy", label: "提交人", width: 130 },
  { prop: "submittedAt", label: "提交时间", minWidth: 180 },
  { prop: "finishedAt", label: "完成时间", minWidth: 180 },
];

const loading = ref<boolean>(false);
const list = ref<any[]>([]);
const total = ref<number>(0);
const page = ref<number>(1);
const size = ref<number>(10);
const query = ref<any>({});

/** 状态标签颜色 / 文案 */
const statusTagType = (status: any) => {
  const hit = APPROVAL_STATUS_OPTIONS.find(
    (option: any) => option.value === String(status)
  );
  return hit ? hit.type : "info";
};

const statusText = (status: any) => {
  const hit = APPROVAL_STATUS_OPTIONS.find(
    (option: any) => option.value === String(status)
  );
  return hit ? hit.label : status || "";
};

/** 审批动作中文名 */
const actionText = (action: any) =>
  APPROVAL_ACTION_TEXT[String(action)] || action || "";

/** 单据类型下拉：从编号规则里取 docType */
const loadDocTypes = async () => {
  try {
    const res = await getDocumentSequencePage({ page: 1, size: 200 });
    const data = (res && res.data) || {};
    const items = data.items || [];
    const seen: Record<string, boolean> = {};
    const options: any[] = [];
    items.forEach((item: any) => {
      if (!item.docType || seen[item.docType]) return;
      seen[item.docType] = true;
      options.push({
        label: item.prefix ? `${item.docType}（${item.prefix}）` : item.docType,
        value: item.docType,
      });
    });
    searchFields.value[0].options = options;
  } catch (error) {
    // 下拉拿不到就不显示，不影响主流程
  }
};

const fetchList = async () => {
  loading.value = true;
  try {
    const res = await getApprovalInstancePage({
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

/** 审批通过 / 驳回（填意见） */
const handleAction = async (row: any, action: string) => {
  const text = action === "approve" ? "通过" : "驳回";
  let comment = "";
  try {
    const result = await ElMessageBox.prompt(
      `确定要${text}单据「${row.docNo || row.title || ""}」吗？`,
      "提示",
      {
        type: action === "approve" ? "success" : "warning",
        inputPlaceholder: action === "reject" ? "请输入驳回原因（必填）" : "请输入审批意见（可选）",
        inputValidator: (value: any) =>
          action === "reject" && !value ? "驳回原因不能为空" : true,
      }
    );
    comment = result.value || "";
  } catch (error) {
    return;
  }
  try {
    await approvalInstanceAction(row.id, action, comment);
    ElMessage.success(`${text}成功`);
    fetchList();
  } catch (error) {
    // 错误提示已由 request 拦截器统一处理
  }
};

/** 审批记录 */
const recordsVisible = ref<boolean>(false);
const records = ref<any[]>([]);

const handleRecords = async (row: any) => {
  try {
    const res = await getApprovalInstanceRecords(row.id);
    records.value = (res && res.data) || [];
    recordsVisible.value = true;
  } catch (error) {
    // 错误提示已由 request 拦截器统一处理
  }
};

onMounted(() => {
  loadDocTypes();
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
}
</style>
