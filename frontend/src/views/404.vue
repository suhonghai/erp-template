<template>
  <div class="error-container">
    <div class="error-content">
      <el-row :gutter="0">
        <el-col :lg="12" :md="12" :sm="24" :xl="12" :xs="24">
          <div class="pic-error">
            <img
              alt="404"
              class="pic-error-parent"
              src="@/assets/error_images/404.png"
            />
            <img
              alt="404"
              class="pic-error-child left"
              src="@/assets/error_images/cloud.png"
            />
            <img
              alt="404"
              class="pic-error-child mid"
              src="@/assets/error_images/cloud.png"
            />
            <img
              alt="404"
              class="pic-error-child right"
              src="@/assets/error_images/cloud.png"
            />
          </div>
        </el-col>

        <el-col :lg="12" :md="12" :sm="24" :xl="12" :xs="24">
          <div class="bullshit">
            <div class="bullshit-oops">
              {{ oops }}
            </div>
            <div class="bullshit-headline">
              {{ headline }}
            </div>
            <div class="bullshit-info">
              {{ info }}
            </div>
            <a class="bullshit-return-home" href="#/index"
              >{{ jumpTime }}s&nbsp;{{ btn }}</a
            >
          </div>
        </el-col>
      </el-row>
    </div>
  </div>
</template>

<script>
import { useTabsBarStore } from "@/stores/tabsBar";

export default {
  name: "Page404",
  setup() {
    // ★ Vuex 已移除，多标签页状态改由 Pinia 提供
    return { tabsBarStore: useTabsBarStore() };
  },
  data() {
    return {
      jumpTime: 5,
      oops: "抱歉!",
      headline: "当前页面不存在...",
      info: "请检查您输入的网址是否正确，或点击下面的按钮返回首页。",
      btn: "返回首页",
      timer: 0,
    };
  },
  mounted() {
    this.timeChange();
  },
  beforeUnmount() {
    clearInterval(this.timer);
  },
  methods: {
    timeChange() {
      this.timer = setInterval(() => {
        if (this.jumpTime) {
          this.jumpTime--;
        } else {
          this.$router.push({ path: "/" });
          this.tabsBarStore.delOthersRoutes({ path: "/" });
          clearInterval(this.timer);
        }
      }, 1000);
    },
  },
};
</script>

