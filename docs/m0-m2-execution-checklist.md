# M0-M2 执行清单

日期：2026-05-12  
范围：工程基础、用户与数据模型、内容安全与额度扣减

## 1. 已确认前提

- 开发期先使用测试号/游客 AppID。
- 微信云开发环境 ID 暂时留空，代码保留配置占位。
- 允许继续使用当前 `miniprogram/` 与 `cloudfunctions/` 骨架。
- 第一阶段同时完成可打开前端骨架和云函数/数据模型基础。

## 2. 当前工程状态

已有：

- `project.config.json`
- `project.private.config.json`
- `miniprogram/app.json`
- `miniprogram/app.ts`
- `miniprogram/app.wxss`
- `miniprogram/sitemap.json`
- `miniprogram/types/schema.ts`
- `miniprogram/utils/cloudApi.ts`
- `miniprogram/utils/mock.ts`
- 页面目录和云函数目录

缺口：

- 页面 `.json/.wxml/.wxss/.ts` 文件未补齐。
- 缺少统一配置文件，如云环境 ID、默认 App 配置。
- 缺少统一错误码和云函数响应类型。
- 缺少前端服务层分层。
- 缺少云函数实现。
- 缺少云函数共享工具。
- 缺少 M0-M2 验收说明。

## 3. M0 工程基础任务

文件计划：

- `miniprogram/config/index.ts`
- `miniprogram/types/api.ts`
- `miniprogram/utils/errors.ts`
- `miniprogram/services/cloud.ts`
- `miniprogram/services/user.ts`
- `miniprogram/pages/home/index.{json,wxml,wxss,ts}`
- `miniprogram/pages/library/index.{json,wxml,wxss,ts}`
- `miniprogram/pages/profile/index.{json,wxml,wxss,ts}`

实现内容：

- 云环境 ID 占位。
- 统一云函数调用封装。
- 统一错误结构。
- 三个 Tab 页面可打开。
- 页面使用 `docs/ui-style-guide.md` 的基础视觉。

验收：

- 微信开发者工具可打开项目。
- 首页、题库、我的三个 Tab 不报缺文件错误。
- 云环境未配置时页面仍可展示 mock/占位数据。

## 4. M1 用户与数据模型任务

文件计划：

- 扩展 `miniprogram/types/schema.ts`
- `cloudfunctions/_shared/config.js`
- `cloudfunctions/_shared/response.js`
- `cloudfunctions/_shared/auth.js`
- `cloudfunctions/login/index.js`
- `cloudfunctions/login/package.json`

实现内容：

- `User` 默认 `credit_balance = 50`。
- `login` 云函数获取 `openid`。
- 用户不存在时创建。
- 用户存在时返回当前用户。
- 前端 `user` 服务调用 `login`。

验收：

- 云函数返回统一结构。
- 初始化用户时包含 `openid`、`credit_balance`、`created_at`、`settings`。
- 前端可显示免费 AI 额度占位或真实值。

## 5. M2 内容安全与额度扣减任务

文件计划：

- `cloudfunctions/contentSafety/index.js`
- `cloudfunctions/contentSafety/package.json`
- `cloudfunctions/deductAiCredit/index.js`
- `cloudfunctions/deductAiCredit/package.json`
- `miniprogram/services/safety.ts`
- `miniprogram/services/credit.ts`

实现内容：

- `contentSafety` 封装 `msgSecCheck`。
- `deductAiCredit` 原子扣减用户 `credit_balance`。
- 额度不足返回标准错误。
- 明确 OCR、ASR、PDF 不调用扣费。
- 大模型调用成功后才调用扣费。

验收：

- 内容为空时安全检查直接通过。
- 内容安全失败返回标准错误，不写入业务数据。
- 额度不足时不扣成负数。
- 成功扣费后用户余额减少 1。

## 6. 暂不实现但预留

- 四边形裁剪页面。
- OCR 调用。
- DeepSeek 调用。
- ASR 调用。
- PDF 生成。
- 题库真实查询。

这些从 M3 开始实现。

## 7. 实现顺序

1. 补配置、错误码、API 类型。
2. 补三个 Tab 页面。
3. 补前端云函数调用服务。
4. 补云函数共享工具。
5. 实现 `login`。
6. 实现 `contentSafety`。
7. 实现 `deductAiCredit`。
8. 写 M0-M2 验收说明。

## 8. 风险

- 当前未配置真实云环境 ID，云函数调用需要在微信开发者工具里配置后才能真实验证。
- `msgSecCheck` 需要小程序和云环境权限支持，未开通时只能验证代码路径和错误处理。
- 当前目录不是 Git 仓库，无法使用提交记录做变更回滚，需要靠文件清单控制范围。
