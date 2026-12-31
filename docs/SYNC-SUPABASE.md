# 跨设备同步：Supabase 后端方案与接入说明

> 本说明配套 `js/sync.js`。当前仓库**不含**任何后端地址、anon 密钥、登录态或个人学习数据；
> 在未提供授权前，站点保持纯本地模式，同步按钮禁用，不发起任何网络请求。

## 1. 隔离要求

- 使用**独立**的 Supabase 项目，与其他课程项目（激光原理、数字图像处理等）的库表、用户、存储完全隔离。
- 表名、RLS 策略、存储桶均不与其他项目复用。
- 前端只使用 anon 公开密钥 + 用户登录会话；**Service Role Key 绝不写入前端、绝不提交仓库**。

## 2. 数据库结构（在 Supabase SQL Editor 执行）

```sql
-- 学习数据表：每用户一行，payload 存放收藏/掌握/笔记/错题/进度等快照
create table public.study_data (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  payload      jsonb not null default '{}'::jsonb,
  updated_at   timestamptz not null default now()
);

alter table public.study_data enable row level security;

-- 只能读取自己的数据
create policy "study_data_select_own"
  on public.study_data for select
  using (auth.uid() = user_id);

-- 只能插入自己的数据
create policy "study_data_insert_own"
  on public.study_data for insert
  with check (auth.uid() = user_id);

-- 只能更新自己的数据
create policy "study_data_update_own"
  on public.study_data for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 只能删除自己的数据
create policy "study_data_delete_own"
  on public.study_data for delete
  using (auth.uid() = user_id);
```

## 3. 前端配置注入（不入库）

`js/sync.js` 读取全局 `window.SYNC_CONFIG`。未注入时 `configured()` 为假，模块离线。

在 `index.html` 中、`sync.js` 标签**之前**，由本机新增一段本地配置（该段或对应文件必须被 `.gitignore` 忽略，不得提交）：

```html
<script>
  window.SYNC_CONFIG = {
    enabled: true,
    provider: "supabase",
    url: "https://<project-ref>.supabase.co",
    anonKey: "<anon 公开密钥>",
    // 若使用 Supabase JS SDK 完成登录，用户身份由会话自动提供；
    // 纯 REST 方案下可在此写入当前会话 accessToken（不落库）。
    accessToken: "",
    userId: ""
  };
</script>
```

- anon Key 是公开密钥，仅用于标识项目；真正的读写隔离由上面的 RLS 策略保证。
- 登录方式（邮箱/密码、魔法链接或 OAuth）由 Supabase 提供；前端登录成功后才会有 `auth.uid()`。

## 4. 同步范围与合并规则

纳入同步的字段：

| 本地字段 | 类型 | 合并方式 |
| --- | --- | --- |
| `favs` 收藏 | 字符串数组 | 集合并集去重 |
| `mastered` 已掌握 | 字符串数组 | 集合并集去重 |
| `notes` 笔记 | 对象（知识点 → 文本） | 按条目补缺；双方都有且带时间戳时取较新 |
| `mistakes` 错题 | 对象数组 | 按题目文本并集去重 |
| `recent` 最近记录 | 字符串数组 | 并集后保留最近 8 条 |
| `theme` 主题 | 字符串 | 本地优先，缺省回退云端 |

非破坏性原则：

1. 首次同步先读本地、再读云端，两侧合并后再回写；**空云端不清空本地**，**本地空快照不清空云端**。
2. 收藏/掌握/错题取并集，避免另一设备上的记录被覆盖。
3. 笔记冲突按更新时间较新者为准；无时间戳时本地优先。
4. 推送为按 `user_id` 的 upsert（`Prefer: resolution=merge-duplicates`）。

## 5. 前端读写路径（已在 `js/sync.js` 实现）

- 拉取：`GET /rest/v1/study_data?user_id=eq.<uid>&select=payload,updated_at`
- 推送：`POST /rest/v1/study_data`，体含 `user_id / payload / updated_at`
- 鉴权头：`apikey` + `Authorization: Bearer <anonKey 或 accessToken>`
- 错误映射：`401/403` → RLS 拒绝；无会话 → 未登录；网络异常 → 连接失败；均不伪造成功。

## 6. 必须由用户提供的授权/条件（当前阻塞项）

1. 独立 Supabase 项目（项目地址）。
2. 该项目的 anon 公开密钥。
3. 可用的登录方式（邮箱/密码或 OAuth 提供商）及测试账号。
4. 在该项目执行上述建表与 RLS 策略的权限（或由用户代为执行并确认策略生效）。
5. 真机设备用于跨设备读取验收（Android 浏览器 / iPhone Safari）。

## 7. 尚未验证的事项（接通后端后补测）

- 真实登录后云端写入是否成功。
- 两台设备读取同一账号数据是否一致、合并是否正确。
- RLS 是否拒绝越权访问（用非本人账号尝试读他人行应返回 401/403）。
- 本地旧数据在首次同步后是否完整保留、未被空云端覆盖。
