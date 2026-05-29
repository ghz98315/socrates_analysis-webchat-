# 当前进度快照

更新时间：2026-05-27 20:31
当前节点：M12 全局调试 / 提审前回归阶段。主学习闭环已跑通到“录入真实错题 -> 裁剪/旋转 -> OCR -> 保存错题 -> 苏格拉底拆解 -> 防呆诊断 -> 生成复习计划 -> 费曼裁判 -> 更新复习结果 -> 题库组卷 -> PDF 图文生成 -> 微信分享”。本地最新 checkpoint 为 `d22dad5 checkpoint: manual figure selection flow`，本轮核心进展是题目图形分层处理：OCR 题干与图形区域拆分，用户在确认页单独选取图形，题库保存 `figure_image_url`，PDF 和费曼页优先引用单独图形，旧题可在题库补图形 / 重裁图形。ASR 代码链路已完成但真机仍卡在腾讯云 ASR 密钥鉴权；图形分层方案已通过本地语法检查，待重新编译小程序、部署相关云函数后做真机和 PDF 回归。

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
15. 题目图形分层处理已完成本地代码链路：识别题干后单独选取图形，保存 `figure_image_url`，组卷 PDF 使用“OCR 题干 + 单独图形”组合，不再默认重复整张原题图。

## 3. 当前待闭环事项

当前待闭环有两类：一是最新图形分层处理还需要真机 / 云端复测；二是 ASR 云端鉴权仍未打通。ASR 不是前端录音、云存储上传、音频下载或内容安全问题。真机日志已证明录音文件可生成并上传，`asrTranscript` 可下载音频，失败发生在腾讯云 ASR SDK 签名校验阶段：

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

## 26. 图形分层处理当前收口
更新时间：2026-05-27 20:31

本地依据：
- 最新本地提交：`d22dad5 checkpoint: manual figure selection flow`。
- 当前仓库未配置 git remote；本次进度按本地 git 与工作树确认。
- 工作树当前无未提交差异。

当前结论：
- 图形题处理已经从“整张题图混排”改为“题干 OCR 文本 + 单独图形”的分层方案。
- 新题录入时，确认页负责展示“选取图形 / 重选图形”入口；含图关键词题目在保存前会提醒用户先单独选图形，但允许用户选择仍然保存。
- 图形裁剪页在 `mode=figure` 下只保存用户框选的图形区域，不触发 OCR；当前默认由用户手动拖动四边框选，不再把自动识别图形作为主流程。
- 错题保存时写入 `figure_image_url`；旧题可从题库卡片进入“补图形 / 重裁图形”，并通过 `updateQuestionFigure` 云函数补写该字段。
- PDF 生成只读取独立图形字段：优先兼容 `figure_image_url`、`figureImageUrl`、`figure_file_id`；没有单独图形时提示“未单独裁剪图形区域”，不再回退展示整张 `image_url`。
- 费曼复述页优先展示 `question.figure_image_url`，没有时才回退整题图，保证复述阶段仍能看到必要图形。

已完成代码链路：
- `miniprogram/pages/intake/confirm/index.js` / `index.ts` / `index.wxml` / `index.wxss`：图形区域提示、选取入口、保存前提醒、`figure_image_url` 随错题保存。
- `miniprogram/pages/intake/crop/index.js` / `index.ts` / `index.wxml` / `index.wxss`：图形模式、四边框选、图形上传、旧题补图形回写。
- `cloudfunctions/uploadQuestion/index.js`：保存新题时写入可选 `figure_image_url`。
- `cloudfunctions/updateQuestionFigure/*`：新增旧题图形更新云函数。
- `cloudfunctions/generatePdf/index.js`：PDF 图文分层，题干 / 作答区在左，独立图形在右；不再默认嵌入整题图。
- `miniprogram/pages/library/index.*`：题库卡片展示图形保存状态，并提供补图形 / 重裁图形入口。
- `miniprogram/pages/feynman/stage/index.wxml` / `index.wxss`：复述页优先展示独立图形。
- `miniprogram/types/schema.ts`、`miniprogram/types/intake.ts`、`miniprogram/services/question.ts`：补齐 `figure_image_url` / `figureImageUrl` 类型与服务字段。

