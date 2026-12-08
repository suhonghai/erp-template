/**
 * @description 消息提示工具函数
 * 提供统一的消息提示方法，兼容Vue 3
 */
import { ElMessage, ElNotification, ElMessageBox } from "element-plus";
import type { MessageType } from "element-plus";
import { messageDuration } from "@/config";

/** 消息组件的配置项 */
type MessageOptions = Record<string, any>;

/**
 * 消息提示
 * @param message 提示信息
 * @param type 消息类型（Element Plus 允许的 type 联合类型）
 * @param options 配置项
 */
export function baseMessage(
  message: string,
  type: MessageType = "info",
  options: MessageOptions = {}
) {
  if (message) {
    const defaultOptions = {
      message,
      type,
      duration: messageDuration,
    };
    return ElMessage({ ...defaultOptions, ...options });
  }
}

/**
 * 通知提示
 * @param title 标题
 * @param message 提示信息
 * @param options 配置项
 */
export function baseNotify(title: string, message: string, options: MessageOptions = {}) {
  ElNotification({
    title,
    message,
    type: "success",
    ...options,
  });
}

/**
 * 确认提示
 * @param content 内容
 * @param options 配置项
 */
export function baseConfirm(content: string, options: MessageOptions = {}) {
  const defaultOptions = {
    closeOnClickModal: false,
    closeOnPressEscape: false,
    ...options,
  };
  return ElMessageBox.confirm(content, "温馨提示", defaultOptions);
}

/**
 * 警告提示
 * @param content 内容
 * @param options 配置项
 */
export function baseAlert(content: string, options: MessageOptions = {}) {
  const defaultOptions = {
    closeOnClickModal: false,
    closeOnPressEscape: false,
    showClose: true,
    ...options,
  };
  return ElMessageBox.alert(content, "温馨提示", defaultOptions);
}
