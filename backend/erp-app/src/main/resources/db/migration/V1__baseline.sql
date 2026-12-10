-- ============================================================================
-- V1：基线迁移 —— 当前 schema 的完整快照
--
-- ★ 为什么是「快照」而不是一堆增量：
--   这个模板是从上游项目 fork 过来的，早期有 80 个增量迁移，其中大半是
--   「建了上游的业务表 → 后面又删掉」（技能包、审核流、推广位…）。
--   对新用户来说，那些历史没有意义 —— 只会让他 clone 之后看到几十个
--   上游命名的迁移文件。
--   所以把整个 schema 收敛成**一个基线** + **一份种子数据**：
--     V1__baseline.sql   结构（表 / 索引 / 约束 / 序列）
--     V2__seed_data.sql  种子数据（菜单 / 权限 / 角色 / 授权 / 内置账号）
--
-- ★ 代价（必须知道）：
--   **已有部署的库不能直接升级到这套迁移** —— 它的 flyway_schema_history
--   里记着 V1…V80 的历史 checksum，与新的 V1 对不上，Flyway 会拒绝启动。
--   已有部署要继续用**旧版本**的迁移；新部署从这份基线开始。
--   （本仓库定位是「给新用户 clone 的模板」，所以选了基线方案。）
-- ============================================================================

--
-- PostgreSQL database dump
--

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

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: account_merge_request; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.account_merge_request (
    id bigint NOT NULL,
    primary_user_id character varying(128) NOT NULL,
    secondary_user_id character varying(128) NOT NULL,
    status character varying(32) DEFAULT 'PENDING'::character varying NOT NULL,
    verification_token character varying(255),
    token_expires_at timestamp with time zone,
    completed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);

--
-- Name: account_merge_request_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.account_merge_request_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

--
-- Name: account_merge_request_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.account_merge_request_id_seq OWNED BY public.account_merge_request.id;

--
-- Name: api_token; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.api_token (
    id bigint NOT NULL,
    subject_type character varying(32) DEFAULT 'USER'::character varying NOT NULL,
    subject_id character varying(128) NOT NULL,
    user_id character varying(128) NOT NULL,
    name character varying(64) NOT NULL,
    token_prefix character varying(16) NOT NULL,
    token_hash character varying(64) NOT NULL,
    scope_json jsonb NOT NULL,
    expires_at timestamp with time zone,
    last_used_at timestamp with time zone,
    revoked_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);

--
-- Name: api_token_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.api_token_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

--
-- Name: api_token_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.api_token_id_seq OWNED BY public.api_token.id;

--
-- Name: audit_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.audit_log (
    id bigint NOT NULL,
    actor_user_id character varying(128),
    action character varying(64) NOT NULL,
    target_type character varying(64),
    target_id bigint,
    request_id character varying(64),
    client_ip character varying(64),
    user_agent character varying(512),
    detail_json jsonb,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);

--
-- Name: audit_log_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.audit_log_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

--
-- Name: audit_log_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.audit_log_id_seq OWNED BY public.audit_log.id;

--
--

--
-- Name: idempotency_record; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.idempotency_record (
    request_id character varying(64) NOT NULL,
    resource_type character varying(64) NOT NULL,
    resource_id bigint,
    status character varying(32) NOT NULL,
    response_status_code integer,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    expires_at timestamp with time zone NOT NULL
);

--
-- Name: identity_binding; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.identity_binding (
    id bigint NOT NULL,
    user_id character varying(128) NOT NULL,
    provider_code character varying(64) NOT NULL,
    subject character varying(256) NOT NULL,
    login_name character varying(128),
    extra_json jsonb,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);

--
-- Name: identity_binding_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.identity_binding_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

--
-- Name: identity_binding_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.identity_binding_id_seq OWNED BY public.identity_binding.id;

--
-- Name: local_credential; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.local_credential (
    id bigint NOT NULL,
    user_id character varying(128) NOT NULL,
    username character varying(64) NOT NULL,
    password_hash character varying(255) NOT NULL,
    failed_attempts integer DEFAULT 0 NOT NULL,
    locked_until timestamp with time zone,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);

--
-- Name: local_credential_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.local_credential_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

--
-- Name: local_credential_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.local_credential_id_seq OWNED BY public.local_credential.id;

--
-- Name: namespace; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.namespace (
    id bigint NOT NULL,
    slug character varying(64) NOT NULL,
    display_name character varying(128) NOT NULL,
    type character varying(32) NOT NULL,
    description text,
    avatar_url character varying(512),
    status character varying(32) DEFAULT 'ACTIVE'::character varying NOT NULL,
    created_by character varying(128),
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);

