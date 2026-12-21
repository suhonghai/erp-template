-- ============================================================================
-- V2：种子数据 —— 模板开箱即用的最小集合
--
-- ★ 管理员账号**不在这里** —— 它由 BootstrapAdminInitializer 在首次启动时创建
--   （用户名/密码来自部署配置），并自动绑定 SUPER_ADMIN 角色与命名空间 OWNER。
--   如果这里预先插入管理员，bootstrap 就不会覆盖它，新部署会登不进去。
--
-- ★ 这些数据是「模板自带」的部分，不是业务数据：
--   菜单（侧边栏）、权限码（角色权限页可勾选项）、内置角色、
--   内置账号（local-admin / local-user / 系统内置账号）、全局命名空间。
-- ============================================================================

-- ============================================================================
-- 种子数据：菜单 / 权限 / 角色 / 角色授权 / 内置账号 / 命名空间
--
-- ★ 这份数据是「模板开箱即用」的最小集合：
--   · sys_menu        —— 侧边栏菜单（首页 / 系统管理 / 用户 / 角色 / 菜单 / 个人中心）
--   · permission      —— 权限码（角色权限页里可勾选的那些）
--   · role            —— 内置角色（SUPER_ADMIN / USER_ADMIN / AUDITOR / USER）
--   · role_permission —— 角色与权限码的对应关系
--   · user_account    —— 内置账号（local-admin / local-user / 系统内置账号）
--   · namespace       —— 全局命名空间 + 成员
--
-- ★ 管理员账号不在这里 —— 它由 BootstrapAdminInitializer 在首次启动时创建
--   （用户名/密码来自部署配置），并自动绑定 SUPER_ADMIN 角色与命名空间 OWNER。
--   所以这里**不能**预先插入管理员，否则 bootstrap 不会覆盖它，新部署就登不进去。
-- ============================================================================

-- Dumped from database version 16.16
-- Dumped by pg_dump version 16.16

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Data for Name: user_account; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.user_account (id, display_name, email, avatar_url, status, merged_to_user_id, created_at, updated_at, system_account) VALUES ('local-user', 'Local Developer', 'local-user@example.test', NULL, 'ACTIVE', NULL, '2026-12-04 02:14:58.454516+00', '2026-12-04 02:14:58.454516+00', false);
INSERT INTO public.user_account (id, display_name, email, avatar_url, status, merged_to_user_id, created_at, updated_at, system_account) VALUES ('local-admin', 'Local Admin', 'local-admin@example.test', NULL, 'ACTIVE', NULL, '2026-12-04 02:14:58.502041+00', '2026-12-04 02:14:58.502041+00', false);
INSERT INTO public.user_account (id, display_name, email, avatar_url, status, merged_to_user_id, created_at, updated_at, system_account) VALUES ('builtin-system-account', 'Built-in System Account', NULL, NULL, 'ACTIVE', NULL, '2026-12-03 08:07:45.651326+00', '2026-12-03 08:07:45.651326+00', true);

--
-- Data for Name: namespace; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.namespace (id, slug, display_name, type, description, avatar_url, status, created_by, created_at, updated_at) VALUES (1, 'global', 'Global', 'GLOBAL', 'Platform-level public namespace', NULL, 'ACTIVE', NULL, '2026-12-03 08:05:20.046315+00', '2026-12-03 08:05:20.046315+00');

--
-- Data for Name: namespace_member; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.namespace_member (id, namespace_id, user_id, role, created_at, updated_at) VALUES (4, 1, 'local-user', 'OWNER', '2026-12-04 02:14:58.631202+00', '2026-12-04 02:14:58.631202+00');
INSERT INTO public.namespace_member (id, namespace_id, user_id, role, created_at, updated_at) VALUES (5, 1, 'local-admin', 'OWNER', '2026-12-04 02:14:58.706885+00', '2026-12-04 02:14:58.706885+00');
INSERT INTO public.namespace_member (id, namespace_id, user_id, role, created_at, updated_at) VALUES (2, 1, 'builtin-system-account', 'OWNER', '2026-12-03 08:07:45.6626+00', '2026-12-03 08:07:45.6626+00');

