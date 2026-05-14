# M11 验收说明：组卷 PDF

日期：2026-05-12

## 1. 本阶段范围

已实现：

- 新增 `buildPrintPreview` 云函数。
- 新增 `generatePdf` 云函数。
- 组卷预览页调用服务端排序预览。
- 预览页按题型分组展示：
  - 选择题
  - 填空题
  - 解答题
- 新增“分享空白卷”按钮。
- 新增“分享答案卷”按钮。
- 生成 PDF 后返回云存储 FileID。
- 未配置云环境时返回 mock PDF FileID。

当前 PDF 实现说明：

- `generatePdf` 使用云函数内置基础 PDF 生成逻辑，不依赖第三方 PDF 服务。
- 当前基础 PDF 为稳定优先版本，使用 Helvetica 和 ASCII 降级文本。
- 中文字体嵌入、图片排版、A4 高级样式属于后续增强项。

## 2. 手工验收路径

1. 进入题库。
2. 选择多道真实错题加入组卷篮。
3. 点击“预览试卷”。
4. 确认预览页提示“已自动按题型排序”。
5. 点击“分享空白卷”。
6. 看到 PDF FileID。
7. 点击“分享答案卷”。
8. 看到 PDF FileID。

## 3. 云函数验收

### buildPrintPreview

调用：

```json
{
  "questionIds": ["question-id-1", "question-id-2"]
}
```

预期：

- 返回 `questions`。
- 不包含 `status = 0` 假性错题。
- 按 `question_type` 升序排序。

### generatePdf

调用：

```json
{
  "questionIds": ["question-id-1", "question-id-2"],
  "kind": "blank"
}
```

预期：

- 返回 `fileId`。
- `kind = blank` 或 `answer`。
- 文件上传到云存储 `prints/{openid}/` 路径。

## 4. 规则

- 不论用户选择顺序如何，服务端和前端都按题型排序。
- 假性错题不参与组卷。
- 空白卷包含题干和答题空白。
- 答案卷包含题干、标签、防呆动作和 AI 三步提示。

## 5. 后续增强

- 嵌入中文字体，避免中文降级。
- 将题目原图排入 PDF。
- 多页分页。
- 小程序内直接打开/转发 PDF。
