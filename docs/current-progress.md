# 当前进度快照

更新时间：2026-05-27 09:30  
当前节点：M12 全局调试 / 提审前回归阶段。主学习闭环已跑通到“录入真实错题 -> 裁剪/旋转 -> OCR -> 保存错题 -> 苏格拉底拆解 -> 防呆诊断 -> 生成复习计划 -> 费曼裁判 -> 更新复习结果 -> 题库组卷 -> PDF 图文生成 -> 微信分享”。OCR/PDF 图文保真、微信分享、裁剪旋转恢复和 ASR 代码链路已完成；真机录音已打到腾讯云 ASR SDK，当前唯一未闭环点是腾讯云 ASR 密钥鉴权失败。下一步应按全局调试清单做端到端回归、异常路径和提审前检查。

## 1. 已确认资料

- 小程序名称：错题攻克营。
- AppID：`wxfc75bb469bdd92c1`。
- 云环境 ID：`cloud1-d5ga1grol18340e23`。
- 服务类别：教育工具。
- 管理员权限：已开通。
- 云数据库集合已创建：`users`、`questions`、`review_logs`。
- OCR：阿里云教育 OCR 已接入并实测返回 `provider = aliyun`。
- DeepSeek：`aiSocratic` 已实测可调用；`judgeFeynman` 已完成部署并返回裁判结果。
- ASR：腾讯云 ASR 已开通，`asrTranscript` 云函数和费曼页录音上传链路已接入；真机验证已定位到腾讯云 `AuthFailure.SignatureFailure`，需要重新配置有效 SecretId / SecretKey 后复测。

## 2. 已跑通链路

已在微信开发者工具中跑通：

1. 首页登录初始化，`users` 集合生成用户，默认 AI 额度 50。
2. 录入错题入口可打开。
3. 裁剪/旋转页可上传处理后的图片，云存储中能看到图片文件。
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

当前最新阻塞是 ASR 云端鉴权，不是前端录音、云存储上传、音频下载或内容安全问题。真机日志已证明录音文件可生成并上传，`asrTranscript` 可下载音频，失败发生在腾讯云 ASR SDK 签名校验阶段：

```text
code: AuthFailure.SignatureFailure
message: The provided credentials could not be validated. Please check your signature is correct.
requestId: 7e8be012-53a5-4d77-9ebd-4dd11b2d1329
```

已完成本地修补与联调：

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
- `cloudfunctions/asrTranscript/index.js`：已接入腾讯云一句话识别，补充音频大小、请求参数、腾讯返回、错误码和 requestId 分段日志；支持 region 自动从 `ap_guangzhou` 归一化为 `ap-guangzhou`。
- `miniprogram/pages/feynman/stage/index.js` / `index.ts`：录音结束后记录 duration/fileSize/fileID，失败时在页面展示完整错误码，仍可手动输入后提交裁判。
- `miniprogram/pages/intake/crop/index.js` / `index.ts`：已恢复裁剪与 90 度旋转能力，不再只上传原图。
- 微信开发者工具侧：已在 `cloudfunctionRoot = cloudfunctions/` 根目录选择云环境，解决 `请在编辑器云函数根目录选择一个云环境` 导致的上传失败。
- 已通过本地语法检查：`node --check cloudfunctions/judgeFeynman/index.js`、`node --check cloudfunctions/updateReviewResult/index.js`。

下一步不再是补功能，而是进入全局调试：

1. 重新确认并轮换腾讯云 ASR `TENCENT_SECRET_ID` / `TENCENT_SECRET_KEY`。
2. 重新部署 `cloudfunctions/asrTranscript` 后真机录音复测。
3. 从新用户开始跑完整闭环：登录 -> 录入 -> 裁剪/旋转 -> OCR -> 保存 -> AI 拆解 -> 诊断 -> 复习计划 -> 录音 ASR -> 费曼裁判 -> 复习结果 -> 题库 -> 组卷 -> PDF -> 微信分享。
4. 覆盖异常路径：OCR 失败、AI 超时、ASR 失败手动输入、内容安全 `-604101`、额度不足、PDF 生成失败、空题库、无待复习记录。

## 4. 本轮关键代码变更

为绕过微信开发者工具 TS 编译/缓存导致的空模板 JS 问题，已补充以下 JS 运行链路：