--
-- Data for Name: permission; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.permission (id, code, name, group_code) VALUES (6, 'user:manage', '管理用户', 'user');
INSERT INTO public.permission (id, code, name, group_code) VALUES (7, 'user:approve', '审批用户准入', 'user');
INSERT INTO public.permission (id, code, name, group_code) VALUES (8, 'audit:read', '查看审计日志', 'audit');
INSERT INTO public.permission (id, code, name, group_code) VALUES (9, 'system:user:list', '用户查询', 'system');
INSERT INTO public.permission (id, code, name, group_code) VALUES (10, 'system:user:create', '用户新增', 'system');
INSERT INTO public.permission (id, code, name, group_code) VALUES (11, 'system:user:update', '用户修改', 'system');
INSERT INTO public.permission (id, code, name, group_code) VALUES (12, 'system:user:delete', '用户删除', 'system');
INSERT INTO public.permission (id, code, name, group_code) VALUES (13, 'system:user:reset-password', '重置密码', 'system');
INSERT INTO public.permission (id, code, name, group_code) VALUES (14, 'system:role:list', '角色查询', 'system');
INSERT INTO public.permission (id, code, name, group_code) VALUES (15, 'system:role:create', '角色新增', 'system');
INSERT INTO public.permission (id, code, name, group_code) VALUES (16, 'system:role:update', '角色修改', 'system');
INSERT INTO public.permission (id, code, name, group_code) VALUES (17, 'system:role:delete', '角色删除', 'system');
INSERT INTO public.permission (id, code, name, group_code) VALUES (18, 'system:role:assign-permission', '角色分配权限', 'system');
INSERT INTO public.permission (id, code, name, group_code) VALUES (19, 'system:permission:list', '权限查询', 'system');
INSERT INTO public.permission (id, code, name, group_code) VALUES (44, 'system:menu:list', '菜单查询', 'system');
INSERT INTO public.permission (id, code, name, group_code) VALUES (45, 'system:menu:create', '菜单新增', 'system');
INSERT INTO public.permission (id, code, name, group_code) VALUES (46, 'system:menu:update', '菜单修改', 'system');
INSERT INTO public.permission (id, code, name, group_code) VALUES (47, 'system:menu:delete', '菜单删除', 'system');
INSERT INTO public.permission (id, code, name, group_code) VALUES (48, 'system:menu:assign', '角色分配菜单', 'system');

--
-- Data for Name: role; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.role (id, code, name, description, is_system, created_at, status) VALUES (1, 'SUPER_ADMIN', '超级管理员', '拥有所有权限', true, '2026-12-03 08:05:20.046315+00', '1');
INSERT INTO public.role (id, code, name, description, is_system, created_at, status) VALUES (3, 'USER_ADMIN', '用户管理员', '准入审批、封禁/解封、角色分配', true, '2026-12-03 08:05:20.046315+00', '1');
INSERT INTO public.role (id, code, name, description, is_system, created_at, status) VALUES (4, 'AUDITOR', '审计员', '查看审计日志', true, '2026-12-03 08:05:20.046315+00', '1');

--
-- Data for Name: role_permission; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.role_permission (role_id, permission_id) VALUES (3, 6);
INSERT INTO public.role_permission (role_id, permission_id) VALUES (3, 7);
INSERT INTO public.role_permission (role_id, permission_id) VALUES (3, 9);
INSERT INTO public.role_permission (role_id, permission_id) VALUES (3, 10);
INSERT INTO public.role_permission (role_id, permission_id) VALUES (3, 11);
INSERT INTO public.role_permission (role_id, permission_id) VALUES (3, 12);
INSERT INTO public.role_permission (role_id, permission_id) VALUES (3, 13);
INSERT INTO public.role_permission (role_id, permission_id) VALUES (3, 14);
INSERT INTO public.role_permission (role_id, permission_id) VALUES (3, 15);
INSERT INTO public.role_permission (role_id, permission_id) VALUES (3, 16);
INSERT INTO public.role_permission (role_id, permission_id) VALUES (3, 17);
INSERT INTO public.role_permission (role_id, permission_id) VALUES (3, 18);
INSERT INTO public.role_permission (role_id, permission_id) VALUES (3, 19);
INSERT INTO public.role_permission (role_id, permission_id) VALUES (4, 8);
INSERT INTO public.role_permission (role_id, permission_id) VALUES (3, 44);
INSERT INTO public.role_permission (role_id, permission_id) VALUES (3, 45);
INSERT INTO public.role_permission (role_id, permission_id) VALUES (3, 46);
INSERT INTO public.role_permission (role_id, permission_id) VALUES (3, 47);
INSERT INTO public.role_permission (role_id, permission_id) VALUES (3, 48);