已验证：
- `node --check miniprogram/pages/intake/confirm/index.js`
- `node --check miniprogram/pages/intake/crop/index.js`
- `node --check cloudfunctions/uploadQuestion/index.js`
- `node --check cloudfunctions/updateQuestionFigure/index.js`
- `node --check cloudfunctions/generatePdf/index.js`
- `node --check miniprogram/pages/library/index.js`

待真机 / 云端复测：
1. 重新编译小程序，并部署 `uploadQuestion`、`updateQuestionFigure`、`generatePdf`。
2. 新录入一条含几何 / 集合 / 坐标图的题，完成 OCR 后点击“选取图形”，只框住图形区域并保存。
3. 未选图形时直接确认题型，确认含图题会弹窗提醒先选图形。
4. 保存后进入题库，确认卡片显示已保存单独图形。
5. 对旧题点击“补图形 / 重裁图形”，确认能通过 `updateQuestionFigure` 写回 `figure_image_url`。
6. 重新组卷生成 PDF，确认每题只显示 OCR 题干 + 单独图形，且图形位于题目右侧，不重复整张原题图。

## 27. 三角形符号与 PDF 图形对齐修复
更新时间：2026-05-27 20:45

触发反馈：
- OCR / PDF 中三角形符号不能稳定识别，`triangle ABC`、`\triangle ABC`、`Delta ABC`、`∆ABC`、`ΔABC` 等格式需要统一成 `△ABC`。
- 有图形的题目，PDF 中图形需要统一放在题干右侧，并与题干首行平齐。

已完成：
- `cloudfunctions/ocrQuestion/textNormalize.js`：补齐 `triangle`、`bigtriangleup`、`bigtriangle`、`texttriangle`、`Delta`、`∆`、`Δ` 到 `△` 的归一化；同时修复 `angle` 规则误匹配 `triangle` 后半段导致 `tri∠` 的问题。
- `cloudfunctions/ocrQuestion/textNormalize.js`：补齐 `三角 形 A B C`、`△ A B C`、`△ABC`、`∠ABC` 等几何字母紧凑规则。
- `cloudfunctions/generatePdf/index.js`：PDF 文本端同步三角形符号兜底，旧题库无需重新 OCR 也能在 PDF 中显示为 `△ABC`。
- `cloudfunctions/generatePdf/index.js`：PDF 图形右侧排版从“相对题干下移一行”改为图形顶边与题干首行平齐。

已验证：
- `node --check cloudfunctions/ocrQuestion/textNormalize.js`
- `node --check cloudfunctions/generatePdf/index.js`
- 本地样例验证：`triangle A B C`、`\triangle ABC`、`Delta A B C`、`∆ A B C`、`ΔABC` 均归一为 `△ABC`；`angle A B C` 与 `\angle ABC` 均归一为 `∠ABC`；`求证: triangle ABE cong triangle FCB` 归一为 `求证：△ABE≌△FCB`。

待真机 / 云端复测：
1. 重新部署 `ocrQuestion` 与 `generatePdf`。
2. 用包含三角形符号的题重新 OCR，确认确认页题干显示为 `△ABC`。
3. 用历史题库里包含 `triangle` / `Delta` 文本的题直接组卷，确认 PDF 端也能兜底显示 `△ABC`。
4. 生成含单独图形的 PDF，确认图形位于题干右侧且顶边与题干首行平齐。

## 28. PDF 本地验证测试
更新时间：2026-05-28 00:20

本次目标：
- 接上最新进度，优先验证 PDF 图文分层、三角形/角符号兜底和图形右侧对齐。
- 当前仓库仍未配置 git remote，因此“最新进度”以本地 `master` 与工作树为准。

