<template>
  <master-data-crud
    permission-prefix="masterdata:currency"
    :search-fields="searchFields"
    :columns="columns"
    :form-fields="formFields"
    :rules="rules"
    :api="api"
    export-name="币种管理"
    name-prop="currencyName"
    :initial-form="initialForm"
  />
</template>

<script setup lang="ts">
/**
 * ★ 主数据 —— 币种管理
 */
import MasterDataCrud from "../components/MasterDataCrud.vue";
import { STATUS_OPTIONS } from "@/views/system/constants";
import {
  createCurrency,
  deleteCurrency,
  getCurrencyPage,
  updateCurrency,
} from "@/api/masterdata";

defineOptions({
  name: "MasterdataCurrency",
});

const searchFields = [
  { prop: "search", label: "关键字", type: "input", placeholder: "编码/名称" },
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
  { prop: "currencyCode", label: "币种编码", minWidth: 130 },
  { prop: "currencyName", label: "币种名称", minWidth: 150 },
  { prop: "symbol", label: "符号", width: 100, align: "center" },
  {
    prop: "exchangeRate",
    label: "汇率",
    width: 130,
    align: "right",
    formatter: (row: any, value: any) =>
      value === undefined || value === null ? "" : Number(value).toFixed(6),
  },
  {
    prop: "status",
    label: "状态",
    width: 90,
    align: "center",
    render: "status",
    options: STATUS_OPTIONS,
  },
];

const formFields = [
  { prop: "currencyCode", label: "币种编码", type: "input" },
  { prop: "currencyName", label: "币种名称", type: "input" },
  { prop: "symbol", label: "符号", type: "input" },
  {
    prop: "exchangeRate",
    label: "汇率",
    type: "number",
    min: 0,
    max: 999999,
    precision: 6,
    step: 0.0001,
  },
  { prop: "status", label: "状态", type: "radio", options: STATUS_OPTIONS },
];

const rules = {
  currencyCode: [{ required: true, message: "请输入币种编码", trigger: "blur" }],
  currencyName: [{ required: true, message: "请输入币种名称", trigger: "blur" }],
};

const initialForm = {
  currencyCode: "",
  currencyName: "",
  symbol: "",
  exchangeRate: 1,
  status: "1",
};

const api = {
  page: getCurrencyPage,
  create: createCurrency,
  update: updateCurrency,
  remove: deleteCurrency,
};
</script>