- `miniprogram/app.js`：初始化云环境。
- `miniprogram/pages/home/index.js`：首页登录、录入入口、费曼入口。
- `miniprogram/pages/intake/crop/index.js`：录入裁剪页已从临时原图上传恢复为矩形裁剪、90 度旋转和原图兜底。
- `miniprogram/pages/intake/confirm/index.js`：调用 OCR、确认题型、保存错题。
- `miniprogram/pages/analyze/socratic/index.js`：苏格拉底三步揭晓。
- `miniprogram/pages/analyze/diagnosis/index.js`：防呆标签、动作、保存诊断、生成复习计划。
- `miniprogram/pages/home/index.js`：点击待复习卡片时写入当前复习记录，供费曼页提交 `reviewLogId`。
- `miniprogram/pages/feynman/stage/index.js`：录音交互、ASR 转写/手动输入兜底、提交裁判。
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

待继续验证：

- `asrTranscript`：已部署/调用到腾讯云 SDK，但真实成功转写仍卡在密钥鉴权。
- `listQuestions`：已在题库链路中使用，需纳入全局回归。
- `buildPrintPreview`：已在组卷预览链路中使用，需纳入全局回归。
- `generatePdf`：已完成 PDF 图文生成和微信分享验证，需纳入全局回归。
- `contentSafety`
- `deductAiCredit`

## 6. 当前已知问题

- 裁剪与旋转能力已恢复；当前实现是矩形裁剪框，不做透视矫正，斜拍严重时仍可能影响 OCR。
- 阿里云 OCR 能识别，但数学公式/代数格式还需要后处理优化。
- 防呆建议当前为规则推荐，尚未做 AI 推荐。
- 费曼页已接入 `asrTranscript` 云函数，真机链路已到腾讯云 SDK；待有效 ASR 密钥配置后验证真实转写成功。
- PDF 已从 ASCII 降级版改为 CJK Type0 字体和 UTF-16BE 文本输出，并在组卷 PDF 中嵌入原题图片；OCR/PDF 图文保真和微信分享已通过。
- OCR 已增加数学文本清洗，把 `\sqrt`、`\approx`、`3 0 ^ { \circ }` 等尽量转成 `√`、`≈`、`30°` 这类学生更易读的写法；复杂版面级还原仍需继续优化。
- 微信内容安全 `msgSecCheck` 在联调中多次返回系统异常 `-604101`，当前对该系统异常临时放行；提审前需要重新确认正式策略。
- 真实服务联调变更已提交本地 checkpoint：`35d021e Checkpoint real service integration`。

## 7. 重新开始时的操作顺序

1. 打开微信开发者工具，确认云环境为 `cloud1-d5ga1grol18340e23`。
2. 先处理 ASR 密钥：确认 `TENCENT_SECRET_ID` 是腾讯云 API 密钥 SecretId，不是微信云环境 ID 或 AppID；确认 `TENCENT_SECRET_KEY` 无空格、换行、中文标点或过期问题。
3. 建议轮换一组新的腾讯云 SecretId / SecretKey，确认该账号已开通语音识别 ASR 并有调用权限。
4. 重新配置 `asrTranscript` 环境变量：`TENCENT_SECRET_ID`、`TENCENT_SECRET_KEY`、`TENCENT_ASR_REGION=ap-guangzhou`、`TENCENT_ASR_ENGINE_MODEL_TYPE=16k_zh`。
5. 重新部署 `cloudfunctions/asrTranscript`，使用“上传并部署：云端安装依赖”。
6. 真机进入费曼挑战，长按录音、松手结束，确认能返回可编辑转写文本。
7. 编辑转写文本后提交裁判，确认裁判和复习结果更新仍正常。
8. ASR 失败时确认能打开手动输入兜底，并记录页面错误框和云函数日志里的 `code` / `requestId` / `bytes`。
9. ASR 打通后执行全局回归：录入、OCR、苏格拉底、防呆、复习计划、费曼、题库、组卷 PDF、微信分享、我的页统计。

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

## 13. 全局调试阶段快照

更新时间：2026-05-27 09:30

本次进度复核基于本地最新提交 `45c0080 fix(asr): classify tencent auth failures`。仓库没有配置远端 remote，因此“最新进度”以当前本地 `master` 为准。

