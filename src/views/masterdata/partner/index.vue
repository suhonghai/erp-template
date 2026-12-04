<template>
  <master-data-crud
    permission-prefix="masterdata:partner"
    :search-fields="searchFields"
    :columns="columns"
    :form-fields="formFields"
    :rules="rules"
    :api="api"
    export-name="客户供应商"
    name-prop="partnerName"
    :initial-form="initialForm"
  />
</template>

<script setup lang="ts">
/**
 * ★ 主数据 —— 客户 / 供应商
 *   客户与供应商合在一张表里，用 partnerType 区分：C = 客户，S = 供应商。
 */
import MasterDataCrud from "../components/MasterDataCrud.vue";
import { STATUS_OPTIONS } from "@/views/system/constants";
import {
  createPartner,
  deletePartner,
  getPartnerPage,
  updatePartner,
} from "@/api/masterdata";

defineOptions({
  name: "MasterdataPartner",
});

/** 类型：查询用（含「全部」），表单用（只能选客户/供应商） */
const PARTNER_TYPE_OPTIONS = [
  { label: "全部", value: "" },
  { label: "客户", value: "C", type: "success" },
  { label: "供应商", value: "S", type: "warning" },
];

const PARTNER_TYPE_FORM_OPTIONS = [
  { label: "客户", value: "C", type: "success" },
  { label: "供应商", value: "S", type: "warning" },
];

const searchFields = [
  { prop: "search", label: "关键字", type: "input", placeholder: "编码/名称" },
  {
    prop: "partnerType",
    label: "类型",
    type: "select",
    options: PARTNER_TYPE_OPTIONS,
    placeholder: "请选择类型",
  },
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
  { prop: "partnerCode", label: "编码", minWidth: 130 },
  { prop: "partnerName", label: "名称", minWidth: 160 },
  {
    prop: "partnerType",
    label: "类型",
    width: 100,
    align: "center",
    render: "status",
    options: PARTNER_TYPE_FORM_OPTIONS,
  },
  { prop: "contact", label: "联系人", minWidth: 110 },
  { prop: "phone", label: "电话", minWidth: 130 },
  { prop: "email", label: "邮箱", minWidth: 180, showOverflowTooltip: true },
  {
    prop: "creditLimit",
    label: "信用额度",
    width: 130,
    align: "right",
    formatter: (row: any, value: any) =>
      value === undefined || value === null ? "" : Number(value).toFixed(2),
  },
  {
    prop: "status",
    label: "状态",
    width: 90,
    align: "center",
    render: "status",
    options: STATUS_OPTIONS,
  },
  { prop: "remark", label: "备注", minWidth: 160, showOverflowTooltip: true },
];

const formFields = [
  { prop: "partnerCode", label: "客户编码", type: "input" },
  { prop: "partnerName", label: "客户名称", type: "input" },
  {
    prop: "partnerType",
    label: "客户类型",
    type: "radio",
    options: PARTNER_TYPE_FORM_OPTIONS,
  },
  { prop: "contact", label: "联系人", type: "input" },
  { prop: "phone", label: "联系电话", type: "input" },
  { prop: "email", label: "电子邮箱", type: "input" },
  { prop: "address", label: "地址", type: "input" },
  { prop: "taxNo", label: "税号", type: "input" },
  {
    prop: "creditLimit",
    label: "信用额度",
    type: "number",
    min: 0,
    max: 999999999999,
    precision: 2,
  },
  { prop: "status", label: "状态", type: "radio", options: STATUS_OPTIONS },
  { prop: "remark", label: "备注", type: "textarea" },
];

const rules = {
  partnerCode: [{ required: true, message: "请输入客户编码", trigger: "blur" }],
  partnerName: [{ required: true, message: "请输入客户名称", trigger: "blur" }],
  partnerType: [{ required: true, message: "请选择客户类型", trigger: "change" }],
};

const initialForm = {
  partnerCode: "",
  partnerName: "",
  partnerType: "C",
  contact: "",
  phone: "",
  email: "",
  address: "",
  taxNo: "",
  creditLimit: 0,
  status: "1",
  remark: "",
};

const api = {
  page: getPartnerPage,
  create: createPartner,
  update: updatePartner,
  remove: deletePartner,
};
</script>
