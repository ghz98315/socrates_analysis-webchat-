# 当前进度快照

更新时间：2026-05-15 17:25  
当前节点：M12 真实服务联调中。主学习闭环已跑通到“录入真实错题 -> OCR -> 保存错题 -> 苏格拉底拆解 -> 防呆诊断 -> 生成复习计划 -> 费曼裁判 -> 更新复习结果 -> 题库组卷 -> PDF 图文生成 -> 微信分享”。OCR/PDF 图文保真和微信分享已通过。当前策略是优先把所有功能跑通，页面优化后置。下一步进入真实 ASR 转写联调。

## 1. 已确认资料

- 小程序名称：错题攻克营。
- AppID：`wxfc75bb469bdd92c1`。
- 云环境 ID：`cloud1-d5ga1grol18340e23`。
- 服务类别：教育工具。
- 管理员权限：已开通。
- 云数据库集合已创建：`users`、`questions`、`review_logs`。
- OCR：阿里云教育 OCR 已接入并实测返回 `provider = aliyun`。
- DeepSeek：`aiSocratic` 已实测可调用；`judgeFeynman` 已完成部署并返回裁判结果。
- ASR：腾讯云 ASR 已开通，但当前费曼页仍使用 mock 转写文本，真实 ASR 云函数待后续开发。

## 2. 已跑通链路

已在微信开发者工具中跑通：

1. 首页登录初始化，`users` 集合生成用户，默认 AI 额度 50。
2. 录入错题入口可打开。
3. 临时裁剪页使用原图上传，云存储中能看到图片文件。
4. 确认页调用 `ocrQuestion` 成功，阿里云 OCR 返回题干、题型、provider。
5. 确认题型后调用 `uploadQuestion` 保存错题。
6. 选择“真不会”后进入苏格拉底拆解页。
7. `aiSocratic` 调 DeepSeek 生成三步提示。
8. 防呆诊断页可选标签、采纳/编辑防呆动作。
9. `saveDiagnosis` 保存诊断成功。
10. `createReviewLogs` 生成复习计划成功，`review_logs` 中生成 4 条记录。
11. 首页待复习进入费曼挑战成功。
12. `judgeFeynman` 返回裁判结果：`ok = true`、`is_passed = true`。
13. 费曼裁判后复习结果更新链路通过。
14. 题库组卷、PDF 中文显示、原题图片嵌入、微信分享已通过。

## 3. 当前最新阻塞

费曼挑战阻塞已解除。此前 `judgeFeynman` 未部署导致 `FUNCTION_NOT_FOUND`，目前已部署并通过真实链路返回：

```json
{"ok":true,"data":{"is_passed":true,"feedback":"方向基本正确，已经讲到核心条件和解题入口。"}}
```

已完成本地修补：

- `cloudfunctions/judgeFeynman/index.js`：对齐其它已验证云函数，联调阶段遇到微信内容安全系统异常 `-604101` 时临时放行并记录日志。
- `cloudfunctions/judgeFeynman/config.json`：新增 60 秒超时配置。
- `cloudfunctions/updateReviewResult/config.json`：新增 60 秒超时配置。
- `miniprogram/pages/analyze/diagnosis/index.js`：`createReviewLogs` 成功后保存 `review.logs` 与默认 `review.current`。
- `miniprogram/pages/home/index.js` / `index.wxml`：点击待复习卡片时按题目 ID 选中本地待复习记录并写入 `review.current`。
- `miniprogram/pages/feynman/stage/index.js`：提交裁判结果前校验 `review.current` 是否为当前题目的云端真实复习记录；若缺失或是 mock 记录，先调用 `createReviewLogs` 拉取/创建真实记录，再调用 `updateReviewResult`。
- `miniprogram/pages/home/index.js`：没有真实 `review.logs` 时不再展示可点击的 demo 待复习卡片。
- `miniprogram/pages/feynman/stage/index.js`：如果当前题目仍是 `demo-question`，阻止提交并提示先录入真实错题。
- `miniprogram/utils/mock.ts`：删除 demo 题、demo 复习记录和 demo 苏格拉底数据，仅保留题型/排序工具函数。
- `miniprogram/services/review.ts`：删除本地 mock 复习记录和 mock 更新结果兜底，复习链路只接受云端真实记录。
- `miniprogram/services/question.ts`：题库本地兜底只返回真实缓存的 latest question，不再混入 demoQuestions。
- `miniprogram/services/ocr.ts`：OCR 失败时抛错，不再返回示例题干。
- `cloudfunctions/ocrQuestion/index.js`：默认 OCR provider 改为 `aliyun`，不再默认使用 mock provider。
- `cloudfunctions/ocrQuestion/providers/mock.js`：已删除，避免示例题干进入真实错题链路。
- 微信开发者工具侧：已在 `cloudfunctionRoot = cloudfunctions/` 根目录选择云环境，解决 `请在编辑器云函数根目录选择一个云环境` 导致的上传失败。
- 已通过本地语法检查：`node --check cloudfunctions/judgeFeynman/index.js`、`node --check cloudfunctions/updateReviewResult/index.js`。