阶段判断：

- M0-M11 主功能已进入可串联状态，当前不再是单点功能开发阶段。
- M12 已从“真实服务联调”推进到“全局调试 / 提审前回归”。
- 全局调试的首要阻塞是 ASR 密钥鉴权；解决后需要重新跑完整主链路和异常链路。

全局调试优先级：

1. ASR：轮换腾讯云 SecretId / SecretKey，重新部署 `asrTranscript`，验证真机录音返回可编辑文本。
2. 主闭环：新用户从录入真实错题开始，完整跑到费曼通过、题库组卷、PDF 生成、微信分享。
3. 数据一致性：确认 `users`、`questions`、`review_logs` 的 openid 隔离、状态流转和 AI 额度扣减。
4. 异常路径：覆盖 OCR 失败、ASR 失败手动输入、内容安全异常、AI 超时/失败、PDF 失败、空列表和无待复习记录。
5. UI 回归：重点检查小屏底部按钮、textarea、裁剪画布、PDF 预览入口、我的页统计和空状态。
6. 提审前清理：复核临时放行的 `msgSecCheck -604101` 策略、调试日志、云函数环境变量和体验版测试说明。

## 14. 鸿蒙真机调试反馈修复

更新时间：2026-05-27 10:15

触发反馈：

- 华为鸿蒙系统真机 OCR 后，数学符号仍出现英文残留，例如 `time`、`sqrt` 等。
- 苏格拉底“第一步切入”解释偏短，学生拿到后仍不够明确。
- 进入费曼复述时集合/图形题只显示 OCR 文本，没有原题图，复述难度过高。

已完成：

- `cloudfunctions/ocrQuestion/textNormalize.js`：补充裸英文数学符号规范化，覆盖 `sqrt`、`time/times`、`frac`、`div`、`approx`、`leq`、`geq`、`neq`、`angle`、`parallel` 等常见 OCR/LaTeX 残留。
- `cloudfunctions/ocrQuestion/textNormalize.js`：补充平方上标规范化，覆盖 `x^2`、`x 2`、`AB2`、`cm2`、`sup{2}`、`square` 等形态，统一转为 `²`。
- `cloudfunctions/aiSocratic/deepseek.js`：增强 `breakthrough` 提示要求，要求说明为什么先做这一步，并点名题干中的具体条件或目标；mock fallback 也同步变得更具体。
- `miniprogram/pages/feynman/stage/index.wxml` / `index.wxss`：费曼页题目卡增加原题图片展示，使用 `question.image_url` 和 `aspectFit`，图形题复述时能看到原图。

已验证：

- `node --check cloudfunctions/ocrQuestion/textNormalize.js`
- `node --check cloudfunctions/aiSocratic/deepseek.js`
- `node --check miniprogram/pages/feynman/stage/index.js`
- 本地样例验证：`sqrt { 3 } approx 1.732` -> `√3≈1.732`，`3 times 4 + 2 time x` -> `3×4 + 2×x`，`x^2+y^2=1` -> `x²+y²=1`。

待真机复测：

1. 用鸿蒙手机重新拍摄/上传同类题，确认 OCR 确认页不再出现 `time`、`sqrt` 等英文符号残留。
2. 重新部署 `aiSocratic` 后，用真实错题确认“第一步切入”比旧版更具体，但仍不直接给答案。
3. 进入费曼复述页，确认集合/图形题能看到原题图片，且图片不遮挡 OCR 文本和录音按钮。

## 15. PDF 题图与答案卷内容修复

更新时间：2026-05-27 10:55

触发反馈：

- PDF 生成后，每道题同时出现 OCR 识别题干和整张扫描原题，导致题目重复。
- 几何/集合题只需要保留图形参考，不需要把带题型、题干文字的原题整张再放一遍。
- 几何题如果完全没有图形，学生无法答题；答案卷可以保留标签和防呆动作，但不需要保留拆解提示。

已完成：

- `cloudfunctions/generatePdf/index.js`：PDF 文本保留 OCR 题干，同时重新保留题库中保存的图片作为“图形参考”，优先保证几何/集合题可答题。
- 已取消 PDF 阶段的启发式图片裁切，避免裁切位置猜错后把几何图清掉。
- PDF 文本输出阶段再次规范化平方符号，使历史题库中 `x^2` / `cm2` 等也能显示为 `x²` / `cm²`。
- 答案卷保留 `标签` 与 `防呆动作`，删除 `拆解提示` 输出。

