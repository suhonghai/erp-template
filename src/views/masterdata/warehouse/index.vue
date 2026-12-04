<template>
  <master-data-crud
    permission-prefix="masterdata:warehouse"
    :search-fields="searchFields"
    :columns="columns"
    :form-fields="formFields"
    :rules="rules"
    :api="api"
    export-name="仓库管理"
    name-prop="warehouseName"
    :initial-form="initialForm"
  />
</template>

<script setup lang="ts">
/**
 * ★ 主数据 —— 仓库管理
 */
import MasterDataCrud from "../components/MasterDataCrud.vue";
import { STATUS_OPTIONS } from "@/views/system/constants";
import {
  createWarehouse,
  deleteWarehouse,
  getWarehousePage,
  updateWarehouse,
} from "@/api/masterdata";

defineOptions({
  name: "MasterdataWarehouse",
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
  { prop: "warehouseCode", label: "仓库编码", minWidth: 130 },
  { prop: "warehouseName", label: "仓库名称", minWidth: 160 },
  { prop: "manager", label: "负责人", minWidth: 110 },
  { prop: "phone", label: "联系电话", minWidth: 140 },
  { prop: "address", label: "地址", minWidth: 200, showOverflowTooltip: true },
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
  { prop: "warehouseCode", label: "仓库编码", type: "input" },
  { prop: "warehouseName", label: "仓库名称", type: "input" },
  { prop: "manager", label: "负责人", type: "input" },
  { prop: "phone", label: "联系电话", type: "input" },
  { prop: "address", label: "仓库地址", type: "input" },
  { prop: "status", label: "状态", type: "radio", options: STATUS_OPTIONS },
  { prop: "remark", label: "备注", type: "textarea" },
];

const rules = {
  warehouseCode: [
    { required: true, message: "请输入仓库编码", trigger: "blur" },
  ],
  warehouseName: [
    { required: true, message: "请输入仓库名称", trigger: "blur" },
  ],
};

const initialForm = {
  warehouseCode: "",
  warehouseName: "",
  address: "",
  manager: "",
  phone: "",
  status: "1",
  remark: "",
};

const api = {
  page: getWarehousePage,
  create: createWarehouse,
  update: updateWarehouse,
  remove: deleteWarehouse,
};
</script>
