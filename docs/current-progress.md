# 当前进度快照

更新时间：2026-05-14 11:20  
当前节点：M12 继续推进真实服务接入。AppID、云环境 ID 和小程序名称已确认，DeepSeek 苏格拉底拆解与费曼裁判已接入 OpenAI 兼容 HTTP 调用，阿里云 OCR provider 已补充，下一步配置云函数环境变量后部署验证。

## 1. 已完成里程碑

- M0-M2：工程基础、用户初始化、内容安全、AI 额度扣减。
- M3：错题录入与四点裁剪。
- M4：OCR 与题型判断，当前真实 OCR provider 仍为占位，默认 mock。
- M5：真假错题分流，假性错题 `status = 0`，真实错题 `status = 1`。
- M6：苏格拉底三步拆解，已支持 DeepSeek 真实调用；未配置 `DEEPSEEK_API_KEY` 时默认 mock。
- M7：根因诊断与防呆动作保存。
- M8：1、3、7、15 天复习计划生成。
- M9：费曼挑战、录音、转写编辑、裁判、复习结果推进。
- M10：题库、搜索筛选、组卷篮、按题型排序预览。
- M11：组卷 PDF，包含服务端排序预览、空白卷 PDF、答案卷 PDF。

## 2. 下一步

M12：收尾与提审准备。

已完成：

- 部署与调试说明书：`docs/deployment-debug-guide.md`
- 云函数部署清单。
- 环境变量配置清单。
- 真实服务接入 TODO 汇总。
- 微信开发者工具调试步骤。
- 提审前检查清单。

## 3. 当前默认技术状态

- 前端：微信原生小程序 + TypeScript。
- 后端：微信云开发 CloudBase。
- AppID：已填写 `wxfc75bb469bdd92c1`。
- 小程序名称：错题攻克营。
- 云环境 ID：已填写 `cloud1-d5ga1grol18340e23`。
- OCR：`ocrQuestion` 已有 mock/tencent provider 结构，阿里云教育 OCR provider 已补充，待云端环境变量与真实图片验证。
- DeepSeek：`aiSocratic` 与 `judgeFeynman` 均已支持真实 DeepSeek API 调用，并保留无密钥 mock 兜底。
- ASR：费曼页已有录音交互，真实 ASR 未接，当前用 mock 转写文本。
- PDF：基础版本已实现，当前中文内容会 ASCII 降级；中文字体嵌入和图片排版待增强。

## 4. 关键入口文件

- 需求基线：`docs/mvp-requirements.md`
- UI 规范：`docs/ui-style-guide.md`
- 开发计划：`docs/mvp-dev-plan.md`
- 部署调试说明：`docs/deployment-debug-guide.md`
- 最新进度：`docs/current-progress.md`
- 小程序配置：`miniprogram/app.json`
- 云环境配置：`miniprogram/config/index.ts`
- 题目录入确认页：`miniprogram/pages/intake/confirm/index.ts`
- 苏格拉底页：`miniprogram/pages/analyze/socratic/index.ts`
- 防呆诊断页：`miniprogram/pages/analyze/diagnosis/index.ts`
- 费曼挑战页：`miniprogram/pages/feynman/stage/index.ts`
- 题库页：`miniprogram/pages/library/index.ts`
- 组卷预览页：`miniprogram/pages/library/print_preview/index.ts`

## 5. 已有云函数

- `login`
- `contentSafety`
- `deductAiCredit`
- `ocrQuestion`
- `uploadQuestion`
- `aiSocratic`
- `saveDiagnosis`
- `createReviewLogs`
- `judgeFeynman`
- `updateReviewResult`
- `listQuestions`
- `buildPrintPreview`
- `generatePdf`

## 6. 下次开始建议

直接按部署调试说明书继续：

1. 在云开发控制台创建 `users`、`questions`、`review_logs` 集合。
2. 在云函数环境变量中配置 DeepSeek、阿里云 OCR、腾讯云 ASR 密钥，不写入代码仓库。
3. 创建云数据库集合。
4. 部署 13 个云函数。
5. 按 `docs/deployment-debug-guide.md` 的主链路调试步骤验证。
6. 接入真实 OCR、DeepSeek、ASR 和 PDF 中文字体增强。
7. DeepSeek 已完成代码接入；配置云函数环境变量 `DEEPSEEK_API_KEY`、`DEEPSEEK_BASE_URL`、`DEEPSEEK_MODEL` 后优先验证 `aiSocratic` 和 `judgeFeynman`。

## 7. 注意事项

- 当前目录不是 Git 仓库，没有 commit 快照。
- 已通过文件级检查：`app.json` 页面文件齐全，JSON 可解析。
- 真实微信开发者工具编译、云函数部署、云环境调用尚未在当前环境验证。
- M10 云函数 `listQuestions` 预留了 `tag` 参数，但标签筛选 UI 暂未实现。
