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
              v-permissions="'document:create'"
              type="primary"
              :icon="Plus"
              @click="handleCreate"
            >
              新增单据
            </el-button>
            <excel-export-button :columns="columns" :data="list" filename="单据列表" />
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
        <!-- 状态：优先显示后端返回的 statusText（中文） -->
        <template #col-status="{ row }">
          <el-tag :type="statusTagType(row.status)">{{ row.statusText || row.status }}</el-tag>
        </template>

        <!-- 操作列：按单据状态显示可用动作 -->
        <template #action="{ row }">
          <el-button type="primary" link @click="handleDetail(row)">详情</el-button>
          <el-button
            v-if="row.status === 'DRAFT'"
            v-permissions="'document:update'"
            type="primary"
            link
            @click="handleEdit(row)"
          >
            编辑
          </el-button>
          <el-button
            v-if="row.status === 'DRAFT'"
            v-permissions="'document:delete'"
            type="danger"
            link
            @click="handleDelete(row)"
          >
            删除
          </el-button>
          <el-button
            v-if="row.status === 'DRAFT'"
            v-permissions="'document:submit'"
            type="success"
            link
            @click="handleAction(row, 'submit')"
          >
            提交
          </el-button>
          <!-- ★ 单据 → 审批流：按单据类型选流程模板，发起审批实例 -->
          <el-button
            v-if="row.status === 'SUBMITTED'"
            v-permissions="'approval:instance:submit'"
            type="warning"
            link
            @click="openApproval(row)"
          >
            提交审批
          </el-button>
          <el-button
            v-if="row.status === 'SUBMITTED'"
            v-permissions="'document:approve'"
            type="warning"
            link
            @click="handleAction(row, 'start-review')"
          >
            开始审核
          </el-button>
          <el-button
            v-if="row.status === 'SUBMITTED' || row.status === 'APPROVING'"
            v-permissions="'document:approve'"
            type="success"
            link
            @click="handleAction(row, 'approve')"
          >
            通过
          </el-button>
          <el-button
            v-if="row.status === 'SUBMITTED' || row.status === 'APPROVING'"
            v-permissions="'document:reject'"
            type="danger"
            link
            @click="handleAction(row, 'reject')"
          >
            驳回
          </el-button>
          <el-button
            v-if="row.status === 'APPROVED'"
            v-permissions="'document:approve'"
            type="success"
            link
            @click="handleAction(row, 'effective')"
          >
            生效
          </el-button>
          <el-button
            v-if="row.status === 'APPROVED' || row.status === 'EFFECTIVE'"
            v-permissions="'document:void'"
            type="danger"
            link
            @click="handleAction(row, 'void')"
          >
            作废
          </el-button>
        </template>
      </crud-table>
    </el-card>

    <!-- 新增 / 编辑单据：单据头 + 明细行 -->
    <el-dialog
      v-model="dialogVisible"
      :title="dialogTitle"
      width="1100px"
      destroy-on-close
      @closed="handleDialogClosed"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
        <el-row :gutter="16">
          <el-col :span="8">
            <el-form-item label="单据类型" prop="docType">
              <el-select v-model="form.docType" placeholder="请选择单据类型" style="width: 100%">
                <el-option
                  v-for="option in docTypeOptions"
                  :key="option.value"
                  :label="option.label"
                  :value="option.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="单据日期" prop="docDate">
              <el-date-picker
                v-model="form.docDate"
                type="date"
                value-format="YYYY-MM-DD"
                placeholder="请选择单据日期"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="客户" prop="partnerId">
              <el-select v-model="form.partnerId" placeholder="请选择客户" filterable clearable style="width: 100%">
                <el-option
                  v-for="option in partnerOptions"
                  :key="option.value"
                  :label="option.label"
                  :value="option.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>

        <el-form-item label="备注">
          <el-input
            v-model="form.remark"
            type="textarea"
            :rows="2"
            placeholder="请输入备注"
          />
        </el-form-item>
      </el-form>

      <div class="line-toolbar">
        <span class="line-toolbar__title">明细行</span>
        <el-button type="primary" link :icon="Plus" @click="addLine">添加一行</el-button>
        <span class="line-toolbar__total">
          合计金额：{{ formatAmount(totalAmount) }} ｜ 税额：{{ formatAmount(totalTax) }}
        </span>
      </div>

      <el-table :data="form.items" border size="small" row-key="uid">
        <el-table-column type="index" label="#" width="50" align="center" />
        <el-table-column label="商品" min-width="220">
          <template #default="scope">
            <el-select
              v-model="scope.row.itemId"
              placeholder="请选择商品"
              filterable
              style="width: 100%"
              @change="handleItemChange(scope.row, $event)"
            >
              <el-option
                v-for="option in itemOptions"
                :key="option.value"
                :label="option.label"
                :value="option.value"
              />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="单位" width="90" align="center">
          <template #default="scope">
            <span>{{ scope.row.unit }}</span>
          </template>
        </el-table-column>
        <el-table-column label="数量" width="140">
          <template #default="scope">
            <el-input-number
              v-model="scope.row.qty"
              :min="0"
              :precision="3"
              :step="1"
              controls-position="right"
              style="width: 100%"
            />
          </template>
        </el-table-column>
        <el-table-column label="单价" width="140">
          <template #default="scope">
            <el-input-number
              v-model="scope.row.price"
              :min="0"
              :precision="2"
              :step="1"
              controls-position="right"
              style="width: 100%"
            />
          </template>
        </el-table-column>
        <el-table-column label="折扣" width="120">
          <template #default="scope">
            <el-input-number
              v-model="scope.row.discount"
              :min="0"
              :max="1"
              :precision="4"
              :step="0.01"
              controls-position="right"
              style="width: 100%"
            />
          </template>
        </el-table-column>
        <el-table-column label="税率" width="120">
          <template #default="scope">
            <el-input-number
              v-model="scope.row.taxRate"
              :min="0"
              :max="1"
              :precision="4"
              :step="0.01"
              controls-position="right"
              style="width: 100%"
            />
          </template>
        </el-table-column>
        <el-table-column label="行金额" width="130" align="right">
          <template #default="scope">
            <span>{{ formatAmount(calcLineAmount(scope.row.qty, scope.row.price, scope.row.discount)) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="备注" min-width="150">
          <template #default="scope">
            <el-input v-model="scope.row.remark" placeholder="请输入备注" />
          </template>
        </el-table-column>
        <el-table-column label="操作" width="80" align="center">
          <template #default="scope">
            <el-button type="danger" link @click="removeLine(scope.$index)">删除</el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="请添加明细行" :image-size="60" />
        </template>
      </el-table>

      <template #footer>
        <el-button @click="dialogVisible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="handleSubmit">
          确 定
        </el-button>
      </template>
    </el-dialog>

    <!-- 单据详情（明细 + 台账） -->
    <el-dialog v-model="detailVisible" title="单据详情" width="1000px">
      <el-descriptions :column="3" border size="small">
        <el-descriptions-item label="单号">{{ detail.docNo || "-" }}</el-descriptions-item>
        <el-descriptions-item label="单据类型">{{ detail.docType || "-" }}</el-descriptions-item>
        <el-descriptions-item label="单据日期">{{ detail.docDate || "-" }}</el-descriptions-item>
        <el-descriptions-item label="客户">{{ detail.partnerName || "-" }}</el-descriptions-item>
        <el-descriptions-item label="合计金额">{{ formatAmount(detail.totalAmount) }}</el-descriptions-item>
        <el-descriptions-item label="税额">{{ formatAmount(detail.taxAmount) }}</el-descriptions-item>
        <el-descriptions-item label="状态">
          <el-tag :type="statusTagType(detail.status)">{{ detail.statusText || detail.status }}</el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="创建人">{{ detail.createdBy || "-" }}</el-descriptions-item>
        <el-descriptions-item label="创建时间">{{ detail.createdAt || "-" }}</el-descriptions-item>
        <el-descriptions-item label="备注" :span="3">{{ detail.remark || "-" }}</el-descriptions-item>
      </el-descriptions>

      <el-divider content-position="left">明细行</el-divider>
      <el-table :data="detailItems" border size="small">
        <el-table-column type="index" label="#" width="50" align="center" />
        <el-table-column prop="lineNo" label="行号" width="70" align="center" />
        <el-table-column prop="itemCode" label="商品编码" min-width="120" />
        <el-table-column prop="itemName" label="商品名称" min-width="140" />
        <el-table-column prop="unit" label="单位" width="80" align="center" />
        <el-table-column prop="qty" label="数量" width="100" align="right" />
        <el-table-column prop="price" label="单价" width="110" align="right">
          <template #default="scope">{{ formatAmount(scope.row.price) }}</template>
        </el-table-column>
        <el-table-column prop="discount" label="折扣" width="90" align="right" />
        <el-table-column prop="taxRate" label="税率" width="90" align="right" />
        <el-table-column prop="amount" label="行金额" width="120" align="right">
          <template #default="scope">{{ formatAmount(scope.row.amount) }}</template>
        </el-table-column>
        <el-table-column prop="remark" label="备注" min-width="140" show-overflow-tooltip />
      </el-table>

      <el-divider content-position="left">台账</el-divider>
      <el-table :data="detailLogs" border size="small">
        <el-table-column prop="action" label="动作" width="130" />
        <el-table-column label="状态变化" min-width="180">
          <template #default="scope">
            {{ scope.row.fromStatus || "-" }} → {{ scope.row.toStatus || "-" }}
          </template>
        </el-table-column>
        <el-table-column prop="operatorName" label="操作人" width="130" />
        <el-table-column prop="remark" label="备注" min-width="160" show-overflow-tooltip />
        <el-table-column prop="operatedAt" label="操作时间" min-width="180" />
      </el-table>

      <template #footer>
        <el-button @click="detailVisible = false">关 闭</el-button>
      </template>
    </el-dialog>

    <!-- 提交审批：按单据类型挑流程模板 -->
    <el-dialog
      v-model="approvalVisible"
      title="提交审批"
      width="480px"
      destroy-on-close
    >
      <el-alert
        v-if="!approvalLoading && !approvalTemplates.length"
        :title="`「${approvalForm.docType}」还没有可用的流程模板`"
        type="warning"
        :closable="false"
        show-icon
        description="请先到「审批流 → 流程模板」里新建一个模板，docType 填同一个单据类型。"
      />
      <el-form v-else label-width="90px" v-loading="approvalLoading">
        <el-form-item label="单据">
          <span>{{ approvalForm.docNo }}</span>
        </el-form-item>
        <el-form-item label="流程模板">
          <el-select
            v-model="approvalForm.templateId"
            placeholder="请选择流程模板"
            style="width: 100%"
          >
            <el-option
              v-for="item in approvalTemplates"
              :key="item.id"
              :label="`${item.name}（${item.code}）`"
              :value="item.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="标题">
          <el-input v-model="approvalForm.title" placeholder="审批标题" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="approvalVisible = false">取 消</el-button>
        <el-button
          type="primary"
          :loading="approvalSubmitting"
          :disabled="!approvalForm.templateId"
          @click="submitApproval"
        >
          提交审批
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
/**
 * ★ 通用单据 —— 单据列表
 *
 *   单据头 + 明细行（可编辑表格）。
 *   ★ 行金额在前端实时算（qty × price × discount）只作预览，
 *     真正的金额以服务端返回的 totalAmount / taxAmount 为准。
 */
import { computed, onMounted, reactive, ref } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { Plus, Refresh } from "@element-plus/icons-vue";
import CrudTable from "@/components/erp/CrudTable.vue";
import SearchForm from "@/components/erp/SearchForm.vue";
import ExcelExportButton from "@/components/erp/ExcelExportButton.vue";
import {
  createDocument,
  deleteDocument,
  documentAction,
  getDocument,
  getDocumentItems,
  getDocumentLogs,
  getDocumentPage,
  getDocumentSequencePage,
  updateDocument,
} from "@/api/document";
import { getItemOptions, getPartnerOptions } from "@/api/masterdata";
import {
  createApprovalInstance,
  getApprovalTemplatePage,
} from "@/api/approval";
import { calcLineAmount, DOC_STATUS_OPTIONS, formatAmount } from "../constants";

defineOptions({
  name: "DocumentList",
});

/** 明细行 */
interface DocLine {
  uid: number;
  itemId?: number;
  itemCode?: string;
  itemName?: string;
  unit?: string;
  qty?: number;
  price?: number;
  taxRate?: number;
  discount?: number;
  remark?: string;
}

let uidSeed = 0;

const searchFields = ref<any[]>([
  { prop: "search", label: "关键字", type: "input", placeholder: "单号/客户" },
  {
    prop: "docType",
    label: "单据类型",
    type: "select",
    options: [],
    placeholder: "请选择单据类型",
  },
  {
    prop: "status",
    label: "状态",
    type: "select",
    options: DOC_STATUS_OPTIONS,
    placeholder: "请选择状态",
  },
]);

const columns = [
  { prop: "docNo", label: "单号", minWidth: 180 },
  { prop: "docType", label: "单据类型", width: 130 },
  { prop: "docDate", label: "日期", width: 120 },
  { prop: "partnerName", label: "客户", minWidth: 160 },
  {
    prop: "totalAmount",
    label: "合计金额",
    width: 130,
    align: "right",
    formatter: (row: any, value: any) => formatAmount(value),
  },
  {
    prop: "taxAmount",
    label: "税额",
    width: 120,
    align: "right",
    formatter: (row: any, value: any) => formatAmount(value),
  },
  {
    prop: "status",
    label: "状态",
    width: 110,
    align: "center",
    render: "status",
    options: DOC_STATUS_OPTIONS,
  },
  { prop: "remark", label: "备注", minWidth: 160, showOverflowTooltip: true },
];

const loading = ref<boolean>(false);
const submitting = ref<boolean>(false);
const list = ref<any[]>([]);
const total = ref<number>(0);
const page = ref<number>(1);
const size = ref<number>(10);
const query = ref<any>({});

/** 单据类型下拉（从编号规则里取 docType） */
const docTypeOptions = ref<any[]>([]);
/** 客户下拉 */
const partnerOptions = ref<any[]>([]);
/** 商品下拉 */
const itemOptions = ref<any[]>([]);

const dialogVisible = ref<boolean>(false);
const dialogTitle = ref<string>("");
const formRef = ref<any>();
const form = reactive<any>({
  id: undefined,
  docType: "",
  docDate: "",
  partnerId: undefined,
  partnerName: "",
  remark: "",
  items: [] as DocLine[],
});

const rules = {
  docType: [{ required: true, message: "请选择单据类型", trigger: "change" }],
  docDate: [{ required: true, message: "请选择单据日期", trigger: "change" }],
};

/** 状态标签颜色 */
const statusTagType = (status: any) => {
  const hit = DOC_STATUS_OPTIONS.find(
    (option: any) => option.value === String(status)
  );
  return hit ? hit.type : "info";
};

/** 前端预览合计（以服务端返回为准） */
const totalAmount = computed(() =>
  form.items.reduce(
    (sum: number, line: DocLine) =>
      sum + calcLineAmount(line.qty, line.price, line.discount),
    0
  )
);

const totalTax = computed(() =>
  form.items.reduce((sum: number, line: DocLine) => {
    const amount = calcLineAmount(line.qty, line.price, line.discount);
    const rate = Number(line.taxRate) || 0;
    return sum + Math.round(amount * rate * 100) / 100;
  }, 0)
);

/* ------------------------------------------------------------------ *
 *  下拉数据
 * ------------------------------------------------------------------ */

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
    docTypeOptions.value = options;
    searchFields.value[1].options = options;
  } catch (error) {
    docTypeOptions.value = [];
  }
};