--
-- Data for Name: sys_menu; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.sys_menu (id, parent_id, menu_name, menu_type, path, component, icon, permission_code, order_num, visible, status, builtin, created_at, updated_at) VALUES (1, NULL, '首页', 'M', '/', 'Layout', 'home', NULL, 1, true, '1', true, '2026-12-04 08:21:05.671326+00', '2026-12-04 08:21:05.671326+00');
INSERT INTO public.sys_menu (id, parent_id, menu_name, menu_type, path, component, icon, permission_code, order_num, visible, status, builtin, created_at, updated_at) VALUES (2, 1, '首页', 'C', '/index', 'index/index', 'home', NULL, 1, true, '1', true, '2026-12-04 08:21:05.671326+00', '2026-12-04 08:21:05.671326+00');
INSERT INTO public.sys_menu (id, parent_id, menu_name, menu_type, path, component, icon, permission_code, order_num, visible, status, builtin, created_at, updated_at) VALUES (10, NULL, '系统管理', 'M', '/system', 'Layout', 'cog', NULL, 2, true, '1', true, '2026-12-04 08:21:05.671326+00', '2026-12-04 08:21:05.671326+00');
INSERT INTO public.sys_menu (id, parent_id, menu_name, menu_type, path, component, icon, permission_code, order_num, visible, status, builtin, created_at, updated_at) VALUES (11, 10, '用户管理', 'C', '/system/user', 'system/user/index', 'user', 'system:user:list', 1, true, '1', true, '2026-12-04 08:21:05.671326+00', '2026-12-04 08:21:05.671326+00');
INSERT INTO public.sys_menu (id, parent_id, menu_name, menu_type, path, component, icon, permission_code, order_num, visible, status, builtin, created_at, updated_at) VALUES (12, 10, '角色权限', 'C', '/system/role', 'system/role/index', 'shield', 'system:role:list', 2, true, '1', true, '2026-12-04 08:21:05.671326+00', '2026-12-04 08:21:05.671326+00');
INSERT INTO public.sys_menu (id, parent_id, menu_name, menu_type, path, component, icon, permission_code, order_num, visible, status, builtin, created_at, updated_at) VALUES (95, 10, '菜单管理', 'C', '/system/menu', 'system/menu/index', 'list-ul', 'system:menu:list', 8, true, '1', true, '2026-12-04 08:27:31.119507+00', '2026-12-04 08:27:31.119507+00');
INSERT INTO public.sys_menu (id, parent_id, menu_name, menu_type, path, component, icon, permission_code, order_num, visible, status, builtin, created_at, updated_at) VALUES (111, NULL, '个人中心', 'C', '/profile', 'profile/index', 'user', NULL, 90, true, '1', true, '2026-12-07 07:44:05.137926+00', '2026-12-07 07:44:05.137926+00');

--
-- Data for Name: user_role_binding; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.user_role_binding (id, user_id, role_id, created_at) VALUES (2, 'local-admin', 1, '2026-12-04 02:14:58.749055+00');

--
-- Name: namespace_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.namespace_id_seq', 1, true);

--
-- Name: namespace_member_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.namespace_member_id_seq', 12, true);

--
-- Name: permission_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.permission_id_seq', 85, true);

--
-- Name: role_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.role_id_seq', 4, true);

--
-- Name: sys_menu_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.sys_menu_id_seq', 111, true);

--
-- Name: user_role_binding_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.user_role_binding_id_seq', 7, true);

--
-- PostgreSQL database dump complete
--