<style lang="scss" scoped>
.error-container {
  position: absolute;
  top: 40%;
  left: 50%;
  transform: translate(-50%, -50%);

  .error-content {
    .pic-error {
      position: relative;
      float: left;
      /* 原来靠 el-row 的 gutter(20) 撑出间距，改成 gutter=0 后自己补回来 */
      padding-right: 20px;
      box-sizing: border-box;
      /*
       * ★ 原来是 120% —— 那是为了给飘动的云朵留位置，
       *   但它会让这一列比容器宽 20%，内容溢出（探针报 trunc）。
       *   云朵的动画终点最右到 362px，100% 宽度足够放下，
       *   而且 .pic-error 自身 overflow:hidden 会裁掉超出部分。
       */
      width: 100%;
      overflow: hidden;

      &-parent {
        width: 100%;
      }

      &-child {
        position: absolute;

        &.left {
          top: 17px;
          left: 220px;
          width: 80px;
          opacity: 0;
          animation-name: cloudLeft;
          animation-duration: 2s;
          animation-timing-function: linear;
          animation-delay: 1s;
          animation-fill-mode: forwards;
        }

        &.mid {
          top: 10px;
          left: 420px;
          width: 46px;
          opacity: 0;
          animation-name: cloudMid;
          animation-duration: 2s;
          animation-timing-function: linear;
          animation-delay: 1.2s;
          animation-fill-mode: forwards;
        }

        &.right {
          top: 100px;
          left: 500px;
          width: 62px;
          opacity: 0;
          animation-name: cloudRight;
          animation-duration: 2s;
          animation-timing-function: linear;
          animation-delay: 1s;
          animation-fill-mode: forwards;
        }

        @keyframes cloudLeft {
          0% {
            top: 17px;
            left: 220px;
            opacity: 0;
          }

          20% {
            top: 33px;
            left: 188px;
            opacity: 1;
          }

          80% {
            top: 81px;
            left: 92px;
            opacity: 1;
          }

          100% {
            top: 97px;
            left: 60px;
            opacity: 0;
          }
        }

        @keyframes cloudMid {
          0% {
            top: 10px;
            left: 420px;
            opacity: 0;
          }

          20% {
            top: 40px;
            left: 360px;
            opacity: 1;
          }

          70% {
            top: 130px;
            left: 180px;
            opacity: 1;
          }

          100% {
            top: 160px;
            left: 120px;
            opacity: 0;
          }
        }

        @keyframes cloudRight {
          0% {
            top: 100px;
            left: 500px;
            opacity: 0;
          }

          20% {
            top: 120px;
            left: 460px;
            opacity: 1;
          }

          80% {
            top: 180px;
            left: 340px;
            opacity: 1;
          }

          100% {
            top: 200px;
            left: 300px;
            opacity: 0;
          }
        }
      }
    }

    .bullshit {
      position: relative;
      float: left;
      width: 300px;
      padding: 30px 0;
      overflow: hidden;

      &-oops {
        margin-bottom: 20px;
        font-size: 32px;
        font-weight: bold;
        line-height: 40px;
        color: $base-color-blue;
        opacity: 0;
        animation-name: slideUp;
        animation-duration: 0.5s;
        animation-fill-mode: forwards;
      }

      &-headline {
        margin-bottom: 10px;
        font-size: 20px;
        font-weight: bold;
        line-height: 24px;
        color: #222;
        opacity: 0;
        animation-name: slideUp;
        animation-duration: 0.5s;
        animation-delay: 0.1s;
        animation-fill-mode: forwards;
      }

      &-info {
        margin-bottom: 30px;
        font-size: 13px;
        line-height: 21px;
        color: $base-color-gray;
        opacity: 0;
        animation-name: slideUp;
        animation-duration: 0.5s;
        animation-delay: 0.2s;
        animation-fill-mode: forwards;
      }

      &-return-home {
        display: block;
        float: left;
        width: 110px;
        height: 36px;
        font-size: 14px;
        line-height: 36px;
        color: #fff;
        text-align: center;
        cursor: pointer;
        background: $base-color-blue;
        border-radius: 100px;
        opacity: 0;
        animation-name: slideUp;
        animation-duration: 0.5s;
        animation-delay: 0.3s;
        animation-fill-mode: forwards;
      }

      @keyframes slideUp {
        0% {
          opacity: 0;
          transform: translateY(60px);
        }

        100% {
          opacity: 1;
          transform: translateY(0);
        }
      }
    }
  }
}

/*
 * ★ 窄屏适配
 *   .pic-error 原本是 `width: 120%`（为了盖住飘动的云朵），
 *   在 390px 视口下会把页面撑出 8px 横向滚动。
 *   同时 .error-container 是 absolute + translate 居中的，
 *   窄屏下内容一高就会被顶出视口。
 */
@media screen and (max-width: 768px) {
  .error-container {
    position: static;
    top: auto;
    left: auto;
    transform: none;
    width: 100%;
    padding: 32px 16px;
    box-sizing: border-box;
    /* el-row 的 gutter 用负 margin（-10px）撑开，会让内容左右各出血 10px；
       这里裁掉，避免内容比容器宽（探针报 trunc）。 */
    overflow: hidden;

    /*
     * ★ 必须嵌在 .error-container 里面：
     *   原规则编译出来是 `.error-container .error-content .pic-error`（4 级），
     *   如果这里写成顶层的 `.error-content .pic-error`（3 级），
     *   特异性不够，压不住原来的 `width: 120%`。
     */
    .error-content {
      .pic-error {
        float: none;
        padding-right: 0;
        margin-bottom: 12px;
      }

      .bullshit {
        float: none;
        width: 100%;
        padding: 0;
        text-align: center;

        /*
         * ★ 「抱歉!」用 32px 字 + 40px 行高时，字的下半截会被行盒裁掉
         *   （检查脚本报「文字下面被裁掉」）。行高放到 1.4 就不会了。
         */
        &-oops {
          line-height: 1.4;
        }

        /* 返回首页按钮：手机上要 ≥44px 高，手指点得准 */
        &-return-home {
          float: none;
          display: inline-block;
          height: 44px;
          line-height: 44px;
        }
      }
    }
  }
}
</style>
