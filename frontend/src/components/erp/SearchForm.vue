<template>
  <el-form class="search-form" :inline="inline" @submit.prevent>
    <el-form-item
      v-for="field in fields"
      :key="field.prop"
      class="search-form__field"
      :label="field.label"
    >
      <el-input
        v-if="!field.type || field.type === 'input'"
        :model-value="form[field.prop]"
        :placeholder="field.placeholder || `请输入${field.label}`"
        clearable
        @update:model-value="setValue(field.prop, $event)"
      />
      <el-select
        v-else-if="field.type === 'select'"
        :model-value="form[field.prop]"
        :placeholder="field.placeholder || `请选择${field.label}`"
        clearable
        filterable
        @update:model-value="setValue(field.prop, $event)"
      >
        <el-option
          v-for="option in normalizeOptions(field.options)"
          :key="option.value"
          :label="option.label"
          :value="option.value"
        />
      </el-select>
      <el-date-picker
        v-else-if="field.type === 'date'"
        :model-value="form[field.prop]"
        type="date"
        value-format="YYYY-MM-DD"
        :placeholder="field.placeholder || `请选择${field.label}`"
        clearable
        @update:model-value="setValue(field.prop, $event)"
      />
      <el-date-picker
        v-else-if="field.type === 'daterange'"
        :model-value="form[field.prop]"
        type="daterange"
        value-format="YYYY-MM-DD"
        range-separator="至"
        start-placeholder="开始日期"
        end-placeholder="结束日期"
        clearable
        @update:model-value="setValue(field.prop, $event)"
      />
      <tree-select
        v-else-if="field.type === 'tree'"
        :model-value="form[field.prop]"
        :data="field.data || []"
        :placeholder="field.placeholder || `请选择${field.label}`"
        @update:model-value="setValue(field.prop, $event)"
      />
    </el-form-item>

    <el-form-item class="search-form__actions">
      <el-button
        type="primary"
        class="motion-pressable"
        :loading="loading"
        @click="emit('search')"
      >
        查询
      </el-button>
      <el-button class="motion-pressable" @click="handleReset">重置</el-button>
    </el-form-item>
  </el-form>
</template>

<script setup lang="ts">
/**
 * ★ ERP 通用查询区组件
 *   纯表单组件，不自带取数逻辑 —— 查询条件由父页面通过 v-model 持有。
 *   fields: [{ prop, label, type, options, placeholder }]
 *   type 支持 input / select / date / daterange / tree
 */
import { reactive, watch, type PropType } from "vue";
import TreeSelect from "./TreeSelect.vue";
import type { SearchField, SearchFieldOption } from "./types";

defineOptions({
  name: "SearchForm",
});

