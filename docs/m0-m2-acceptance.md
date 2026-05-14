# M0-M2 验收说明

日期：2026-05-12

## 1. 本阶段范围

已实现：

- 微信小程序基础工程配置。
- AppID 暂用测试号/游客配置。
- 云环境 ID 配置占位。
- 工作台、题库、我的三个 Tab 页面。
- 苏格拉底、防呆诊断、费曼挑战、组卷预览占位页面。
- 前端配置、错误码、API 类型、云函数调用服务。
- `login` 云函数。
- `contentSafety` 云函数。
- `deductAiCredit` 云函数。
- 云函数共享工具：集合名、openid 获取、统一响应。

未实现：

- 四边形裁剪。
- OCR。
- DeepSeek。
- ASR。
- PDF 生成。
- 真实题库查询。

这些从 M3 开始。

## 2. 微信开发者工具检查

1. 使用微信开发者工具打开项目根目录。
2. AppID 可先使用测试号。
3. 如果暂未配置云环境，页面应仍能打开并展示 mock 数据。
4. 检查 Tab：
   - 工作台
   - 题库
   - 我的
5. 检查非 Tab 占位页：
   - `pages/analyze/socratic/index`
   - `pages/analyze/diagnosis/index`
   - `pages/feynman/stage/index`
   - `pages/library/print_preview/index`

## 3. 云函数检查

需要在微信开发者工具中上传并部署：

- `login`
- `contentSafety`
- `deductAiCredit`

部署后检查：

- `login` 首次调用会创建用户，默认 `credit_balance = 50`。
- `login` 再次调用返回已有用户。
- `contentSafety` 空字符串直接通过。
- `contentSafety` 非空文本调用 `msgSecCheck`。
- `deductAiCredit` 需要传入 `reason`。
- 用户额度大于 0 时扣减 1 次。
- 用户额度为 0 时返回 `INSUFFICIENT_CREDIT`。

## 4. 当前限制

- 未配置真实云环境 ID 前，前端 `login` 会回退到 mock 用户。
- `msgSecCheck` 依赖微信云环境权限，未开通时只能验证错误处理路径。
- 当前不是 Git 仓库，无法用提交记录区分变更批次。

## 5. 下一阶段入口

M3 从错题录入与四边形裁剪开始：

- 新增 `pages/intake/crop`。
- 新增 `pages/intake/confirm`。
- 接入四边形裁剪组件或 Canvas 实现。
- 裁剪后上传云存储。
