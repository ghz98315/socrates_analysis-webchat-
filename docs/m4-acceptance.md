# M4 验收说明：OCR 与题型判断

日期：2026-05-12

## 1. 本阶段范围

已实现：

- 新增 `ocrQuestion` 云函数。
- 云函数默认使用 mock OCR provider。
- 预留腾讯云教育 OCR provider。
- 预留阿里云教育场景 OCR provider。
- 云函数根据 OCR 文本规则判断题型：
  - 1 选择题
  - 2 填空题
  - 3 解答题
- 置信度低或文本过短时返回 `needs_llm_review = true`，为 DeepSeek 二次判定预留入口。
- 确认页可发起 OCR。
- 确认页展示 OCR 文本。
- 用户可手动修正 OCR 文本。
- 用户可手动修正题型。

未实现：

- 真实腾讯云 OCR 调用。
- 真实阿里云 OCR 调用。
- DeepSeek 二次题型判定。
- 将确认后的题目写入 `questions`。
- 真假错题分流。

这些从 M5/M6 或供应商密钥提供后继续。

## 2. 手工验收路径

1. 从首页点击“录入错题”。
2. 选择图片并完成裁剪。
3. 进入确认页。
4. 点击“识别题目”。
5. 页面展示 OCR 示例文本。
6. 页面展示题型选项。
7. 修改 OCR 文本。
8. 切换题型。
9. 点击“确认题型”，看到 M5 分流占位提示。

## 3. 云函数验收

部署 `ocrQuestion` 后调用：

```json
{
  "fileId": "mock-cloud://demo/question-image.jpg",
  "subject": "math"
}
```

预期返回：

```json
{
  "ok": true,
  "data": {
    "ocr_content": "...",
    "question_type": 3,
    "subject": "math",
    "confidence": 0.72,
    "provider": "mock",
    "needs_llm_review": true
  }
}
```

## 4. 供应商配置说明

当前通过环境变量 `OCR_PROVIDER` 选择 provider：

- 空值或 `mock`：mock provider。
- `tencent`：腾讯云教育 OCR provider，占位待接入。
- `aliyun`：阿里云教育场景 OCR provider，占位待接入。

真实供应商接入时，需要补充对应 SDK/API 调用和密钥环境变量。

## 5. 下一阶段入口

M5：真假错题分流。

计划新增：

- 确认题型后弹出“粗心失误 / 真不会”。
- 假性错题写入 `status = 0`。
- 真实错题写入 `status = 1`。
- 真实错题进入苏格拉底拆解。