下一步需要在微信开发者工具中执行题库与组卷 PDF 云端部署：

```text
cloudfunctions/listQuestions
-> 上传并部署：云端安装依赖

cloudfunctions/buildPrintPreview
-> 上传并部署：云端安装依赖

cloudfunctions/generatePdf
-> 上传并部署：云端安装依赖
```

部署后继续测试：`题库 -> 搜索/筛选真实错题 -> 加入组卷篮 -> 组卷预览 -> 生成空白卷 PDF -> 生成答案卷 PDF`。

## 4. 本轮关键代码变更

为绕过微信开发者工具 TS 编译/缓存导致的空模板 JS 问题，已补充以下 JS 运行链路：

- `miniprogram/app.js`：初始化云环境。
- `miniprogram/pages/home/index.js`：首页登录、录入入口、费曼入口。
- `miniprogram/pages/intake/crop/index.js`：临时原图上传，不走 canvas 裁剪。
- `miniprogram/pages/intake/confirm/index.js`：调用 OCR、确认题型、保存错题。
- `miniprogram/pages/analyze/socratic/index.js`：苏格拉底三步揭晓。
- `miniprogram/pages/analyze/diagnosis/index.js`：防呆标签、动作、保存诊断、生成复习计划。
- `miniprogram/pages/home/index.js`：点击待复习卡片时写入当前复习记录，供费曼页提交 `reviewLogId`。
- `miniprogram/pages/feynman/stage/index.js`：录音交互、mock 转写、提交裁判。
- `miniprogram/pages/feynman/stage/index.js`：录音结束后上传音频并调用 `asrTranscript`，ASR 失败时打开手动输入兜底。
- `miniprogram/pages/library/index.js`：补齐实际运行 JS，调用 `listQuestions` 查询真实题库，支持搜索、筛选和组卷篮。
- `miniprogram/pages/library/print_preview/index.js`：补齐实际运行 JS，调用 `buildPrintPreview` 云端排序预览，并调用 `generatePdf` 生成空白卷/答案卷；生成后可取临时链接并打开 PDF。
- `miniprogram/pages/library/print_preview/index.js`：PDF 生成后优先调用 `wx.shareFileMessage` 分享到微信好友/群，不支持或失败时回退到打开 PDF 预览。
- `miniprogram/pages/profile/index.js`：补齐实际运行 JS，调用 `login` 与 `listQuestions` 展示真实额度、真实错题数和已通关数。
- `miniprogram/services/print.ts`：关闭 PDF mock fileId 兜底，PDF 生成失败时直接报错。

云函数侧变更：

