<template>
  <master-data-crud
    permission-prefix="masterdata:item"
    :search-fields="searchFields"
    :columns="columns"
    :form-fields="formFields"
    :rules="rules"
    :api="api"
    export-name="商品管理"
    name-prop="itemName"
    :initial-form="initialForm"
  />
</template>

<script setup lang="ts">
/**
 * ★ 主数据 —— 商品管理
 *   单位下拉来自 /v1/admin/md/units/options（远程接口，不写死数组）。
 */
import MasterDataCrud from "../components/MasterDataCrud.vue";
import { STATUS_OPTIONS } from "@/views/system/constants";
import {
  createItem,
  deleteItem,
  getItemPage,
  getUnitOptions,
  updateItem,
} from "@/api/masterdata";

defineOptions({
  name: "MasterdataItem",
});

const searchFields = [
  { prop: "search", label: "关键字", type: "input", placeholder: "编码/名称" },
  { prop: "category", label: "类别", type: "input", placeholder: "请输入类别" },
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
  { prop: "itemCode", label: "商品编码", minWidth: 130 },
  { prop: "itemName", label: "商品名称", minWidth: 160 },
  { prop: "category", label: "类别", width: 110, align: "center" },
  { prop: "unit", label: "单位", width: 90, align: "center" },
  { prop: "spec", label: "规格", minWidth: 140, showOverflowTooltip: true },
  {
    prop: "price",
    label: "单价",
    width: 120,
    align: "right",
    formatter: (row: any, value: any) =>
      value === undefined || value === null ? "" : Number(value).toFixed(2),
  },
  {
    prop: "taxRate",
    label: "税率",
    width: 100,
    align: "right",
    formatter: (row: any, value: any) =>
      value === undefined || value === null ? "" : Number(value).toFixed(4),
  },
  { prop: "barcode", label: "条码", minWidth: 140 },
  {
    prop: "status",
    label: "状态",
    width: 90,
    align: "center",
    render: "status",
    options: STATUS_OPTIONS,
  },
];

/** 单位下拉：远程 /options 接口，值取单位名称（后端 item.unit 是字符串） */
const loadUnitOptions = async () => {
  const res = await getUnitOptions();
  const data = (res && res.data) || [];
  return data.map((unit: any) => ({
    label: `${unit.unitName}（${unit.unitCode}）`,
    value: unit.unitName,
  }));
};

const formFields = [
  { prop: "itemCode", label: "商品编码", type: "input" },
  { prop: "itemName", label: "商品名称", type: "input" },
  { prop: "category", label: "商品类别", type: "input" },
  {
    prop: "unit",
    label: "计量单位",
    type: "select",
    optionsLoader: loadUnitOptions,
    allowCreate: true,
    placeholder: "请选择计量单位",
  },
  { prop: "spec", label: "规格型号", type: "input" },
  { prop: "price", label: "单价", type: "number", min: 0, precision: 2 },
  { prop: "taxRate", label: "税率", type: "number", min: 0, max: 1, precision: 4, step: 0.01 },
  { prop: "barcode", label: "条形码", type: "input" },
  { prop: "status", label: "状态", type: "radio", options: STATUS_OPTIONS },
  { prop: "remark", label: "备注", type: "textarea" },
];

const rules = {
  itemCode: [{ required: true, message: "请输入商品编码", trigger: "blur" }],
  itemName: [{ required: true, message: "请输入商品名称", trigger: "blur" }],
};

const initialForm = {
  itemCode: "",
  itemName: "",
  category: "",
  unit: "",
  spec: "",
  price: 0,
  taxRate: 0,
  barcode: "",
  status: "1",
  remark: "",
};

const api = {
  page: getItemPage,
  create: createItem,
  update: updateItem,
  remove: deleteItem,
};
</script>