本次发现并修复：
- PDF 端已能把 `triangle` / `Delta` 等归一为 `△`，但历史题库若含 `angle A B C`，PDF 端原本不会兜底为 `∠ABC`。
- 已在 `cloudfunctions/generatePdf/index.js` 补齐 PDF 文本端 `\angle` / `angle` 到 `∠` 的归一化，保证历史 OCR 文本直接组卷时也能修正角符号。

已验证：
- `node --check cloudfunctions/ocrQuestion/textNormalize.js`
- `node --check cloudfunctions/generatePdf/index.js`
- OCR 归一化样例通过：`triangle A B C`、`\triangle ABC`、`Delta A B C`、`∆ A B C`、`ΔABC` 均输出 `△ABC`；`angle A B C`、`\angle ABC` 均输出 `∠ABC`；`求证: triangle ABE cong triangle FCB` 输出 `求证：△ABE≌△FCB`。
- PDF mock 验证通过：`normalizeMathDisplayText` 将 `Delta A B C`、`triangle DEF`、`∆GHI`、`ΔJKL`、`angle A B C`、`x^2` 分别兜底为 `△ABC`、`△DEF`、`△GHI`、`△JKL`、`∠ABC`、`x²`。
- PDF mock 验证通过：生成内存 PDF buffer，确认 `%PDF-1.4` header、`xref`、`/XObject` 图片资源和 `%%EOF` 均存在。
- PDF mock 验证通过：含 `figure_image_url` 的题目图形被放到右侧，坐标为 `imageX=365`，并满足 `imageY = block.y - imagePlacement.height`，即图形顶边与题干首行平齐。
- PDF mock 验证通过：旧题有 `image_url` 但没有独立图形字段时，PDF 题目行会出现“图形参考：未单独裁剪图形区域”，不会回退嵌入整张原题图。

未完成 / 待真机云端复测：
1. 重新部署 `ocrQuestion` 与 `generatePdf`。
2. 用包含 `triangle` / `Delta` / `angle` 的真实题重新 OCR，确认确认页和 PDF 均显示为 `△ABC` / `∠ABC`。
3. 用含单独图形的真实题生成 PDF，确认微信预览里图形在题干右侧且顶边与首行平齐。
4. 用旧题库中没有 `figure_image_url` 的题生成 PDF，确认只显示“未单独裁剪图形区域”，不重复整张原题图。
5. 本地尝试写出样例 PDF 到 `D:\tmp` 时遇到 `EPERM`，因此本轮只完成内存 PDF buffer 结构验证；真机预览仍是最终验收依据。

## 29. CloudBase AI 替代 DeepSeek 接入
更新时间：2026-05-28 00:55

触发背景：
- 用户确认 CloudBase / 混元大模型资源当前到年底可免费使用，期望替代 DeepSeek，降低外部 API Key、出站网络和额度成本。
- 小程序原生初始化已使用当前云环境 `cloud1-d5ga1grol18340e23`；前端 `wx.cloud.init` 不需要额外调整。

本次实现：
- `cloudfunctions/aiSocratic/deepseek.js`：改为可切换模型 provider，默认优先调用 CloudBase AI，使用 `@cloudbase/node-sdk` 的 `app.ai().createModel(...).generateText(...)`。
- `cloudfunctions/aiSocratic/deepseek.js`：默认 provider 为 `cloudbase`，默认模型为 `hy3-preview`；可通过环境变量 `CLOUDBASE_AI_PROVIDER`、`CLOUDBASE_AI_MODEL`、`AI_PROVIDER` 调整。
- `cloudfunctions/aiSocratic/deepseek.js`：保留 DeepSeek 调用作为回退；当 CloudBase AI 失败且存在 `DEEPSEEK_API_KEY` 时自动 fallback 到 DeepSeek。设置 `AI_DISABLE_FALLBACK=1` 可关闭回退。
- `cloudfunctions/judgeFeynman/index.js`：费曼裁判同样接入 CloudBase AI provider，避免苏格拉底拆解和裁判链路使用不同模型来源。
- `cloudfunctions/aiSocratic/package.json` / `cloudfunctions/judgeFeynman/package.json`：新增 `@cloudbase/node-sdk` 依赖。
- 云函数业务入口未改：前端仍调用 `aiSocratic`、`judgeFeynman`，保留登录校验、内容安全、缓存、题目归属校验和 AI 额度扣减链路。

