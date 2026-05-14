# M5 验收说明：真假错题分流

日期：2026-05-12

## 1. 本阶段范围

已实现：

- 确认 OCR 文本和题型后弹出真假错题分流。
- 分流选项：
  - 粗心失误，直接归档
  - 真不会，进入拆解
- 新增 `uploadQuestion` 云函数。
- `uploadQuestion` 入库前校验：
  - 图片 FileID
  - OCR 文本
  - 数学学科
  - 题型
  - 状态
- 用户修正后的 OCR 文本入库前调用 `msgSecCheck`。
- 假性错题写入 `status = 0`，并回到首页。
- 真实错题写入 `status = 1`，并进入苏格拉底拆解占位页。

未实现：

- 苏格拉底 AI 三步提示。
- 根因诊断。
- 复习计划生成。
- 题库真实查询。

这些从 M6/M7/M8 开始。

## 2. 手工验收路径

1. 首页点击“录入错题”。
2. 选择图片并完成裁剪。
3. 在确认页点击“识别题目”。
4. 修改 OCR 文本或切换题型。
5. 点击“确认题型”。
6. 选择“粗心失误，直接归档”。
7. 看到归档提示，并回到首页。
8. 重复 1-5。
9. 选择“真不会，进入拆解”。
10. 进入苏格拉底拆解页。

## 3. 云函数验收

部署 `uploadQuestion` 后调用：

```json
{
  "image_url": "mock-cloud://demo/question-image.jpg",
  "ocr_content": "已知函数 f(x)=ax^2+bx+c，求参数范围。",
  "question_type": 3,
  "subject": "math",
  "status": 1
}
```

预期返回：

```json
{
  "ok": true,
  "data": {
    "question": {
      "_id": "...",
      "status": 1,
      "subject": "math",
      "tags": [],
      "anti_mistake_action": "",
      "ai_steps_cache": []
    }
  }
}
```

## 4. 内容安全要求

- `ocr_content` 是用户可手动修正文本，必须过 `msgSecCheck`。
- 审核失败时返回 `CONTENT_REJECTED`。
- 审核失败不得写入 `questions`。

## 5. 下一阶段入口

M6：苏格拉底拆解。

计划新增：

- `aiSocratic` 云函数。
- DeepSeek JSON 输出。
- 内容安全审核 AI 展示文本。
- `questions.ai_steps_cache` 缓存。
- 成功返回后扣减 1 次 AI 额度。
