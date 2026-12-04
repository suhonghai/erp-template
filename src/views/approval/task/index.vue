<template>
  <div class="erp-page">
    <!-- 列表 -->
    <el-card shadow="never" class="erp-page__card">
      <template #header>
        <div class="erp-page__toolbar">
          <div class="erp-page__toolbar-left">
            <span class="erp-page__tip">待我审批的单据</span>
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
        <!-- 操作列：审批 -->
        <template #action="{ row }">
          <el-button
            v-permissions="'approval:instance:approve'"
            type="success"
            link
            @click="handleAction(row, 'approve')"
          >
            通过
          </el-button>
          <el-button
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
  </div>
</template>

<script setup lang="ts">
/**
 * ★ 审批流 —— 我的待办
 *   后端 approval-tasks 直接返回当前用户待审批的任务，
 *   审批动作复用审批实例的 approve / reject 接口。
 */
import { onMounted, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { Refresh } from "@element-plus/icons-vue";
import CrudTable from "@/components/erp/CrudTable.vue";
import { approvalInstanceAction, getApprovalTaskPage } from "@/api/approval";

defineOptions({
  name: "ApprovalTask",
});

const columns = [
  { prop: "docType", label: "单据类型", width: 140 },
  { prop: "docNo", label: "单号", minWidth: 180 },
  { prop: "title", label: "标题", minWidth: 220, showOverflowTooltip: true },
  { prop: "nodeName", label: "当前节点", minWidth: 150 },
  { prop: "approverRole", label: "审批角色", minWidth: 140 },
  { prop: "submittedBy", label: "提交人", width: 130 },
  { prop: "submittedAt", label: "提交时间", minWidth: 180 },
];

const loading = ref<boolean>(false);
const list = ref<any[]>([]);
const total = ref<number>(0);
const page = ref<number>(1);
const size = ref<number>(10);

const fetchList = async () => {
  loading.value = true;
  try {
    const res = await getApprovalTaskPage({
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

const handleQuery = () => fetchList();

const handleRefresh = () => fetchList();

/** 审批通过 / 驳回（填意见） */
const handleAction = async (row: any, action: string) => {
  const text = action === "approve" ? "通过" : "驳回";
  let comment = "";
  try {
    const result = await ElMessageBox.prompt(
      `确定要${text}「${row.title || row.docNo || ""}」吗？`,
      "提示",
      {
        type: action === "approve" ? "success" : "warning",
        inputPlaceholder:
          action === "reject" ? "请输入驳回原因（必填）" : "请输入审批意见（可选）",
        inputValidator: (value: any) =>
          action === "reject" && !value ? "驳回原因不能为空" : true,
      }
    );
    comment = result.value || "";
  } catch (error) {
    return;
  }
  try {
    await approvalInstanceAction(row.instanceId, action, comment);
    ElMessage.success(`${text}成功`);
    fetchList();
  } catch (error) {
    // 错误提示已由 request 拦截器统一处理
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
  }

  &__toolbar-left {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  &__tip {
    color: #909399;
    font-size: 13px;
  }
}
</style>