当前默认行为：
- 不设置环境变量时，优先走 CloudBase AI：`CLOUDBASE_AI_PROVIDER=cloudbase`、`CLOUDBASE_AI_MODEL=hy3-preview`。
- 如需强制继续使用 DeepSeek，可设置 `AI_PROVIDER=deepseek` 并保留 `DEEPSEEK_API_KEY`。
- 如需按用户前端示例切换到 `hunyuan-v3` provider，可在云函数环境变量中设置 `CLOUDBASE_AI_PROVIDER=hunyuan-v3`、`CLOUDBASE_AI_MODEL=hy3-preview` 后复测。

已验证：
- `node --check cloudfunctions/aiSocratic/deepseek.js`
- `node --check cloudfunctions/aiSocratic/index.js`
- `node --check cloudfunctions/judgeFeynman/index.js`
- 本地 fallback 验证：`AI_PROVIDER=deepseek` 且无 `DEEPSEEK_API_KEY` 时，`generateSocraticSteps` 可返回本地兜底三段提示，并通过 `validateSteps`。

待云端验证：
1. 在微信开发者工具中为 `aiSocratic`、`judgeFeynman` 安装依赖并重新上传部署。
2. 确认云环境已开通 AI+，并可使用 `hy3-preview`。
3. 部署后用真实错题调用 `aiSocratic`，确认返回可解析 JSON，字段为 `knowledge_point`、`breakthrough`、`pitfall`。
4. 用真实费曼复述调用 `judgeFeynman`，确认返回可解析 JSON，字段为 `is_passed`、`feedback`。
5. 若 CloudBase AI 云函数侧 provider 名称与前端示例要求不一致，优先通过环境变量尝试 `CLOUDBASE_AI_PROVIDER=hunyuan-v3`。

## 30. 多小题识别与分行处理
更新时间：2026-05-28 01:25

触发背景：
- 初三阶段大题常见 3-4 个小问，当前系统此前只把整道题作为一段 `ocr_content` 处理，AI、费曼、PDF 都无法区分小问。
- 用户要求小问要单独起一行，便于后续分开处理。

本次实现：
- 新增小题识别工具：`miniprogram/utils/subQuestions.js` 与 `cloudfunctions/uploadQuestion/subQuestions.js`。
- 支持识别常见编号：`（1）`、`(1)`、`1.`、`1．`、`1、`、`①②③`、中文数字 `（一）` 等。
- 小问识别不再只看编号，还会做语义判定：只有编号段包含“求、证明、求证、作图、画出、判断、说明、计算、写出、求长度/面积/数量/坐标/解析式”等作答意图时，才会进入 `sub_questions`。
- 如果编号段只是提供条件，如 `（1）AB=AC`、`（2）AD⊥BC`、`（3）点D在BC上`，不会被当成小问；这些内容仍保留在公共题干里。
- 确认页 OCR 文本变化时实时识别 `subQuestions`，并显示“已识别 X 个小问，保存时会单独成行”。
- `uploadQuestion` 保存时自动兜底识别 `sub_questions`，并把 `ocr_content` 格式化为公共题干 + 每小问单独一行。
- 类型层新增 `SubQuestion` 与 `Question.sub_questions`。
- `aiSocratic` 调用时带入小题清单，prompt 会提示模型优先围绕多小问的共同入口或具体小问来生成提示。
- `judgeFeynman` 调用时带入小题清单，允许学生只讲其中一小问时也能按该小问入口裁判。
- `generatePdf` 在存在 `sub_questions` 时按小问逐行输出：公共题干作为题目首行，小问用 `（1）...`、`（2）...` 单独换行。

