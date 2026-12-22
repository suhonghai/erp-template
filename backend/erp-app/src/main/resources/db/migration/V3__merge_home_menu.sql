-- V3：把「首页」从「目录(M) + 子菜单(C)」合并成单个顶级菜单(C)
--
-- 背景：
--   V2 种子里首页拆成了两条同名记录：
--     id=1  首页  M  path='/'        component='Layout'
--     id=2  首页  C  path='/index'    component='index/index'  (parent_id=1)
--   分配菜单树里会显示父子两个「首页」。
--
-- 合并方式：
--   保留 id=1 作为首页页面本身（顶级 C 菜单，和个人中心 id=111 同款结构），
--   删掉 id=2；原先单独授给 id=2 的角色，把授权迁移到 id=1 上。

-- 1) 角色授权迁移：有 id=2 而没有 id=1 的角色，补上 id=1
INSERT INTO public.sys_role_menu (role_id, menu_id)
SELECT DISTINCT rm.role_id, 1
FROM public.sys_role_menu rm
WHERE rm.menu_id = 2
  AND NOT EXISTS (
    SELECT 1
    FROM public.sys_role_menu existing
    WHERE existing.role_id = rm.role_id
      AND existing.menu_id = 1
  );

-- 2) 清理 id=2 的授权与菜单记录
DELETE FROM public.sys_role_menu WHERE menu_id = 2;
DELETE FROM public.sys_menu WHERE id = 2;

-- 3) id=1 从目录改成真正的首页页面
UPDATE public.sys_menu
SET parent_id = NULL,
    menu_name = '首页',
    menu_type = 'C',
    path = '/index',
    component = 'index/index',
    icon = 'home',
    order_num = 1,
    visible = true,
    status = '1',
    updated_at = CURRENT_TIMESTAMP
WHERE id = 1;
