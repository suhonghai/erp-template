<template>
  <div class="erp-ad">
    <el-carousel v-if="adList" :autoplay="true" :interval="3000" direction="vertical" height="30px" indicator-position="none">
      <el-carousel-item v-for="(item, index) in adList" :key="index">
        <el-tag type="warning">Ad</el-tag>
        <a :href="item.url" target="_blank">{{ item.title }}</a>
      </el-carousel-item>
    </el-carousel>
  </div>
</template>
<script>
  import { getList } from '@/api/ad'

  export default {
    name: 'ErpAd',
    data() {
      return {
        nodeEnv: process.env.NODE_ENV,
        adList: [],
      }
    },
    created() {
      this.fetchData()
    },
    methods: {
      async fetchData() {
        const { data } = await getList()
        this.adList = data
      },
    },
  }
</script>
<style lang="scss" scoped>
  .erp-ad {
    height: 30px;
    padding-right: $base-padding;
    padding-left: $base-padding;
    margin-bottom: -20px;
    line-height: 30px;
    cursor: pointer;

    a {
      color: #999;
    }
  }

  /*
   * ★ 手机端：广告条不显示。
   *
   *   这条 30px 的轮播广告在手机上既占位置又点不准（可点范围 30px < 44px），
   *   而且它是模板作者的推广位 —— ERP 交付物里本来就不该带（同一个道理，
   *   早前的 GitHub 角标也已经删掉了）。
   */
  @media (max-width: 767px) {
    .erp-ad {
      display: none;
    }
  }

  /*
   * ★ 平板（≤1023）：广告条留着，但**外层不再是可点区域** ——
   *   真正能点的是里面的 <a>；外层挂着 cursor:pointer 的话，
   *   整条 30px 高的横条会被当成「一个 30px 高的按钮」，手指按不准。
   */
  @media (min-width: 768px) and (max-width: 1023px) {
    .erp-ad {
      cursor: default;
    }
  }
</style>
