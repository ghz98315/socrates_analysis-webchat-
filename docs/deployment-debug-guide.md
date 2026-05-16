# 错题攻克营 M12 部署与联调文档

版本：M12 实服务联调版  
更新时间：2026-05-14  
适用范围：微信原生小程序 + 微信云开发 + DeepSeek + 阿里云 OCR + 腾讯云 ASR

## 1. 当前已确认信息

- 小程序名称：错题攻克营
- AppID：`wxfc75bb469bdd92c1`
- 云环境 ID：`cloud1-d5ga1grol18340e23`
- 服务类别：教育工具
- 管理员权限：已开通
- DeepSeek：已准备接入，密钥只配置到云函数环境变量
- OCR：采用阿里云教育 OCR
- ASR：采用腾讯云语音识别

注意：所有 API Key、SecretKey、AccessKey 都不要写入代码、文档或前端配置，只放到云函数环境变量中。

## 2. 本地配置状态

### 2.1 project.config.json

已填写：

```json
"appid": "wxfc75bb469bdd92c1"
```

项目关键配置：

```json
"miniprogramRoot": "miniprogram/",
"cloudfunctionRoot": "cloudfunctions/",
"compileType": "miniprogram"
```

### 2.2 miniprogram/config/index.ts

已填写：

```ts
export const appConfig = {
  cloudEnvId: "cloud1-d5ga1grol18340e23",
  useMockWhenCloudUnavailable: true,
  defaultSubject: "math",
  initialAiCredit: 50
};
```

联调初期建议保留：

```ts
useMockWhenCloudUnavailable: true
```

当 13 个云函数全部部署并验证后，再改为：

```ts
useMockWhenCloudUnavailable: false
```

## 3. 云数据库初始化

在微信开发者工具或云开发控制台中创建集合：

```text
users
questions
review_logs
```

建议权限：

- 前端不直接读写数据库。
- 统一通过云函数读写。
- 生产前检查所有查询和写入都按 `openid` 隔离。

## 4. 云函数清单

当前已有 13 个云函数：

```text
login
contentSafety
deductAiCredit
ocrQuestion
uploadQuestion
aiSocratic
saveDiagnosis
createReviewLogs
judgeFeynman
updateReviewResult
listQuestions
buildPrintPreview
generatePdf
```

推荐部署顺序：

1. `login`
2. `contentSafety`
3. `deductAiCredit`
4. `uploadQuestion`
5. `ocrQuestion`
6. `aiSocratic`
7. `saveDiagnosis`
8. `createReviewLogs`
9. `judgeFeynman`
10. `updateReviewResult`
11. `listQuestions`
12. `buildPrintPreview`
13. `generatePdf`

## 5. 云函数依赖安装

在微信开发者工具里操作：

1. 打开项目 `D:\github\wechat_app\socra-analysis`
2. 左侧找到 `cloudfunctions`
3. 右键需要部署的云函数目录
4. 选择：

```text
上传并部署：云端安装依赖
```

重点使用“云端安装依赖”的云函数：

```text
ocrQuestion
aiSocratic
judgeFeynman
generatePdf
```

其中 `ocrQuestion` 新增了阿里云 OCR SDK 依赖，必须使用“云端安装依赖”。

## 6. 云函数环境变量

### 6.1 ocrQuestion

用途：阿里云教育 OCR，识别错题图片。

配置位置：

```text
云开发控制台 -> 云函数 -> ocrQuestion -> 配置 -> 环境变量
```

配置：

```text
OCR_PROVIDER=aliyun
ALIYUN_ACCESS_KEY_ID=你的新 AccessKey ID
ALIYUN_ACCESS_KEY_SECRET=你的新 AccessKey Secret
ALIYUN_OCR_ENDPOINT=ocr-api.cn-hangzhou.aliyuncs.com
ALIYUN_OCR_API=RecognizeEduQuestionOcr
```

可选 OCR API：

```text
RecognizeEduQuestionOcr
RecognizeEduPaperOcr
RecognizeEduFormula
```

MVP 推荐：

```text
RecognizeEduQuestionOcr
```

### 6.2 aiSocratic

用途：DeepSeek 生成苏格拉底三步提示。

配置：

```text
DEEPSEEK_API_KEY=你的新 DeepSeek API Key
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-v4-flash
DEEPSEEK_PRO_MODEL=deepseek-v4-pro
```

### 6.3 judgeFeynman

用途：DeepSeek 判断用户费曼复述是否通过。

配置：

```text
DEEPSEEK_API_KEY=你的新 DeepSeek API Key
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-v4-flash
```

### 6.4 ASR 云函数

用途：腾讯云语音识别，把录音转成文字。

当前状态：

- 腾讯云 ASR 已开通。
- 凭证需要配置到云函数环境变量。
- `cloudfunctions/asrTranscript` 已补齐腾讯云一句话识别调用。
- 费曼页运行态 JS 与 TS 源文件均已接入录音上传、`asrTranscript` 调用和手动输入兜底。

计划配置：

```text
TENCENT_SECRET_ID=你的新 SecretId
TENCENT_SECRET_KEY=你的新 SecretKey
TENCENT_ASR_REGION=ap-guangzhou
TENCENT_ASR_ENGINE_MODEL_TYPE=16k_zh
```

部署后验证：

