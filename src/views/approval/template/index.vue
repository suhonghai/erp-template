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
            <el-button
              v-permissions="'approval:template:manage'"
              type="primary"
              :icon="Plus"
              @click="handleCreate"
            >
              新增模板
            </el-button>
            <excel-export-button :columns="columns" :data="list" filename="流程模板" />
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
        @row-edit="handleEdit"
        @row-delete="handleDelete"
      >
        <!-- 操作列：查看节点链 -->
        <template #action="{ row }">
          <el-button type="primary" link @click="handleViewNodes(row)">节点</el-button>
          <el-button
            v-permissions="'approval:template:manage'"
            type="primary"
            link
            @click="handleEdit(row)"
          >
            编辑
          </el-button>
          <el-button
            v-permissions="'approval:template:manage'"
            type="danger"
            link
            @click="handleDelete(row)"
          >
            删除
          </el-button>
        </template>
      </crud-table>
    </el-card>

    <!-- 新增 / 编辑模板（含节点链） -->
    <el-dialog
      v-model="dialogVisible"
      :title="dialogTitle"
      width="900px"
      destroy-on-close
      @closed="handleDialogClosed"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
        <el-row :gutter="16">
          <el-col :span="8">
            <el-form-item label="模板编码" prop="code">
              <el-input v-model="form.code" placeholder="请输入模板编码" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="模板名称" prop="name">
              <el-input v-model="form.name" placeholder="请输入模板名称" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="单据类型" prop="docType">
              <el-input v-model="form.docType" placeholder="如 PURCHASE_ORDER" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="8">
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
          </el-col>
          <el-col :span="16">
            <el-form-item label="备注">
              <el-input v-model="form.remark" placeholder="请输入备注" />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>

      <div class="node-toolbar">
        <span class="node-toolbar__title">审批节点</span>
        <el-button type="primary" link :icon="Plus" @click="addNode">添加节点</el-button>
      </div>

      <el-table :data="form.nodes" border size="small">
        <el-table-column type="index" label="#" width="50" align="center" />
        <el-table-column label="节点名称" min-width="180">
          <template #default="scope">
            <el-input v-model="scope.row.nodeName" placeholder="请输入节点名称" />
          </template>
        </el-table-column>
        <el-table-column label="顺序" width="140">
          <template #default="scope">
            <el-input-number
              v-model="scope.row.nodeOrder"
              :min="1"
              :max="99"
              :precision="0"
              :step="1"
              controls-position="right"
              style="width: 100%"
            />
          </template>
        </el-table-column>
        <el-table-column label="审批角色" min-width="160">
          <template #default="scope">
            <el-input v-model="scope.row.approverRole" placeholder="如 MANAGER" />
          </template>
        </el-table-column>
        <el-table-column label="节点类型" width="140">
          <template #default="scope">
            <el-select v-model="scope.row.nodeType" style="width: 100%">
              <el-option
                v-for="option in NODE_TYPE_OPTIONS"
                :key="option.value"
                :label="option.label"
                :value="option.value"
              />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="80" align="center">
          <template #default="scope">
            <el-button type="danger" link @click="removeNode(scope.$index)">删除</el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="请添加审批节点" :image-size="60" />
        </template>
      </el-table>

      <template #footer>
        <el-button @click="dialogVisible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="handleSubmit">
          确 定
        </el-button>
      </template>
    </el-dialog>

    <!-- 只读查看节点链 -->
    <el-dialog v-model="nodesVisible" title="审批节点" width="640px">
      <el-table :data="viewNodes" border size="small">
        <el-table-column type="index" label="#" width="50" align="center" />
        <el-table-column prop="nodeOrder" label="顺序" width="80" align="center" />
        <el-table-column prop="nodeName" label="节点名称" min-width="160" />
        <el-table-column prop="approverRole" label="审批角色" min-width="140" />
        <el-table-column label="节点类型" width="110" align="center">
          <template #default="scope">
            {{
              (NODE_TYPE_OPTIONS.find((o: any) => o.value === scope.row.nodeType) || {})
                .label || scope.row.nodeType
            }}
          </template>
        </el-table-column>
      </el-table>
      <template #footer>
        <el-button @click="nodesVisible = false">关 闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
/**
 * ★ 审批流 —— 流程模板
 *   模板自带一整条审批节点链（新增/修改时整体覆盖）。
 */