后续修正：

- 当前数据模型仅保存整题图片 `image_url`，没有独立的图形区域图片。要同时稳定满足“绝不重复题干图片”与“只保留图形”，后续需新增单独框选并保存 `figure_image_url` 的能力。
- 若 PDF 中所有图形都不显示，问题更可能发生在 PDF 图片嵌入层，而不是题型判断层。`generatePdf` 已进一步改为 ASCIIHex 编码图片流，避免二进制图片流在自写 PDF 字符串中损坏。
- `generatePdf` 已移除裁切绘制命令，改用最简单的整图 XObject 绘制，并把图形显示高度提高到 320pt。
- `generatePdf` 已在图片解析失败时把 `图形参考：图片读取失败（错误码）` 写进 PDF，并在云函数日志输出 `PDF question image probe` 与 `PDF figure image decision`，方便区分图片下载失败、格式不支持和 PDF 渲染失败。

已验证：

- `node --check cloudfunctions/generatePdf/index.js`
- `rg` 确认 `generatePdf` 不再输出 `ai_steps_cache` / `拆解提示`。

待真机/云端复测：

1. 重新部署 `cloudfunctions/generatePdf`。
2. 用包含集合图、几何图和纯文字题的组卷篮生成空白卷、答案卷。
3. 先确认图形题重新出现可答题图形；本轮取消二次裁切后，图片可能仍包含原题文字。
4. 确认答案卷只保留题干、标签、防呆动作和必要图形，不再显示拆解提示。
5. 若 PDF 出现 `图片读取失败`，查看括号内错误；若没有错误提示但图仍不显示，查看云函数日志里的 `embedded`、`width`、`height` 和 `mode=full-image`。

## 16. 裁剪交互简化

更新时间：2026-05-27 11:15

触发反馈：

- 当前框选裁剪不需要四个点都能拉动，矩形框选即可。
- 更符合真机操作的是拖动四条边调整题目范围。

已完成：

- `miniprogram/pages/intake/crop/index.js` / `index.ts`：裁剪交互从“四角点拖动”改为“四边拖动”。
- 画布上不再显示四个角点，改为显示上、下、左、右四个边中间的拖拽把手。
- 拖动任一边时保持裁剪框为矩形，并限制最小裁剪尺寸，避免拖成无效区域。
- `miniprogram/pages/intake/crop/index.wxml`：页面提示改为“拖动四边框住题目”。

已验证：

- `node --check miniprogram/pages/intake/crop/index.js`
- `rg` 确认旧的 `activePointId`、`findNearestPoint`、四角圆点绘制逻辑已移除。

待真机复测：

1. 重新编译小程序后进入裁剪页。
2. 分别拖动上、下、左、右四条边，确认框选范围可调整且仍为矩形。
3. 旋转 90 度后再次拖动四边，确认裁剪上传和 OCR 确认页正常。

## 17. OCR 几何字母间距与 PDF A4 组卷排版
更新时间：2026-05-27 11:45

触发反馈：
- OCR 识别后，几何对象里的字母被空格拆开，例如 `直线 A C`、`角 A B C`，阅读体验不符合数学题习惯。
- 组卷 PDF 需要按 A4 试卷方式排版，选择题和填空题不应强制分页；普通小题一页应尽量容纳 3-4 道，解答题一页容纳 1-2 道。
- 平方符号和几何图形仍需在 PDF 输出端兜底，避免历史题库数据没有重新 OCR 时仍显示旧格式。

已完成：
- `cloudfunctions/ocrQuestion/textNormalize.js`：补充几何字母紧凑规则，`直线 A C` -> `直线AC`，`角 A B C` -> `角ABC`，`三角形 A B C` -> `三角形ABC`。
- `cloudfunctions/generatePdf/index.js`：PDF 输出端也增加平方符号和几何字母紧凑兜底，旧题库无需重新扫描也能在 PDF 里得到更干净的展示。
- `cloudfunctions/generatePdf/index.js`：确认页面尺寸使用 A4 `/MediaBox [0 0 595 842]`，并将原先“一题一页”改为按题块连续排版。
- `cloudfunctions/generatePdf/index.js`：选择题、填空题、解答题只在题型变化时插入标题；选择题和填空题之间不再强制分页，空间不足时才换页。
- `cloudfunctions/generatePdf/index.js`：小题图片高度控制为 120pt，解答题图片高度控制为 210pt，优先保证同页题量，同时保留图形题可答题图形。
- `cloudfunctions/generatePdf/index.js`：题型判断统一转为数字，避免云端数据以字符串形式返回时 PDF 标题分组跑偏。

