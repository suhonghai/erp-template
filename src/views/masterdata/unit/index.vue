<template>
  <master-data-crud
    permission-prefix="masterdata:unit"
    :search-fields="searchFields"
    :columns="columns"
    :form-fields="formFields"
    :rules="rules"
    :api="api"
    export-name="计量单位"
    name-prop="unitName"
    :initial-form="initialForm"
  />
</template>

<script setup lang="ts">
/**
 * ★ 主数据 —— 计量单位
 */
import MasterDataCrud from "../components/MasterDataCrud.vue";
import { STATUS_OPTIONS } from "@/views/system/constants";
import {
  createUnit,
  deleteUnit,
  getUnitPage,
  updateUnit,
} from "@/api/masterdata";

defineOptions({
  name: "MasterdataUnit",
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
  { prop: "unitCode", label: "单位编码", minWidth: 140 },
  { prop: "unitName", label: "单位名称", minWidth: 160 },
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
  { prop: "unitCode", label: "单位编码", type: "input" },
  { prop: "unitName", label: "单位名称", type: "input" },
  { prop: "status", label: "状态", type: "radio", options: STATUS_OPTIONS },
];

const rules = {
  unitCode: [{ required: true, message: "请输入单位编码", trigger: "blur" }],
  unitName: [{ required: true, message: "请输入单位名称", trigger: "blur" }],
};

const initialForm = {
  unitCode: "",
  unitName: "",
  status: "1",
};

const api = {
  page: getUnitPage,
  create: createUnit,
  update: updateUnit,
  remove: deleteUnit,
};
</script>
