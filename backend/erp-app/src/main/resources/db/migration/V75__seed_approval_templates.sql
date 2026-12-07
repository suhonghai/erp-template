-- ★ 预置一个审批流模板，让「审批流」三个页面开箱有数据可看
--
-- 为什么预置模板而不是预置审批实例：模板是**配置**，实例是**业务数据**。
-- 预置模板不会污染业务表，但能让使用者一进来就看到「流程模板 → 提交 → 待办 → 审批」
-- 这条链路长什么样，再照着改成自己的流程。
--
-- 节点用超级管理员角色审批：模板自带的 admin 账号即可直接走通全流程。
-- 实际项目里应改成业务主管角色（如 DEPT_MANAGER），或在「流程模板」页里改。

INSERT INTO sys_approval_template (code, name, doc_type, status, remark) VALUES
    ('TPL-SALES-ORDER', '销售订单审批', 'SALES_ORDER', '1', '模板内置示例：提交后由超级管理员审批'),
    ('TPL-PURCHASE-ORDER', '采购订单审批', 'PURCHASE_ORDER', '1', '模板内置示例：提交后由超级管理员审批')
ON CONFLICT (code) DO NOTHING;

INSERT INTO sys_approval_node (template_id, node_name, node_order, approver_role, node_type)
SELECT t.id, '主管审批', 1, 'SUPER_ADMIN', 'APPROVAL'
FROM sys_approval_template t
WHERE t.code = 'TPL-SALES-ORDER'
  AND NOT EXISTS (
      SELECT 1 FROM sys_approval_node n WHERE n.template_id = t.id AND n.node_order = 1
  );

INSERT INTO sys_approval_node (template_id, node_name, node_order, approver_role, node_type)
SELECT t.id, '主管审批', 1, 'SUPER_ADMIN', 'APPROVAL'
FROM sys_approval_template t
WHERE t.code = 'TPL-PURCHASE-ORDER'
  AND NOT EXISTS (
      SELECT 1 FROM sys_approval_node n WHERE n.template_id = t.id AND n.node_order = 1
  );