- `ocrQuestion/providers/aliyun.js`：阿里云教育 OCR provider，使用云存储图片下载后临时文件流调用 SDK。
- `ocrQuestion/index.js`：增加调试版本日志，当前版本标记 `ocrQuestion-entry-v3`。
- `uploadQuestion/index.js`：MVP 联调阶段遇到微信内容安全系统异常 `-604101` 时放行并记录日志。
- `aiSocratic/index.js`：MVP 联调阶段遇到微信内容安全系统异常 `-604101` 时放行并记录日志。
- `saveDiagnosis/index.js`：MVP 联调阶段遇到微信内容安全系统异常 `-604101` 时放行并记录日志。
- `judgeFeynman/index.js`：MVP 联调阶段遇到微信内容安全系统异常 `-604101` 时放行并记录日志；配置真实 DeepSeek key 时裁判成功后扣减 1 次 AI 额度，mock 裁判不扣。
- `judgeFeynman/shared/config.js`：补齐函数内 `users` 集合配置，避免重新部署后 `shared/config` 缺失。
- `asrTranscript/index.js`：新增腾讯云一句话识别云函数，下载云存储录音后调用 `SentenceRecognition`，转写文本通过内容安全检查后返回。
- `ocrQuestion/textNormalize.js`：新增几何题 OCR 符号规范化规则，覆盖圈号、垂直、全等、三角形、面积符号、乘点、填空横线、作答区和图中孤立字母清理。
- `aiSocratic/config.json`：云函数超时配置为 60 秒。
- `judgeFeynman/config.json`：云函数超时配置为 60 秒。
- `updateReviewResult/config.json`：云函数超时配置为 60 秒。

## 5. 已部署/已验证云函数

已验证可用：

- `login`
- `ocrQuestion`
- `uploadQuestion`
- `aiSocratic`
- `saveDiagnosis`
- `createReviewLogs`
- `judgeFeynman`
- `updateReviewResult`

待继续部署/验证：

- `asrTranscript`
- `listQuestions`
- `buildPrintPreview`
- `generatePdf`
- `contentSafety`
- `deductAiCredit`

## 6. 当前已知问题

- 真实四点裁剪临时降级为“原图上传”，后续需要恢复 canvas 裁剪。
- 阿里云 OCR 能识别，但数学公式/代数格式还需要后处理优化。
- 防呆建议当前为规则推荐，尚未做 AI 推荐。
- 费曼页已接入 `asrTranscript` 云函数，待部署后用真实录音验证。
- PDF 已从 ASCII 降级版改为 CJK Type0 字体和 UTF-16BE 文本输出，并在组卷 PDF 中嵌入原题图片；OCR/PDF 图文保真和微信分享已通过。
- OCR 已增加数学文本清洗，把 `\sqrt`、`\approx`、`3 0 ^ { \circ }` 等尽量转成 `√`、`≈`、`30°` 这类学生更易读的写法；复杂版面级还原仍需继续优化。
- 微信内容安全 `msgSecCheck` 在联调中多次返回系统异常 `-604101`，当前对该系统异常临时放行；提审前需要重新确认正式策略。
- 真实服务联调变更已提交本地 checkpoint：`35d021e Checkpoint real service integration`。

## 7. 重新开始时的操作顺序

1. 打开微信开发者工具，确认云环境为 `cloud1-d5ga1grol18340e23`。
2. 部署 `cloudfunctions/asrTranscript`，使用“上传并部署：云端安装依赖”。
3. 配置 `asrTranscript` 环境变量：`TENCENT_SECRET_ID`、`TENCENT_SECRET_KEY`、`TENCENT_ASR_REGION=ap-guangzhou`、`TENCENT_ASR_ENGINE_MODEL_TYPE=16k_zh`。
4. 进入费曼挑战，长按录音、松手结束，确认能返回可编辑转写文本。
5. 编辑转写文本后提交裁判，确认裁判和复习结果更新仍正常。
6. ASR 失败时确认能打开手动输入兜底。

## 8. 本轮体验优化进展

更新时间：2026-05-15 21:00

已完成：

- `cloudfunctions/aiSocratic/deepseek.js`：升级苏格拉底拆解提示词，把三步输出明确为“考点定位、第一步切入、防错检查”；要求贴合题干、可执行，禁止给最终答案和完整推导。
- `cloudfunctions/judgeFeynman/index.js`：升级费曼裁判提示词，按“核心知识点/模型、条件转化、第一步入口”三项标准判断；反馈要求指出通过点或关键缺口。
- `miniprogram/pages/analyze/socratic/*`：优化苏格拉底页结构，增加页面标题、原题摘录、3 步进度、编号卡片和锁定态骨架，让用户更清楚当前处在哪一步。
- `miniprogram/pages/analyze/diagnosis/*`：优化防呆诊断页，将推荐动作改成更短的可执行检查；优先复用 AI 第三步防错提示，页面增加目标说明、推荐动作卡、输入提示。
- `miniprogram/pages/feynman/stage/*`：优化费曼挑战页，增加三项复述标准提示、题目标签、转写提交前检查项和通过/未通过结果分层。
- `miniprogram/services/socratic.ts` 与关键 TS 源文件已同步，避免后续 TS 编译覆盖运行 JS 的体验文案。

