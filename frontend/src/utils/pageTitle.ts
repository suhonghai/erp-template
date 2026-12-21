import { title } from '@/config'

/**
 * @description 设置标题
 * @param pageTitle 页面标题
 * @returns 完整的页面标题
 */
export default function getPageTitle(pageTitle?: string): string {
  if (pageTitle) return `${pageTitle}-${title}`
  return `${title}`
}