已验证：
- `node --check miniprogram/utils/subQuestions.js`
- `node --check cloudfunctions/uploadQuestion/subQuestions.js`
- `node --check miniprogram/pages/intake/confirm/index.js`
- `node --check cloudfunctions/uploadQuestion/index.js`
- `node --check cloudfunctions/generatePdf/index.js`
- `node --check cloudfunctions/aiSocratic/deepseek.js`
- `node --check cloudfunctions/aiSocratic/index.js`
- `node --check cloudfunctions/judgeFeynman/index.js`
- `node --check miniprogram/pages/analyze/socratic/index.js`
- `node --check miniprogram/pages/feynman/stage/index.js`
- 本地样例验证：`（1）求...（2）证明...（3）求...`、`①求...②求...③当...求...`、`1. AB=AC 2. D为BC中点 3. 求证... 4. 求...` 均符合预期；纯条件编号不会被拆成小问，真正要求作答的小问会单独成行。

当前边界：
- 目前不会把多小问拆成多条独立错题记录，仍然是一道大题一条记录，只是在记录内保留 `sub_questions`。
- 当前确认页只展示识别结果，不支持逐小问勾选“只错第几问”；后续可加选择状态，让 AI、复习、PDF 只围绕勾选小问。
- 对 OCR 把编号识别丢失、作答动词识别错误或条件/问题混排严重错乱的情况，仍需用户在确认页手动补成 `（1）求...（2）证明...` 这类格式。

待真机 / 云端复测：
1. 重新编译小程序，部署 `uploadQuestion`、`aiSocratic`、`judgeFeynman`、`generatePdf`。
2. 录入一张含 3-4 个小问的初三解答题，确认页应显示已识别小问列表。
3. 保存后检查题库与本地 latest question 是否带 `sub_questions`。
4. 进入苏格拉底拆解，确认提示能围绕多小问共同入口或具体小问展开。
5. 进入费曼裁判，确认只讲某一小问时反馈仍合理。
6. 生成 PDF，确认每小问独立换行，便于学生分开作答。

## 31. 选择题选项 A/B/C/D 分行处理
更新时间：2026-05-28 01:45

触发背景：
- 选择题 OCR 经常把题干和 `A/B/C/D` 选项挤成一段，确认页、AI 和 PDF 难以区分题干与候选答案。
- 用户要求选项 `A/B/C/D` 单独列为一行，便于区分。

本次实现：
- 新增选项识别工具：`miniprogram/utils/questionOptions.js` 与 `cloudfunctions/uploadQuestion/questionOptions.js`。
- 支持识别 `A. B. C. D.`、`A．B．C．D．`、`A、B、C、D、`，同时兼容小写 `a/b/c/d`。
- 确认页 OCR 文本变化时实时识别 `options`，并展示“已识别 X 个选项，保存时会单独成行”。
- `uploadQuestion` 保存选择题时自动兜底识别 `options`，并把 `ocr_content` 格式化为题干 + 选项逐行。
- 类型层新增 `QuestionOption` 与 `Question.options`。
- `aiSocratic` 和 `judgeFeynman` 会把选项清单传给模型，prompt 明确说明 A/B/C/D 是候选答案，不要当作题干条件。
- `generatePdf` 在选择题存在 `options` 时按选项逐行输出。