1. 使用“上传并部署：云端安装依赖”部署 `cloudfunctions/asrTranscript`。
2. 进入费曼挑战，长按录音并松手结束。
3. 确认可返回可编辑转写文本。
4. 断开或错误配置 ASR 环境变量时，确认页面会回退到手动输入兜底。

## 7. 密钥安全要求

已经在聊天中出现过的密钥建议全部轮换：

- DeepSeek API Key
- 腾讯云 SecretId / SecretKey
- 阿里云 AccessKey ID / AccessKey Secret

轮换后：

- 不写入代码。
- 不写入文档。
- 不提交到仓库。
- 不放小程序前端。
- 只配置到云函数环境变量。

## 8. 主链路联调步骤

### 8.1 用户初始化

路径：

```text
我的
```

检查：

- 能进入页面。
- 显示默认 AI 额度 50。
- `users` 集合生成用户记录。
- 记录包含 `openid` 和 `credit_balance = 50`。

### 8.2 错题录入与裁剪

路径：

```text
工作台 -> 录入错题
```

检查：

- 可以打开相机或相册。
- 可以进入四点裁剪页。
- 可以拖动四个角点。
- 可以进入确认页。

### 8.3 OCR 识别

路径：

```text
确认错题 -> 识别题目
```

检查：

- `ocrQuestion` 云函数调用成功。
- 返回 `ocr_content`。
- 返回 `question_type`。
- 返回 `provider = aliyun`。
- 识别失败时能提示重试。

### 8.4 真假错题分流

路径：

```text
确认题型 -> 粗心失误 / 真不会
```

检查：

- 粗心失误写入 `questions.status = 0`。
- 真不会写入 `questions.status = 1`。
- 假性错题不进入题库。

### 8.5 苏格拉底拆解

路径：

```text
真不会 -> 苏格拉底拆解
```

检查：

- `aiSocratic` 调用 DeepSeek 成功。
- 三步提示按顺序解锁。
- AI 输出不直接给答案。
- 首次生成扣 1 次 AI 额度。
- 再次进入命中缓存，不重复扣费。

### 8.6 防呆诊断与复习计划

路径：

```text
苏格拉底三步完成 -> 防呆诊断 -> 保存
```

检查：

- 标签可选。
- 防呆动作可编辑。
- 保存后写入 `questions.tags` 和 `questions.anti_mistake_action`。
- 自动生成 4 条 `review_logs`。
- `ebbinghaus_step` 分别为 1、3、7、15。
- 重复保存不重复生成计划。

### 8.7 费曼挑战

路径：

```text
首页待复习 -> 费曼挑战
```

检查：

- 麦克风授权正常。
- 长按录音、松手结束。
- ASR 返回可编辑文本。
- 提交后 `judgeFeynman` 调用 DeepSeek。
- 通过时当前复习记录写为 `passed`。
- 失败时当前复习记录写为 `failed`，并新增 1 天后的复习记录。

### 8.8 题库与组卷

路径：

```text
题库 -> 加入组卷篮 -> 预览试卷
```

检查：

- 默认不展示假性错题。
- 可按关键词搜索。
- 可按状态筛选。
- 可按题型筛选。
- 预览页按题型排序。
- 可生成空白卷 PDF。
- 可生成答案卷 PDF。

## 9. 提审前检查

必须完成：

- AppID 已替换正式值。
- 云环境 ID 已填写。
- 13 个云函数全部部署。
- `users`、`questions`、`review_logs` 集合已创建。
- 内容安全接口可用。
- DeepSeek、OCR、ASR 都通过真实服务验证。
- 全链路至少跑通 3 道数学错题。
- 假性错题不进入题库和组卷。
- AI 输出不直接给答案。
- 用户输入、ASR 转写、AI 展示文本均过内容安全。
- 不同用户数据按 `openid` 隔离。

建议完成：

- iOS 真机测试。
- Android 真机测试。
- PDF 中文字体增强。
- 隐私协议和用户服务协议确认。
- 审核测试说明准备。

## 10. 本地文件级检查命令

在 PowerShell 中运行：

```powershell
$app = Get-Content miniprogram\app.json -Raw -Encoding UTF8 | ConvertFrom-Json
foreach ($p in $app.pages) {
  $base = Join-Path 'miniprogram' $p
  foreach ($ext in 'json','wxml','wxss','ts') {
    if (-not (Test-Path "$base.$ext")) { throw "$base.$ext missing" }
  }
}
'page files ok'
```

```powershell
$jsonFiles = @('project.config.json','project.private.config.json') + (Get-ChildItem -Path miniprogram,cloudfunctions -Recurse -Filter *.json | ForEach-Object { $_.FullName })
foreach ($file in $jsonFiles) {
  Get-Content $file -Raw -Encoding UTF8 | ConvertFrom-Json | Out-Null
}
'json parse ok'
```

## 11. 当前剩余开发项

必须继续：

- 新增 ASR 云函数，调用腾讯云语音识别。
- 费曼页录音结束后改为上传录音并调用 ASR 云函数。
- 云端部署并验证阿里云 OCR SDK 方法和返回结构。
- 云端配置 DeepSeek、阿里云 OCR、腾讯云 ASR 环境变量。

可后置：

- PDF 中文字体嵌入。
- PDF 图片排版增强。
- 题库标签筛选 UI。