import { onMounted, reactive, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { Plus, Refresh } from "@element-plus/icons-vue";
import CrudTable from "@/components/erp/CrudTable.vue";
import SearchForm from "@/components/erp/SearchForm.vue";
import ExcelExportButton from "@/components/erp/ExcelExportButton.vue";
import {
  createApprovalTemplate,
  deleteApprovalTemplate,
  getApprovalTemplateNodes,
  getApprovalTemplatePage,
  updateApprovalTemplate,
} from "@/api/approval";
import { STATUS_OPTIONS } from "@/views/system/constants";
import { NODE_TYPE_OPTIONS } from "../constants";

defineOptions({
  name: "ApprovalTemplate",
});

/** 审批节点 */
interface ApprovalNode {
  nodeName: string;
  nodeOrder: number;
  approverRole: string;
  nodeType: string;
}

const searchFields = [
  { prop: "docType", label: "单据类型", type: "input", placeholder: "请输入单据类型" },
  {
    prop: "status",
    label: "状态",
    type: "select",
    options: STATUS_OPTIONS,
    placeholder: "请选择状态",
  },
];

const columns = [
  { prop: "index", label: "序号", render: "index", width: 70, align: "center" },
  { prop: "code", label: "模板编码", minWidth: 150 },
  { prop: "name", label: "模板名称", minWidth: 170 },
  { prop: "docType", label: "单据类型", minWidth: 140 },
  { prop: "nodeCount", label: "节点数", width: 90, align: "center" },
  {
    prop: "status",
    label: "状态",
    width: 90,
    align: "center",
    render: "status",
    options: STATUS_OPTIONS,
  },
  { prop: "remark", label: "备注", minWidth: 180, showOverflowTooltip: true },
  { prop: "createdAt", label: "创建时间", minWidth: 180 },
];

const loading = ref<boolean>(false);
const submitting = ref<boolean>(false);
const list = ref<any[]>([]);
const total = ref<number>(0);
const page = ref<number>(1);
const size = ref<number>(10);
const query = ref<any>({});

const dialogVisible = ref<boolean>(false);
const dialogTitle = ref<string>("");
const formRef = ref<any>();
const form = reactive<any>({
  id: undefined,
  code: "",
  name: "",
  docType: "",
  status: "1",
  remark: "",
  nodes: [] as ApprovalNode[],
});

const rules = {
  code: [{ required: true, message: "请输入模板编码", trigger: "blur" }],
  name: [{ required: true, message: "请输入模板名称", trigger: "blur" }],
  docType: [{ required: true, message: "请输入单据类型", trigger: "blur" }],
};

const fetchList = async () => {
  loading.value = true;
  try {
    const res = await getApprovalTemplatePage({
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

const resetForm = () => {
  form.id = undefined;
  form.code = "";
  form.name = "";
  form.docType = "";
  form.status = "1";
  form.remark = "";
  form.nodes = [];
};

const createEmptyNode = (): ApprovalNode => ({
  nodeName: "",
  nodeOrder: form.nodes.length + 1,
  approverRole: "",
  nodeType: "APPROVAL",
});

const handleCreate = () => {
  resetForm();
  form.nodes = [createEmptyNode()];
  dialogTitle.value = "新增流程模板";
  dialogVisible.value = true;
};

const handleEdit = async (row: any) => {
  try {
    const res = await getApprovalTemplateNodes(row.id);
    const nodes = (res && res.data) || [];
    resetForm();
    form.id = row.id;
    form.code = row.code;
    form.name = row.name;
    form.docType = row.docType;
    form.status = String(row.status ?? "1");
    form.remark = row.remark || "";
    form.nodes = nodes.map((node: any) => ({
      nodeName: node.nodeName || "",
      nodeOrder: Number(node.nodeOrder ?? 1),
      approverRole: node.approverRole || "",
      nodeType: node.nodeType || "APPROVAL",
    }));
    dialogTitle.value = "编辑流程模板";
    dialogVisible.value = true;
  } catch (error) {
    // 错误提示已由 request 拦截器统一处理
  }
};

const handleDialogClosed = () => {
  if (formRef.value) formRef.value.clearValidate();
};

const addNode = () => {
  form.nodes.push(createEmptyNode());
};

const removeNode = (index: number) => {
  form.nodes.splice(index, 1);
};

const buildPayload = () => ({
  code: form.code,
  name: form.name,
  docType: form.docType,
  status: form.status,
  remark: form.remark,
  nodes: form.nodes.map((node: ApprovalNode, index: number) => ({
    nodeName: node.nodeName,
    nodeOrder: Number(node.nodeOrder ?? index + 1),
    approverRole: node.approverRole,
    nodeType: node.nodeType || "APPROVAL",
  })),
});

const handleSubmit = async () => {
  if (!formRef.value) return;
  await formRef.value.validate();
  if (!form.nodes.length) {
    ElMessage.warning("请至少添加一个审批节点");
    return;
  }
  const invalid = form.nodes.some((node: ApprovalNode) => !node.nodeName || !node.approverRole);
  if (invalid) {
    ElMessage.warning("每个节点都要填写节点名称和审批角色");
    return;
  }
  submitting.value = true;
  try {
    if (form.id) {
      await updateApprovalTemplate(form.id, buildPayload());
      ElMessage.success("修改成功");
    } else {
      await createApprovalTemplate(buildPayload());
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

const handleDelete = async (row: any) => {
  try {
    await ElMessageBox.confirm(
      `确定要删除流程模板「${row.name}」吗？`,
      "提示",
      { type: "warning" }
    );
    await deleteApprovalTemplate(row.id);
    ElMessage.success("删除成功");
    if (list.value.length === 1 && page.value > 1) page.value -= 1;
    fetchList();
  } catch (error) {
    // 用户取消
  }
};

/** 只读查看节点链 */
const nodesVisible = ref<boolean>(false);
const viewNodes = ref<any[]>([]);

const handleViewNodes = async (row: any) => {
  try {
    const res = await getApprovalTemplateNodes(row.id);
    viewNodes.value = (res && res.data) || [];
    nodesVisible.value = true;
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
}

.node-toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;

  &__title {
    font-weight: 600;
  }
}
</style>