已验证：
- `node --check miniprogram/utils/questionOptions.js`
- `node --check cloudfunctions/uploadQuestion/questionOptions.js`
- `node --check miniprogram/pages/intake/confirm/index.js`
- `node --check cloudfunctions/uploadQuestion/index.js`
- `node --check cloudfunctions/generatePdf/index.js`
- `node --check cloudfunctions/aiSocratic/deepseek.js`
- `node --check cloudfunctions/aiSocratic/index.js`
- `node --check cloudfunctions/judgeFeynman/index.js`
- `node --check miniprogram/pages/analyze/socratic/index.js`
- `node --check miniprogram/pages/feynman/stage/index.js`
- 本地样例验证：`A. ... B. ... C. ... D. ...`、`a、... b、... c、... d、...` 可识别并格式化为每个选项单独一行；普通题干中的 `AB=AC` 不会误识别为选项。

待真机 / 云端复测：
1. 重新编译小程序，部署 `uploadQuestion`、`aiSocratic`、`judgeFeynman`、`generatePdf`。
2. 录入一张选择题，确认页应显示选项列表。
3. 手动修改 OCR 文本中的 A/B/C/D，确认选项列表实时刷新。
4. 保存后检查题库题干是否已经按选项分行。
5. 生成 PDF，确认 A/B/C/D 各独立一行。

## 32. PDF 题干图形改为右下方
更新时间：2026-05-28 01:55

触发背景：
- 用户要求题干中的独立图形不要放在题干首行右侧，而是放在题干右下方，更贴近真实试卷中“文字题干 + 右下图形”的版式。

本次实现：
- `cloudfunctions/generatePdf/index.js`：新增图形右下方锚点计算，根据题干文本行数计算题干底部位置，再将图形放到题干区域右下侧。
- `cloudfunctions/generatePdf/index.js`：保留 `imageX=365` 的右侧列位置，仅调整 `imageY`，避免影响已有左右分栏排版。
- `cloudfunctions/generatePdf/index.js`：图形位置仍受页面底部 `70pt` 保护，不会越出页面底部。

已验证：
- `node --check cloudfunctions/generatePdf/index.js`
- PDF mock 排版验证：同一题中图形 `imageY` 已低于原先“顶边与题干首行平齐”的位置，落到题干右下侧；示例输出 `imageY=634`，原首行对齐位置 `topAlignedY=648`。

待真机 / 云端复测：
1. 重新部署 `generatePdf`。
2. 用含独立图形的几何题生成 PDF，确认图形位于题干右下方，不遮挡题干和作答区。
3. 用多小问题和选择题各生成一次 PDF，确认新图形位置不会影响小问/选项分行。

## 33. 几何弧线/射线符号与图形字母噪声清理
更新时间：2026-05-28 02:05

触发背景：
- OCR 会把几何符号识别为 LaTeX 文本，例如 `\overrightarrow{AB}` 未转成可读的射线/弧线表达。
- OCR 题干有时会把图形中的点字母单独识别进文本，例如单独一行 `A B C D`，导致题干出现多余字符。

本次实现：
- `cloudfunctions/ocrQuestion/textNormalize.js`：新增几何符号归一化：
  - `\overrightarrow{AB}` / `\overleftarrow{AB}` -> `射线AB`
  - `\overleftrightarrow{AB}` -> `直线AB`
  - `\overline{AB}` -> `线段AB`
  - `\widehat{AB}` / `\overarc{AB}` / `\arc{AB}` / `\overset{\frown}{AB}` -> `弧AB`
- `cloudfunctions/ocrQuestion/textNormalize.js`：新增独立图形字母行清理，删除类似 `A B C D` 这种整行只包含图形点字母的 OCR 噪声。
- `cloudfunctions/generatePdf/index.js`：同步 PDF 端兜底归一化和噪声清理，保证历史题库无需重新 OCR 也能在 PDF 中得到较干净的文本。
- 清理规则保留正文语义，例如 `连接 A B。` 会保留并紧凑为 `连接AB。`；选择题选项 `A.` / `B.` 不会被当成图形字母噪声删除。