已验证：
- `node --check cloudfunctions/generatePdf/index.js`
- `node --check cloudfunctions/ocrQuestion/textNormalize.js`
- 本地样例验证：`直线 A C` -> `直线AC`，`角 A B C` -> `角ABC`，`三角形 A B C` -> `三角形ABC`，`AB2+CD2=x^2` -> `AB²+CD²=x²`，`sqrt9 time 2` -> `√9×2`。

待真机 / 云端复测：
1. 重新部署 `cloudfunctions/ocrQuestion` 和 `cloudfunctions/generatePdf`。
2. 用原题库中已有的图形题直接组卷，确认无需重新扫描也能看到平方和几何字母格式修正。
3. 生成包含选择题、填空题、解答题和图形题的空白卷，确认 A4 页面里小题能连续排版，图形题图片与题目匹配。
4. 若图形仍不显示，查看 PDF 内是否出现 `图片读取失败`；同时查看云函数日志里的 `PDF question image probe` 和 `PDF figure image decision`。

## 18. 图形区域单独裁剪与 PDF 优先引用
更新时间：2026-05-27 12:15

触发反馈：
- PDF 直接嵌入上传的整张题图虽然能保住几何图，但会重复显示题干，试卷观感不理想。
- 当前 OCR 结果没有稳定保存图形坐标，自动从整题图里猜测裁剪区域风险较高。
- “把图形单独画出来”需要结构化几何数据，现阶段没有线段、点、角、圆等可可靠重建的图形语义。

本轮方案：
- 采用“用户可选单独裁剪图形区域”的可控方案，而不是自动猜图或自动重画。
- 新增题目字段 `figure_image_url`，用于保存单独框选的几何图、集合图、坐标图。
- PDF 生成时优先使用 `figure_image_url`，没有时再回退 `image_url`，避免新题继续重复展示整张题图。

已完成：
- `miniprogram/pages/intake/crop/index.js` / `index.ts` / `index.wxml`：裁剪页新增 `mode=figure`，图形模式只保存图形截图并返回确认页，不触发 OCR。
- `miniprogram/pages/intake/confirm/index.js` / `index.ts` / `index.wxml` / `index.wxss`：确认页新增“裁剪图形”入口、图形预览和图形保存状态。
- `cloudfunctions/uploadQuestion/index.js`：保存错题时写入可选 `figure_image_url`。
- `cloudfunctions/generatePdf/index.js`：PDF 图片读取优先使用 `figure_image_url`，日志标记 `figure-image` 或 `full-image-fallback`。
- `miniprogram/pages/feynman/stage/index.wxml`：费曼复述页优先展示 `figure_image_url`，没有时回退整题图。
- `miniprogram/types/schema.ts`、`miniprogram/types/intake.ts`、`miniprogram/services/question.ts`：补齐前端类型和 mock 数据字段。
- `cloudfunctions/generatePdf/index.js` 后续收紧：PDF 不再回退显示整题 `image_url`。没有 `figure_image_url` 时只提示“未单独裁剪图形区域”，避免重复显示原题。
- `cloudfunctions/uploadQuestion/index.js` 与确认页保存动作增加 `figure_image_url` 日志，便于确认单独图形是否真正写入题库。

已验证：
- `node --check miniprogram/pages/intake/crop/index.js`
- `node --check miniprogram/pages/intake/confirm/index.js`
- `node --check cloudfunctions/uploadQuestion/index.js`
- `node --check cloudfunctions/generatePdf/index.js`