const loadPartners = async () => {
  try {
    const res = await getPartnerOptions();
    const data = (res && res.data) || [];
    partnerOptions.value = data.map((item: any) => ({
      label: `${item.partnerName}（${item.partnerCode}）`,
      value: item.id,
      name: item.partnerName,
    }));
  } catch (error) {
    partnerOptions.value = [];
  }
};

const loadItems = async () => {
  try {
    const res = await getItemOptions();
    const data = (res && res.data) || [];
    itemOptions.value = data.map((item: any) => ({
      label: `${item.itemName}（${item.itemCode}）`,
      value: item.id,
      code: item.itemCode,
      name: item.itemName,
      unit: item.unit,
      price: item.price,
    }));
  } catch (error) {
    itemOptions.value = [];
  }
};

/* ------------------------------------------------------------------ *
 *  列表
 * ------------------------------------------------------------------ */

const fetchList = async () => {
  loading.value = true;
  try {
    const res = await getDocumentPage({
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

/* ------------------------------------------------------------------ *
 *  新增 / 编辑
 * ------------------------------------------------------------------ */

const createEmptyLine = (): DocLine => {
  uidSeed += 1;
  return {
    uid: uidSeed,
    itemId: undefined,
    itemCode: "",
    itemName: "",
    unit: "",
    qty: 1,
    price: 0,
    taxRate: 0,
    discount: 1,
    remark: "",
  };
};

const resetForm = () => {
  form.id = undefined;
  form.docType = "";
  form.docDate = "";
  form.partnerId = undefined;
  form.partnerName = "";
  form.remark = "";
  form.items = [createEmptyLine()];
};

const handleCreate = () => {
  resetForm();
  dialogTitle.value = "新增单据";
  dialogVisible.value = true;
};

const handleEdit = async (row: any) => {
  try {
    const [detailRes, itemsRes] = await Promise.all([
      getDocument(row.id),
      getDocumentItems(row.id),
    ]);
    const detail = (detailRes && detailRes.data) || {};
    const items = (itemsRes && itemsRes.data) || [];
    resetForm();
    form.id = row.id;
    form.docType = detail.docType || row.docType;
    form.docDate = detail.docDate || row.docDate;
    form.partnerId = detail.partnerId;
    form.partnerName = detail.partnerName || "";
    form.remark = detail.remark || "";
    form.items = (items.length ? items : [{}]).map((item: any) => {
      uidSeed += 1;
      return {
        uid: uidSeed,
        itemId: item.itemId,
        itemCode: item.itemCode || "",
        itemName: item.itemName || "",
        unit: item.unit || "",
        qty: Number(item.qty ?? 0),
        price: Number(item.price ?? 0),
        taxRate: Number(item.taxRate ?? 0),
        discount: Number(item.discount ?? 1),
        remark: item.remark || "",
      };
    });
    dialogTitle.value = `编辑单据 ${detail.docNo || ""}`;
    dialogVisible.value = true;
  } catch (error) {
    // 错误提示已由 request 拦截器统一处理
  }
};

const handleDialogClosed = () => {
  if (formRef.value) formRef.value.clearValidate();
};

const addLine = () => {
  form.items.push(createEmptyLine());
};

const removeLine = (index: number) => {
  form.items.splice(index, 1);
};

/** 选商品后带出编码 / 名称 / 单位 / 单价 */
const handleItemChange = (line: DocLine, value: any) => {
  const hit = itemOptions.value.find((option: any) => option.value === value);
  if (!hit) return;
  line.itemCode = hit.code;
  line.itemName = hit.name;
  line.unit = hit.unit || "";
  if (!line.price) line.price = Number(hit.price ?? 0);
};

/** 提交体：明细行按提交顺序编行号 */
const buildPayload = () => ({
  docType: form.docType,
  docDate: form.docDate,
  partnerId: form.partnerId ?? undefined,
  partnerName: form.partnerName || partnerNameOf(form.partnerId),
  remark: form.remark,
  items: form.items
    .filter((line: DocLine) => line.itemId)
    .map((line: DocLine, index: number) => ({
      lineNo: index + 1,
      itemId: line.itemId,
      itemCode: line.itemCode,
      itemName: line.itemName,
      unit: line.unit,
      qty: Number(line.qty ?? 0),
      price: Number(line.price ?? 0),
      taxRate: Number(line.taxRate ?? 0),
      discount: Number(line.discount ?? 1),
      remark: line.remark,
    })),
});

/** 由客户下拉反查客户名称 */
const partnerNameOf = (partnerId: any) => {
  const hit = partnerOptions.value.find((option: any) => option.value === partnerId);
  return hit ? hit.name : "";
};

const handleSubmit = async () => {
  if (!formRef.value) return;
  await formRef.value.validate();
  if (!form.items.filter((line: DocLine) => line.itemId).length) {
    ElMessage.warning("请至少添加一行商品明细");
    return;
  }
  submitting.value = true;
  try {
    if (form.id) {
      await updateDocument(form.id, buildPayload());
      ElMessage.success("修改成功");
    } else {
      await createDocument(buildPayload());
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

/* ------------------------------------------------------------------ *
 *  状态流转 / 删除
 * ------------------------------------------------------------------ */

const ACTION_TEXT: Record<string, string> = {
  submit: "提交",
  "start-review": "开始审核",
  approve: "通过",
  reject: "驳回",
  effective: "生效",
  void: "作废",
};

const handleAction = async (row: any, action: string) => {
  const text = ACTION_TEXT[action] || action;
  let remark = "";
  if (action === "reject" || action === "void") {
    try {
      const result = await ElMessageBox.prompt(
        `确定要${text}单据「${row.docNo}」吗？`,
        "提示",
        {
          type: "warning",
          inputPlaceholder: "请输入原因",
          inputValidator: (value: any) => (value ? true : "原因不能为空"),
        }
      );
      remark = result.value;
    } catch (error) {
      return;
    }
  } else {
    try {
      await ElMessageBox.confirm(`确定要${text}单据「${row.docNo}」吗？`, "提示", {
        type: "warning",
      });
    } catch (error) {
      return;
    }
  }
  try {
    await documentAction(row.id, action, remark);
    ElMessage.success(`${text}成功`);
    fetchList();
  } catch (error) {
    // 错误提示已由 request 拦截器统一处理
  }
};

const handleDelete = async (row: any) => {
  try {
    await ElMessageBox.confirm(
      `确定要删除单据「${row.docNo}」吗？`,
      "提示",
      { type: "warning" }
    );
    await deleteDocument(row.id);
    ElMessage.success("删除成功");
    if (list.value.length === 1 && page.value > 1) page.value -= 1;
    fetchList();
  } catch (error) {
    // 用户取消
  }
};

/* ------------------------------------------------------------------ *
 *  详情
 * ------------------------------------------------------------------ */

const detailVisible = ref<boolean>(false);
const detail = ref<any>({});
const detailItems = ref<any[]>([]);
const detailLogs = ref<any[]>([]);

/* ------------------------------------------------------------ 提交审批 */

const approvalVisible = ref<boolean>(false);
const approvalLoading = ref<boolean>(false);
const approvalSubmitting = ref<boolean>(false);
const approvalTemplates = ref<any[]>([]);
const approvalForm = reactive<any>({
  docId: undefined,
  docNo: "",
  docType: "",
  templateId: undefined,
  title: "",
});

/** 打开「提交审批」：只取同 docType 且启用的流程模板 */
const openApproval = async (row: any) => {
  approvalForm.docId = row.id;
  approvalForm.docNo = row.docNo;
  approvalForm.docType = row.docType;
  approvalForm.templateId = undefined;
  approvalForm.title = `${row.docType} ${row.docNo}`;
  approvalTemplates.value = [];
  approvalVisible.value = true;
  approvalLoading.value = true;
  try {
    const res: any = await getApprovalTemplatePage({ page: 1, size: 100 });
    const items = res?.data?.items || [];
    approvalTemplates.value = items.filter(
      (item: any) =>
        String(item.docType) === String(row.docType) &&
        String(item.status) === "1"
    );
    // 只有一个模板时直接选中，少点一次
    if (approvalTemplates.value.length === 1) {
      approvalForm.templateId = approvalTemplates.value[0].id;
    }
  } catch (error) {
    // 错误提示由 request 拦截器统一处理
  } finally {
    approvalLoading.value = false;
  }
};

const submitApproval = async () => {
  if (!approvalForm.templateId) return;
  approvalSubmitting.value = true;
  try {
    await createApprovalInstance({
      templateId: approvalForm.templateId,
      docType: approvalForm.docType,
      docId: approvalForm.docId,
      docNo: approvalForm.docNo,
      title: approvalForm.title,
    });
    ElMessage.success("已提交审批，可在「审批流 → 我的待办」里处理");
    approvalVisible.value = false;
    fetchList();
  } catch (error) {
    // 错误提示由 request 拦截器统一处理
  } finally {
    approvalSubmitting.value = false;
  }
};

const handleDetail = async (row: any) => {  try {
    const [detailRes, itemsRes, logsRes] = await Promise.all([
      getDocument(row.id),
      getDocumentItems(row.id),
      getDocumentLogs(row.id),
    ]);
    detail.value = (detailRes && detailRes.data) || row;
    detailItems.value = (itemsRes && itemsRes.data) || [];
    detailLogs.value = (logsRes && logsRes.data) || [];
    detailVisible.value = true;
  } catch (error) {
    // 错误提示已由 request 拦截器统一处理
  }
};

onMounted(() => {
  loadDocTypes();
  loadPartners();
  loadItems();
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

.line-toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;

  &__title {
    font-weight: 600;
  }

  &__total {
    margin-left: auto;
    color: #909399;
  }
}
</style>