已验证：
- `node --check cloudfunctions/ocrQuestion/textNormalize.js`
- `node --check cloudfunctions/ocrQuestion/index.js`
- `node --check cloudfunctions/generatePdf/index.js`
- OCR 样例验证：`已知\overrightarrow{AB}与\overline{CD}，求\widehat{EF}的长度。\nA B C D\n连接 A B。` -> `已知射线AB与线段CD，求弧EF的长度。\n连接AB。`
- PDF 端同样样例验证通过，历史文本也能兜底显示 `射线AB`、`线段CD`、`弧EF` 并去掉独立字母行。

待真机 / 云端复测：
1. 重新部署 `ocrQuestion` 与 `generatePdf`。
2. 用包含弧、射线、线段符号的几何题重新 OCR，确认确认页题干显示为 `弧AB` / `射线AB` / `线段AB`。
3. 用图形中点字母较多的几何题 OCR，确认题干不再夹入单独的 `A B C D` 噪声行。
4. 生成 PDF，确认旧题库中的相关 LaTeX 文本也能被兜底修正。

## 34. 费曼提交裁判 loading 卡住排查
更新时间：2026-05-28 20:55

触发背景：
- 真机/开发者工具中点击“提交裁判”后按钮一直 loading，看起来没有真正提交完成。

定位结论：
- 前端确定问题：`judgeFeynman` 云函数如果正常返回 `{ ok: false }`，原逻辑只 `showToast` 和 `return`，没有执行 `this.setData({ isSubmitting: false })`，因此按钮会一直处于 loading。
- 云端潜在问题：CloudBase AI 接入后默认 provider 如果仍为 `cloudbase`，可能和当前可用示例 `createModel("hunyuan-v3") + model: "hy3-preview"` 不一致；另外云函数若未“云端安装依赖”部署，`@cloudbase/node-sdk` 会缺失并导致裁判失败。

本次修复：
- `miniprogram/pages/feynman/stage/index.js` / `index.ts`：裁判返回业务失败时立即清除 `isSubmitting`，避免 `{ ok: false }` 分支永久 loading。
- `miniprogram/pages/feynman/stage/index.js` / `index.ts`：新增 30 秒客户端保护，云函数长时间无响应时提示“裁判超时，请查看云函数日志”，并解除按钮 loading。
- `cloudfunctions/judgeFeynman/index.js` 与 `cloudfunctions/aiSocratic/deepseek.js`：默认 CloudBase AI provider 改为 `hunyuan-v3`，模型保持 `hy3-preview`，默认 SDK timeout 从 60 秒降为 20 秒。

已验证：
- `node --check miniprogram/pages/feynman/stage/index.js`
- `node --check cloudfunctions/judgeFeynman/index.js`
- `node --check cloudfunctions/aiSocratic/deepseek.js`

待真机 / 云端复测：
1. 在微信开发者工具中重新上传部署 `aiSocratic` 和 `judgeFeynman`，选择“云端安装依赖”。
2. 进入真实错题的费曼页，手动输入一段复述后提交裁判。
3. 若仍提示失败或超时，优先查看 `judgeFeynman` 云函数日志，确认是否是 AI+ 权限、`hunyuan-v3` provider、`hy3-preview` model 或依赖安装问题。

## 35. PDF 题干与图形同题块排版修复
更新时间：2026-05-28 21:15

触发背景：
- PDF 中含图题出现上下两题图形重叠，且图形与题干关系不符合预期；正常应是同一题块内题干在上，图形在题干下方。

定位结论：
- `generatePdf` 此前把图形按“题干右下方”绘制，但题块高度估算只取 `max(文字高度, 图片高度)`。
- 对多行题干来说，真实占用应至少包含“题干高度 + 图片高度 + 间距”。旧估算低估了题块高度，导致下一题提前开始，造成上下题图形重叠。

本次修复：
- `cloudfunctions/generatePdf/index.js`：含图题文字恢复正常行宽，题干不再为了右侧图片被压窄。
- `cloudfunctions/generatePdf/index.js`：图形位置改为题干行结束后的右下区域，即题干在图形上方。
- `cloudfunctions/generatePdf/index.js`：题块高度估算改为把题干行数、图形高度和间距计入，避免下一题压到上一题图形。