待真机 / 云端复测：
1. 重新编译小程序，录入一道带几何图的题。
2. 在确认页点击“裁剪图形”，只框住图形后保存，确认返回确认页能看到图形预览。
3. 保存错题后生成 PDF，确认该题只显示 OCR 题干 + 单独图形截图，不再重复整题图。
4. 对旧题库中没有 `figure_image_url` 的题，PDF 不再显示整题图，只提示未单独裁剪图形区域；可在题库列表使用“补图形 / 重裁图形”给旧题补写单独图形。
5. 若仍看到整题图，优先确认 `generatePdf` 是否已重新部署，再看云函数日志 `PDF figure image decision` 中的 `mode` 是否为 `figure-image`。

## 19. 旧题补图形与平行四边形符号修复
更新时间：2026-05-27 13:10

触发反馈：
- OCR 没有稳定识别平行四边形符号，`parallelogram A B C D`、`平行 四边形 A B C D` 等格式需要规整。
- 已经单独裁剪图形后，PDF 仍显示“未单独裁剪图形区域”，说明旧题记录里没有写入 `figure_image_url`。
- 用户希望不重新上传整题，也能把几何图放回错题卷。

已完成：
- `cloudfunctions/ocrQuestion/textNormalize.js`：新增 `parallelogram` -> `▱`，并规整 `平行 四边形`、`平行四边形 A B C D`、`▱ A B C D` 为紧凑写法。
- `cloudfunctions/generatePdf/index.js`：PDF 文本端同步补平行四边形兜底，并兼容读取 `figure_image_url`、`figureImageUrl`、`figure_file_id`。
- `cloudfunctions/updateQuestionFigure/index.js`：新增云函数，用于给已有错题更新单独图形 `figure_image_url`。
- `miniprogram/pages/library/index.*`：题库卡片新增“补图形 / 重裁图形”入口，先下载原题图，再进入裁剪页。
- `miniprogram/pages/intake/crop/index.js` / `index.ts`：图形裁剪模式支持带 `questionId`，裁剪上传后直接调用 `updateQuestionFigure` 更新旧题。

已验证：
- `node --check cloudfunctions/ocrQuestion/textNormalize.js`
- `node --check cloudfunctions/generatePdf/index.js`
- `node --check cloudfunctions/updateQuestionFigure/index.js`
- `node --check miniprogram/pages/intake/crop/index.js`
- `node --check miniprogram/pages/library/index.js`
- 本地样例验证：`parallelogram A B C D` -> `▱ABCD`，`平行 四边形 A B C D` -> `平行四边形ABCD`，`▱ A B C D` -> `▱ABCD`。

待真机 / 云端复测：
1. 部署新云函数 `updateQuestionFigure`，并重新部署 `ocrQuestion`、`generatePdf`。
2. 重新编译小程序，进入题库，选择一条旧几何题点击“补图形”。
3. 只框选图形区域保存，确认题库卡片状态变为“已保存单独图形”。
4. 把该题加入组卷并重新生成 PDF，确认不再显示“未单独裁剪图形区域”，而是显示裁剪后的图形。

## 20. 图形裁剪清底处理
更新时间：2026-05-27 13:35

触发反馈：
- 单独裁剪后的图形已经能出现在 PDF，但原图纸面、阴影或灰底会像照片块一样贴在试卷上，视觉上比较突兀。

已完成：
- `miniprogram/pages/intake/crop/index.js` / `index.ts`：仅在 `mode=figure` 图形裁剪导出前做清底处理。
- 清底策略：接近白色或浅灰低饱和背景转为纯白；较深线条保留并适度加深，减少 PDF 中的灰底照片感。
- 整题裁剪和 OCR 上传不受影响，避免影响题干识别质量。
- 后续增强：修正高 DPR 画布下清底区域坐标；强二值化会误清中灰线条，已回调为保线优先的温和清底。

已验证：
- `node --check miniprogram/pages/intake/crop/index.js`

待真机 / 云端复测：
1. 重新编译小程序。
2. 对已有图形题点击“重裁图形”，重新框选并保存。
3. 重新生成 PDF，确认图形背景更接近白底，线条仍清晰。
4. 若仍有灰底，优先检查是否重新裁剪并保存了新图形；后续可考虑提供“原图 / 温和清底 / 强清底”三档开关。

## 21. 启动静默登录与 openid 无扰获取
更新时间：2026-05-27 14:05

触发反馈：
- 需要确认小程序是否加入 `Taro.login`，以及是否能静默获取微信用户 `openid`。