const props = defineProps({
  /** 字段定义 */
  fields: {
    type: Array as PropType<SearchField[]>,
    default: () => [],
  },
  /** 查询条件（v-model） */
  modelValue: {
    type: Object,
    default: () => ({}),
  },
  /** 是否行内表单 */
  inline: {
    type: Boolean,
    default: true,
  },
  /** 查询按钮 loading */
  loading: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(["update:modelValue", "search", "reset"]);

const form = reactive<any>({});

/** 把外部查询条件同步进本地表单 */
const syncFromProps = (value: any) => {
  Object.keys(form).forEach((key: any) => delete form[key]);
  Object.assign(form, value || {});
};

watch(() => props.modelValue, syncFromProps, { immediate: true, deep: true });

/** 统一兼容 [{label,value}] 与 ['a','b'] 两种 options 写法 */
const normalizeOptions = (options: SearchField["options"]): SearchFieldOption[] => {
  if (!Array.isArray(options)) return [];
  return options.map((option) =>
    option !== null && typeof option === "object"
      ? option
      : { label: String(option), value: option }
  );
};

const setValue = (prop: string, value: any) => {
  form[prop] = value;
  emit("update:modelValue", { ...form });
};

const handleReset = () => {
  Object.keys(form).forEach((key: any) => delete form[key]);
  emit("update:modelValue", {});
  emit("reset");
};
</script>

<style lang="scss" scoped>
.search-form {
  /*
   * ★ 查询条件逐项进入（错峰 20ms，最多 8 项）。
   *   查询区是页面里最先被看到的东西 —— 逐项浮现能让用户注意到
   *   「这里有几个筛选项」，但幅度必须小（4px），不能像营销页那样飞进来。
   */
  .el-form-item {
    margin-bottom: 0;
    animation: motion-rise-in var(--motion-duration-base) var(--motion-ease-entrance) backwards;
  }

  @for $i from 1 through 8 {
    .el-form-item:nth-child(#{$i}) {
      animation-delay: #{($i - 1) * 20}ms;
    }
  }

  &__actions {
    margin-left: 8px;
  }
}

/*
 * ★ 窄屏查询表单：一行一个表单项
 *
 *   `el-form` 的 inline 模式是「行内表单」：.el-form-item 是 inline-flex，
 *   窄屏下两个表单项会并排、控件被压扁成一团。
 *
 *   这里在 ≤768px 时把每个表单项拉成整行：
 *   .el-form--inline 本身就是 `display:flex; flex-wrap:wrap`，
 *   表单项作为 flex item 已经是块级的 —— 只要 `width:100%` + 去掉
 *   `margin-right`，就会自然地一行一个。
 *
 *   ★ 用 :deep() 的原因：.el-form-item__content / .el-form-item__label
 *     是 ElFormItem 的**内部**元素，拿不到本组件的 scope id，
 *     不加 :deep() 匹配不到（.el-input 是 ElInput 的根元素，可以直接命中）。
 */
@media screen and (max-width: 768px) {
  .search-form {
    /*
     * ★ 窄屏改成「标签在上、控件在下」的垂直堆叠。
     *   之前是「标签在左 + 控件拉满整行」—— 比例失调、视觉空旷。
     *
     *   ★ .el-form-item__label / .el-form-item__content 是 ElFormItem 的
     *     **内部**元素，拿不到本组件的 scope id —— 必须用 :deep()。
     */
    .el-form-item {
      display: block;
      width: 100%;
      margin-right: 0;
      /*
       * ★ 必须补回垂直间距 —— 基础样式里是 `margin-bottom: 0`
       *   （inline 布局时一行挤在一起，不需要间距）。
       *   切成「标签在上、控件在下」的堆叠后，项与项之间零间距，
       *   按钮组会紧贴在最后一个输入框下面，看起来像它的附属物。
       */
      margin-bottom: 14px;
    }

    :deep(.el-form-item__label) {
      width: auto !important;
      display: block;
      text-align: left;
      margin-bottom: 4px;
      padding-right: 0;
    }

    :deep(.el-form-item__content) {
      margin-left: 0 !important;
      min-width: 0;
    }

    :deep(.el-input),
    :deep(.el-select),
    :deep(.el-date-editor) {
      width: 100%;
    }

    &__actions {
      margin-left: 0;
      // ★ 按钮组与「查询条件」拉开距离。
      //   之前用 border-top 分隔，但 .el-form-item 是行内块 ——
      //   线只画了按钮组那么宽，右侧拖出一截孤零零的线，反而更难看。
      //   ★ 相邻 margin 会折叠（取较大值），所以这里必须 > 上一项的 14px，
      //   否则折叠后还是 14px，跟普通项间距一样、层次没拉开。
      margin-top: 20px;
    }
  }
}

/*
 * ★ 中等宽度（769~1200）：控件不许无限拉长
 *   窄屏媒体查询只覆盖 ≤768；一旦超过 768 就回到 inline 布局，
 *   控件会占满「标签以外的全部空间」—— 容器越宽越空旷
 *   （用户截图里「输入框一路拉到 1000+px」就是这个）。
 *   这里给控件一个上限，宽度稳定在 240~320px，不随容器无限增长。
 */
@media screen and (min-width: 769px) and (max-width: 1200px) {
  .search-form {
    :deep(.el-form-item__content) {
      max-width: 320px;
    }
  }
}
</style>