已验证：
- `node --check cloudfunctions/generatePdf/index.js`
- 本地布局探针验证：3 行题干、150pt 图形时，下一题起始位置在图形底部下方 22pt，不再重叠。

待真机 / 云端复测：
1. 重新部署 `generatePdf`。
2. 用连续两道含独立图形的题生成 PDF，确认两题图形不重叠。
3. 确认每道题中题干位于图形上方，图形仍属于同一题块，不跑到下一题区域。

## 36. MVP 收口：反馈奖励、产品介绍、跨设备复习与关键 UI 回归
更新时间：2026-05-29 21:30

触发背景：
- 内测前需要把用户反馈、奖励机制、产品介绍、跨设备复习清单和底部导航体验收口。
- 反馈奖励不能只按“写了字”发放，需要判断建议是否对系统改进有基本帮助。
- 组卷预览底部按钮、底部 Tab、图形选取入口和首页待复习清单仍有体验问题需要统一整理。

本次实现：
- 新增问题反馈页与 `submitFeedback` 云函数，反馈写入 `feedbacks` 集合。
- `submitFeedback` 增加基础有效性判断：无意义重复、测试内容、泛泛夸奖、只为领额度的内容不会保存，也不会发放奖励；有效反馈记录 `quality.reason` 与 `quality.matched_keywords`。
- 首次有效反馈奖励 20 次 AI 额度，通过 `users.feedback_reward_granted_at` 限制只发一次，并更新 `users.credit_balance`。
- 首页、设置页额度卡、设置页反馈入口和反馈页顶部均增加 `+20 次` 奖励露出。
- 诊断完成后增加一次性反馈邀请，用户可从完成场景直接进入反馈页。
- 新增产品介绍页，按 7 步流程展示：提取错题题目 -> 引导解题思路 -> 不直接给答案 -> 分析做错原因 -> 生成个人题库 -> 艾宾浩斯复习 -> 费曼学习复述。
- 新增 `listReviewLogs` 云函数，首页同时拉取云端题库和复习记录，支持跨设备显示所有当天及以前待复习清单。
- 确认页图形选取只在疑似图形题时展示，按钮居中，降低普通题混淆。
- 底部 Tab 改为不透明背景，顺序调整为：题库 / 错题录入 / 设置。
- 组卷预览底部按钮上移，降低与底部 Tab 重叠风险。
- 新增整理文档：`docs/2026-05-29-feedback-product-intro-and-review-sync.md`。

已验证：
- `node --check miniprogram/pages/home/index.js`
- `node --check miniprogram/pages/profile/index.js`
- `node --check miniprogram/pages/feedback/index.js`
- `node --check miniprogram/pages/product_intro/index.js`
- `node --check cloudfunctions/submitFeedback/index.js`
- `node --check cloudfunctions/listReviewLogs/index.js`
- `miniprogram/app.json`、`miniprogram/pages/feedback/index.json`、`miniprogram/pages/product_intro/index.json`、`miniprogram/pages/help/index.json` JSON 解析通过。
- 本地 checkpoint 已提交并推送到 GitHub：`5ada0ef checkpoint: complete mvp feedback and review polish`。

待真机 / 云端复测：
1. 在云数据库创建 `feedbacks` 集合。
2. 部署 `submitFeedback` 与 `listReviewLogs` 云函数。
3. 在微信开发者工具中检查产品介绍、反馈页、奖励入口、底部 Tab、组卷预览按钮位置。
4. 用真实账号提交有效反馈，确认首次奖励 20 次；再提交一次确认不重复奖励。
5. 提交“测试测试”“很好很好”“领额度”等无效反馈，确认不会保存和发奖，并提示重新提交。
6. 用两个设备登录同一微信用户，确认首页能跨设备显示当天待复习错题。
7. 用普通题和图形题分别录入，确认图形选取入口展示逻辑符合预期。