结论：
- 当前项目不是 Taro 登录链路，没有 `Taro.login` / `wx.login`。
- 云开发登录云函数 `login` 通过 `cloud.getWXContext()` 无扰获取 `OPENID`，不需要头像昵称授权。

已完成：
- `miniprogram/app.js` / `app.ts`：小程序启动后调用 `login` 云函数做静默登录，并缓存 `user.current`。
- `miniprogram/services/user.ts`：新增登录 Promise 复用与缓存读取，避免重复请求。
- `miniprogram/pages/home/index.js`、`miniprogram/pages/profile/index.js`：改为复用 `globalData.user` / `loginReady`，不再各自重复调用 `login`。
- 未新增任何用户授权弹窗；`feynman` 页的 `wx.authorize` 仅用于录音权限，与登录 openid 无关。

已验证：
- `node --check miniprogram/app.js`
- `node --check miniprogram/pages/home/index.js`
- `node --check miniprogram/pages/profile/index.js`
- `rg` 确认没有 `Taro.login`、`wx.login`、`getUserProfile`、`getUserInfo` 登录授权链路。

待真机 / 云端复测：
1. 重新编译小程序。
2. 冷启动进入首页，确认不弹微信授权。
3. 查看首页/我的页余额是否来自 `login` 云函数返回用户。
4. 若仍提示未登录，优先确认 `login` 云函数是否部署到当前云环境。

## 22. 图形清底、右侧排版与自动定位
更新时间：2026-05-27 14:45

触发反馈：
- 图形清底仍有灰底，且简单阈值会出现局部清理不均匀。
- PDF 中图形希望放在题目右侧，与题干之间保留约一行行距。
- 不希望每次上传题目都完全手动单独截图，希望能自动定位图形区域。

方案说明：
- 不采用人像去底。人像去底依赖主体分割，适合人物/物体，不适合试卷里的线框几何图。
- 改为文档扫描式局部自适应清底：按小区域估计纸面亮度，再根据“局部背景 - 当前像素”的差异判断线条，处理阴影不均匀比全局阈值更稳。
- 自动定位先采用启发式：在图形裁剪页打开时分析深色线条密度，优先框选题图右侧/下半区的疑似图形区域；仍保留四边拖动微调，避免误裁后不可控。

已完成：
- `miniprogram/pages/intake/crop/index.js` / `index.ts`：清底算法升级为局部背景估计，替代简单全局阈值。
- `miniprogram/pages/intake/crop/index.js` / `index.ts`：图形模式初始化时自动尝试定位图形裁剪框。
- `cloudfunctions/generatePdf/index.js`：PDF 中题干和作答区保留左侧，图形缩放后放在右侧；图形顶部相对题干下移一行，减少拥挤。

已验证：
- `node --check miniprogram/pages/intake/crop/index.js`
- `node --check cloudfunctions/generatePdf/index.js`
- `node --check miniprogram/pages/intake/confirm/index.js`

待真机 / 云端复测：
1. 重新编译小程序，并重新部署 `generatePdf`。
2. 从题库点击“重裁图形”，确认打开裁剪页后裁剪框是否自动落在图形附近。
3. 保存后重新生成 PDF，确认图形在右侧，且灰底比上一版更均匀。
4. 若自动定位框偏差较大，继续使用四边拖动微调；后续可再做“自动保存图形”但需要更多样本避免误裁。

## 23. 自动提取图形与清底算法再优化
更新时间：2026-05-27 15:20

触发反馈：
- 图形清底只清掉一部分，背景不均匀，需要确认是否采用人像去底以及是否有更合适方式。
- PDF 中图形应放到题目右侧，和题干保留约一行行距。
- 不希望每次上传题目都必须手动单独截图，希望能自动定位截图。

方案说明：
- 不采用人像去底。当前场景是试卷纸面上的线框图、坐标图、集合图，人像分割模型不适合细线条和纸面阴影，容易把几何线条当背景抹掉。
- 改为文档扫描类处理：按小块采样亮度，并取高亮分位数估计局部纸面背景，再用“局部背景 - 当前像素”的差值保留线条。
- 自动截图采用启发式定位：OCR 成功后，如果题干包含“如图、几何、集合、坐标、角、圆、平行四边形”等含图关键词，就在隐藏 canvas 中自动寻找疑似图形连通区域、清底、上传并写入 `figureImageUrl`。
- 自动提取失败不阻断流程，仍保留“裁剪图形 / 重新裁剪”的手动入口。