--
-- Name: namespace_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.namespace_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

--
-- Name: namespace_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.namespace_id_seq OWNED BY public.namespace.id;

--
-- Name: namespace_member; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.namespace_member (
    id bigint NOT NULL,
    namespace_id bigint NOT NULL,
    user_id character varying(128) NOT NULL,
    role character varying(32) NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);

--
-- Name: namespace_member_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.namespace_member_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

--
-- Name: namespace_member_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.namespace_member_id_seq OWNED BY public.namespace_member.id;

--
-- Name: notification; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notification (
    id bigint NOT NULL,
    recipient_id character varying(128) NOT NULL,
    category character varying(32) NOT NULL,
    event_type character varying(64) NOT NULL,
    title character varying(200) NOT NULL,
    body_json text,
    entity_type character varying(64),
    entity_id bigint,
    status character varying(20) DEFAULT 'UNREAD'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    read_at timestamp with time zone
);

--
-- Name: notification_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.notification_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

--
-- Name: notification_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.notification_id_seq OWNED BY public.notification.id;

--
-- Name: notification_preference; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notification_preference (
    id bigint NOT NULL,
    user_id character varying(128) NOT NULL,
    category character varying(32) NOT NULL,
    channel character varying(32) NOT NULL,
    enabled boolean DEFAULT true NOT NULL
);

--
-- Name: notification_preference_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.notification_preference_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

--
-- Name: notification_preference_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.notification_preference_id_seq OWNED BY public.notification_preference.id;

--
-- Name: password_reset_request; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.password_reset_request (
    id bigint NOT NULL,
    user_id character varying(128) NOT NULL,
    email character varying(255) NOT NULL,
    code_hash character varying(255) NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    consumed_at timestamp with time zone,
    requested_by_admin boolean DEFAULT false NOT NULL,
    requested_by_user_id character varying(128),
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);

--
-- Name: TABLE password_reset_request; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.password_reset_request IS 'Stores password reset verification code requests for local account recovery';

--
-- Name: COLUMN password_reset_request.code_hash; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.password_reset_request.code_hash IS 'BCrypt hash of the one-time verification code';

--
-- Name: COLUMN password_reset_request.requested_by_admin; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.password_reset_request.requested_by_admin IS 'True when the reset is triggered by an administrator';

--
-- Name: COLUMN password_reset_request.requested_by_user_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.password_reset_request.requested_by_user_id IS 'Admin user who triggered the reset, if applicable';

--
-- Name: password_reset_request_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.password_reset_request_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

--
-- Name: password_reset_request_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.password_reset_request_id_seq OWNED BY public.password_reset_request.id;

--
-- Name: permission; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.permission (
    id bigint NOT NULL,
    code character varying(128) NOT NULL,
    name character varying(128) NOT NULL,
    group_code character varying(64)
);

--
-- Name: permission_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.permission_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

--
-- Name: permission_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.permission_id_seq OWNED BY public.permission.id;

--
-- Name: profile_change_request; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.profile_change_request (
    id bigint NOT NULL,
    user_id character varying(128) NOT NULL,
    changes jsonb NOT NULL,
    old_values jsonb,
    status character varying(32) DEFAULT 'PENDING'::character varying NOT NULL,
    machine_result character varying(32),
    machine_reason text,
    reviewer_id character varying(128),
    review_comment text,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    reviewed_at timestamp without time zone
);

--
-- Name: profile_change_request_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.profile_change_request_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

--
-- Name: profile_change_request_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.profile_change_request_id_seq OWNED BY public.profile_change_request.id;

--
-- Name: role; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.role (
    id bigint NOT NULL,
    code character varying(64) NOT NULL,
    name character varying(128) NOT NULL,
    description character varying(512),
    is_system boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    status character varying(16) DEFAULT '1'::character varying NOT NULL
);

--
-- Name: role_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.role_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

--
-- Name: role_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.role_id_seq OWNED BY public.role.id;

--
-- Name: role_permission; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.role_permission (
    role_id bigint NOT NULL,
    permission_id bigint NOT NULL
);