已验证：

- 本地 `node --check` 通过：`cloudfunctions/aiSocratic/deepseek.js`、`cloudfunctions/judgeFeynman/index.js`、苏格拉底页/诊断页/费曼页运行 JS。
- 云函数 `config.json` 均可被 `ConvertFrom-Json` 正常解析。
- 已用“2023 深圳矩形 ABCD 几何题”OCR 异常样例本地验证 `normalizeMathText`，可将 `textcircled 1`、`cdot`、`ABEFCB`、`_廣形ABCD` 等整理为 `①`、`BE·CF`、`△ABE≌△FCB`、`S矩形ABCD`。

待验证：

- 在微信开发者工具中预览苏格拉底页、诊断页、费曼页，确认小屏布局、按钮文案、textarea、底部操作区没有遮挡或溢出。
- 部署新版 `aiSocratic` 与 `judgeFeynman` 后，用真实错题验证 AI 提示质量和裁判反馈是否明显优于旧版。

## 9. ASR 恢复切片进展

更新时间：2026-05-16 00:00

本次从本地最新 checkpoint `72de1fe Normalize geometry OCR symbols` 继续。仓库当前没有配置 git remote，因此未执行远端拉取；本地工作树恢复时为干净状态。

已完成：

- `miniprogram/pages/feynman/stage/index.ts` 已与运行态 `index.js` 对齐，移除旧的 mock 转写逻辑。
- TS 源文件现在同样会在录音结束后上传音频到云存储，调用 `asrTranscript`，成功后进入可编辑转写文本，失败时回退到手动输入。
- TS 源文件同步保留真实复习记录校验逻辑：提交裁判后优先使用当前云端 `review.current`，缺失时调用 `createReviewLogs` 拉取/创建，再调用 `updateReviewResult`。

当前判断：

- 真实 ASR 的本地代码链路已避免被 TS 重新编译覆盖。
- 仍需要在微信开发者工具里部署 `cloudfunctions/asrTranscript` 并配置腾讯云 ASR 环境变量后，才能完成真实录音端到端验证。

已验证：

- `node --check miniprogram/pages/feynman/stage/index.js`
- `node --check cloudfunctions/asrTranscript/index.js`
- `Get-Content -Encoding UTF8 cloudfunctions/asrTranscript/config.json | ConvertFrom-Json`

未完成验证：

- 本机 PATH 中没有 `tsc`，未执行独立 TypeScript 编译。
- 未在微信开发者工具中重新编译 TS 并预览小程序。
- 未部署 `asrTranscript`，未跑真实录音转写。

下一步：

1. 在微信开发者工具中部署 `cloudfunctions/asrTranscript`，选择“上传并部署：云端安装依赖”。
2. 配置 `TENCENT_SECRET_ID`、`TENCENT_SECRET_KEY`、`TENCENT_ASR_REGION=ap-guangzhou`、`TENCENT_ASR_ENGINE_MODEL_TYPE=16k_zh`。
3. 用真实错题进入费曼挑战，录音后确认转写文本可编辑，随后提交裁判并验证复习结果更新。

## 10. 裁剪与旋转恢复切片

更新时间：2026-05-16 00:30

本次在录入链路恢复图片处理能力，目标是减少竖拍、横拍方向错误和整页识别带来的 OCR 误差。

已完成：

- `miniprogram/pages/intake/crop/index.js` 恢复运行态 canvas 裁剪页，不再只上传原图。
- `miniprogram/pages/intake/crop/index.ts` 与运行态 JS 对齐，避免后续 TS 编译覆盖裁剪能力。
- `miniprogram/pages/intake/crop/index.wxml` 增加裁剪画布、旋转 90 度、重置框选、使用原图和裁剪识别入口。
- `miniprogram/pages/intake/crop/index.wxss` 补齐裁剪页布局样式。
- 支持四角拖动框选题目区域，裁剪后上传裁剪图进入 OCR。
- 支持每次 90 度旋转图片，裁剪输出会保留旋转后的方向。
- “使用原图”兜底保留；如果用户已旋转，会上传旋转后的整图，而不是未旋转原图。