已完成：
- `miniprogram/pages/intake/crop/index.js` / `index.ts`：图形清底从平均亮度改为高亮分位数估计背景，增强阴影不均匀时的稳定性，同时降低保线阈值，避免浅灰线条被擦掉。
- `miniprogram/pages/intake/confirm/index.js` / `index.ts`：识别题目成功后自动判断是否为含图题，并尝试自动定位、清底、上传单独图形。
- `miniprogram/pages/intake/confirm/index.wxml` / `index.wxss`：新增隐藏 `figureDetectCanvas`，图形自动提取时显示 loading，并防止用户在图形尚未上传完成时直接保存。
- `cloudfunctions/generatePdf/index.js`：继续保持图形右侧排版，题干和作答区在左侧，图形顶部相对题干下移约一行。

已验证：
- `node --check miniprogram/pages/intake/confirm/index.js`
- `node --check miniprogram/pages/intake/crop/index.js`
- `node --check cloudfunctions/generatePdf/index.js`

待真机 / 云端复测：
1. 重新编译小程序，并重新部署 `generatePdf`。
2. 上传一张含几何图或集合图的新题，先点击“识别题目”。
3. 观察确认页是否自动出现“正在自动定位并清理图形”，完成后是否显示单独图形预览。
4. 如果自动截得不准，点“重新裁剪”微调四边后保存。
5. 保存题目并生成 PDF，确认图形在右侧、题干不重复、背景更接近白底。

## 24. 图形流程改为原样裁剪
更新时间：2026-05-27 15:45

触发反馈：
- 真机流程里仍表现为清除背景模式，容易把几何线条、浅色辅助线或集合边界一起清掉。
- 当前优先目标是把题目图形完整放进错题卷，清底美化先暂停。

本次调整：
- `miniprogram/pages/intake/confirm/index.js` / `index.ts`：自动提取图形只做定位、裁剪、上传，不再调用清底处理。
- `miniprogram/pages/intake/crop/index.js` / `index.ts`：手动图形裁剪保存时保留原样裁剪内容，不再导出前清底。
- `miniprogram/pages/intake/confirm/index.wxml`：状态文案从“自动定位并清理图形”改为“正在自动定位图形”。

已验证：
- `node --check miniprogram/pages/intake/confirm/index.js`
- `node --check miniprogram/pages/intake/crop/index.js`

待真机复测：
1. 重新编译小程序。
2. 上传或从题库重裁一条带图题，确认单独图形预览保留原始线条和背景。
3. 生成 PDF，确认图形进入题目右侧且不再出现清底导致线条丢失。

## 25. 图形改为用户单独选取
更新时间：2026-05-27 16:10

触发反馈：
- 自动图形识别不稳定，容易误裁或漏裁。
- 需要采用“识别题干 + 单独选取图形”的组合方式，并给用户明确提示，避免不知道图形按钮用途或漏选。

本次调整：
- `miniprogram/pages/intake/confirm/index.js` / `index.ts`：停止自动图形提取触发，确认页只做含图题提示和保存前提醒。
- `miniprogram/pages/intake/confirm/index.wxml` / `index.wxss`：图形区域文案改为“选取图形 / 重选图形”，新增说明：几何、集合、坐标图题需要单独选图形，PDF 会使用识别题干加单独图形组合。
- `miniprogram/pages/intake/crop/index.js` / `index.ts`：图形裁剪页不再自动猜图形框，默认由用户拖动四边手动框选。
- `miniprogram/pages/intake/crop/index.wxml` / `index.wxss`：图形裁剪页新增提示，只框住图形，不要框题干文字。

已验证：
- `node --check miniprogram/pages/intake/confirm/index.js`
- `node --check miniprogram/pages/intake/crop/index.js`

待真机复测：
1. 上传含图题，先完成 OCR 题干识别。
2. 确认页点击“选取图形”，只框住图形区域并保存。
3. 未选图形直接点“确认题型”时，含图关键词题目应弹窗提醒先选图形。
4. 生成 PDF，确认显示为识别题干加单独图形，不重复整张原题图。