--
-- Name: sys_attachment; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sys_attachment (
    id bigint NOT NULL,
    file_key character varying(255) NOT NULL,
    original_name character varying(255) NOT NULL,
    content_type character varying(128),
    file_size bigint DEFAULT 0 NOT NULL,
    uploaded_by character varying(128),
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: sys_attachment_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sys_attachment_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

--
-- Name: sys_attachment_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sys_attachment_id_seq OWNED BY public.sys_attachment.id;

--
-- Name: sys_menu; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sys_menu (
    id bigint NOT NULL,
    parent_id bigint,
    menu_name character varying(64) NOT NULL,
    menu_type character varying(8) NOT NULL,
    path character varying(128),
    component character varying(128),
    icon character varying(64),
    permission_code character varying(64),
    order_num integer DEFAULT 0 NOT NULL,
    visible boolean DEFAULT true NOT NULL,
    status character varying(16) DEFAULT '1'::character varying NOT NULL,
    builtin boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: sys_menu_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sys_menu_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

--
-- Name: sys_menu_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sys_menu_id_seq OWNED BY public.sys_menu.id;

--
-- Name: sys_role_menu; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sys_role_menu (
    role_id bigint NOT NULL,
    menu_id bigint NOT NULL
);

--
-- Name: user_account; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_account (
    id character varying(128) NOT NULL,
    display_name character varying(128) NOT NULL,
    email character varying(256),
    avatar_url character varying(512),
    status character varying(32) DEFAULT 'ACTIVE'::character varying NOT NULL,
    merged_to_user_id character varying(128),
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    system_account boolean DEFAULT false NOT NULL
);

--
-- Name: user_role_binding; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_role_binding (
    id bigint NOT NULL,
    user_id character varying(128) NOT NULL,
    role_id bigint NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);

--
-- Name: user_role_binding_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.user_role_binding_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

--
-- Name: user_role_binding_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.user_role_binding_id_seq OWNED BY public.user_role_binding.id;

--
-- Name: account_merge_request id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.account_merge_request ALTER COLUMN id SET DEFAULT nextval('public.account_merge_request_id_seq'::regclass);

--
-- Name: api_token id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.api_token ALTER COLUMN id SET DEFAULT nextval('public.api_token_id_seq'::regclass);

--
-- Name: audit_log id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_log ALTER COLUMN id SET DEFAULT nextval('public.audit_log_id_seq'::regclass);

--
-- Name: identity_binding id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.identity_binding ALTER COLUMN id SET DEFAULT nextval('public.identity_binding_id_seq'::regclass);

--
-- Name: local_credential id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.local_credential ALTER COLUMN id SET DEFAULT nextval('public.local_credential_id_seq'::regclass);

--
-- Name: namespace id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.namespace ALTER COLUMN id SET DEFAULT nextval('public.namespace_id_seq'::regclass);

--
-- Name: namespace_member id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.namespace_member ALTER COLUMN id SET DEFAULT nextval('public.namespace_member_id_seq'::regclass);

--
-- Name: notification id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notification ALTER COLUMN id SET DEFAULT nextval('public.notification_id_seq'::regclass);

--
-- Name: notification_preference id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notification_preference ALTER COLUMN id SET DEFAULT nextval('public.notification_preference_id_seq'::regclass);

--
-- Name: password_reset_request id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.password_reset_request ALTER COLUMN id SET DEFAULT nextval('public.password_reset_request_id_seq'::regclass);

--
-- Name: permission id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.permission ALTER COLUMN id SET DEFAULT nextval('public.permission_id_seq'::regclass);

--
-- Name: profile_change_request id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.profile_change_request ALTER COLUMN id SET DEFAULT nextval('public.profile_change_request_id_seq'::regclass);

--
-- Name: role id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.role ALTER COLUMN id SET DEFAULT nextval('public.role_id_seq'::regclass);

--
-- Name: sys_attachment id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sys_attachment ALTER COLUMN id SET DEFAULT nextval('public.sys_attachment_id_seq'::regclass);

--
-- Name: sys_menu id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sys_menu ALTER COLUMN id SET DEFAULT nextval('public.sys_menu_id_seq'::regclass);

--
-- Name: user_role_binding id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_role_binding ALTER COLUMN id SET DEFAULT nextval('public.user_role_binding_id_seq'::regclass);

--
-- Name: account_merge_request account_merge_request_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.account_merge_request
    ADD CONSTRAINT account_merge_request_pkey PRIMARY KEY (id);

--
-- Name: api_token api_token_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.api_token
    ADD CONSTRAINT api_token_pkey PRIMARY KEY (id);

--
-- Name: api_token api_token_token_hash_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.api_token
    ADD CONSTRAINT api_token_token_hash_key UNIQUE (token_hash);

--
-- Name: audit_log audit_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_log
    ADD CONSTRAINT audit_log_pkey PRIMARY KEY (id);

--
--