当前判断：

- 录入链路现在同时支持“旋转后整图识别”和“旋转后裁剪识别”。
- 当前裁剪实现为矩形裁剪框，不做透视矫正；拍摄角度明显倾斜时仍建议重新拍摄或后续增加四点透视变换。

已验证：

- `node --check miniprogram/pages/intake/crop/index.js`

待验证：

- 微信开发者工具中重新编译后进入裁剪页，确认 canvas 正常显示图片。
- 真机拖动四角、旋转 90 度、裁剪上传、使用原图上传均可进入 OCR 确认页。
- 用一张竖拍方向错误样例验证旋转后 OCR 是否改善。

## 11. ASR 失败诊断增强

更新时间：2026-05-16 01:00

触发原因：真机联调中费曼复习录音转写失败，需要把失败点拆清楚，区分录音上传、云函数配置、腾讯 ASR、内容安全和空语音。

已完成：

- `cloudfunctions/asrTranscript/index.js` 增加分段日志：请求参数、客户端下载的音频大小、腾讯 ASR response、异常 code/requestId。
- `cloudfunctions/asrTranscript/index.js` 将音频大小上限从 600KB 放宽到 5MB，避免部分设备 60 秒内录音被误判过大。
- `cloudfunctions/asrTranscript/index.js` 修正错误分类，不再把所有带 `errCode` 的异常都归为内容安全。
- `miniprogram/pages/feynman/stage/index.js` / `index.ts` 记录录音结束的 `duration`、`fileSize` 和上传成功的 `fileID`，并传给云函数。
- 费曼页转写失败时会在编辑面板显示完整错误码，用户仍可手动输入后提交裁判。

已验证：

- `node --check cloudfunctions/asrTranscript/index.js`
- `node --check miniprogram/pages/feynman/stage/index.js`

下一步：

1. 重新部署 `cloudfunctions/asrTranscript`。
2. 重新编译小程序后真机录音。
3. 若仍失败，查看页面错误框和云函数日志中的 `code` / `requestId` / `bytes`。

## 12. ASR 鉴权失败定位

更新时间：2026-05-19 10:10

真机测试日志已定位 ASR 失败点：

```text
code: AuthFailure.SignatureFailure
message: The provided credentials could not be validated. Please check your signature is correct.
requestId: 7e8be012-53a5-4d77-9ebd-4dd11b2d1329
```

当前判断：

- 录音端正常：真机录音生成 `mp3`，时长约 3.8 秒，大小 22637 bytes。
- 云存储上传正常：云函数收到 fileId，且 `cloud.downloadFile` 成功下载音频。
- 失败发生在腾讯云 ASR SDK 鉴权阶段，不是音频格式或内容安全问题。
- 云函数环境变量中的 `TENCENT_SECRET_ID` / `TENCENT_SECRET_KEY` 当前无法通过腾讯云签名校验。
- 日志显示 region 曾配置为 `ap_guangzhou`，代码已增加容错，会自动归一化为 `ap-guangzhou`。

已完成：

- `cloudfunctions/asrTranscript/index.js` 增加 region 归一化，把下划线 region 自动转为腾讯云要求的连字符格式。
- `cloudfunctions/asrTranscript/index.js` 将 `AuthFailure.*` 归类为 `CONFIG_ERROR`，页面不再只显示泛化的 `SERVER_ERROR`。
- 费曼页错误展示补充云函数 `detail.code` / `detail.message`，便于真机直接定位。

需要云端处理：

1. 重新确认 `TENCENT_SECRET_ID` 是腾讯云 API 密钥的 SecretId，不是微信云开发环境 ID 或 AppID。
2. 重新确认 `TENCENT_SECRET_KEY` 没有复制空格、换行、中文标点或过期旧值。
3. 确认该密钥所属腾讯云账号已开通语音识别 ASR，并有调用权限。
4. 建议轮换一组新的 SecretId / SecretKey 后重新配置到 `asrTranscript` 环境变量。
5. 重新部署 `cloudfunctions/asrTranscript` 后再次真机录音验证。
