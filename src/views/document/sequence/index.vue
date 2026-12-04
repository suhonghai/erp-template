<template>
  <master-data-crud
    permission-prefix="document:sequence"
    create-permission="document:sequence:manage"
    update-permission="document:sequence:manage"
    delete-permission="document:sequence:manage"
    :search-fields="searchFields"
    :columns="columns"
    :form-fields="formFields"
    :rules="rules"
    :api="api"
    export-name="编号规则"
    name-prop="docType"
    :initial-form="initialForm"
  />
</template>

<script setup lang="ts">
/**
 * ★ 通用单据 —— 编号规则
 *   决定单号怎么生成：前缀 + 日期格式 + 流水长度 + 重置周期。
 */
import MasterDataCrud from "@/views/masterdata/components/MasterDataCrud.vue";
import {
  createDocumentSequence,
  deleteDocumentSequence,
  getDocumentSequencePage,
  updateDocumentSequence,
} from "@/api/document";
import { DATE_FORMAT_OPTIONS, RESET_CYCLE_OPTIONS } from "../constants";

defineOptions({
  name: "DocumentSequence",
});

/** 后端只支持分页查询，没有过滤条件 —— 查询区只保留查询/重置按钮 */
const searchFields: any[] = [];

const columns = [
  { prop: "index", label: "序号", render: "index", width: 70, align: "center" },
  { prop: "docType", label: "单据类型", minWidth: 140 },
  { prop: "prefix", label: "前缀", minWidth: 120 },
  {
    prop: "dateFormat",
    label: "日期格式",
    width: 150,
    align: "center",
    formatter: (row: any, value: any) => value || "不带日期",
  },
  { prop: "seqLength", label: "流水长度", width: 100, align: "center" },
  {
    prop: "resetCycle",
    label: "重置周期",
    width: 110,
    align: "center",
    render: "status",
    options: RESET_CYCLE_OPTIONS,
  },
  { prop: "currentSeq", label: "当前流水", width: 100, align: "center" },
  { prop: "createdAt", label: "创建时间", minWidth: 180 },
];

const formFields = [
  { prop: "docType", label: "单据类型", type: "input" },
  { prop: "prefix", label: "编号前缀", type: "input" },
  {
    prop: "dateFormat",
    label: "日期格式",
    type: "select",
    options: DATE_FORMAT_OPTIONS,
  },
  {
    prop: "seqLength",
    label: "流水长度",
    type: "number",
    min: 1,
    max: 12,
    precision: 0,
    step: 1,
  },
  {
    prop: "resetCycle",
    label: "重置周期",
    type: "select",
    options: RESET_CYCLE_OPTIONS,
  },
];

const rules = {
  docType: [{ required: true, message: "请输入单据类型", trigger: "blur" }],
  prefix: [{ required: true, message: "请输入编号前缀", trigger: "blur" }],
};

const initialForm = {
  docType: "",
  prefix: "",
  dateFormat: "yyyyMMdd",
  seqLength: 4,
  resetCycle: "DAY",
};

const api = {
  page: getDocumentSequencePage,
  create: createDocumentSequence,
  update: updateDocumentSequence,
  remove: deleteDocumentSequence,
};
</script>
