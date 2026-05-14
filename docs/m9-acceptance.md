# M9 验收说明：费曼挑战

日期：2026-05-12

## 1. 本阶段范围

已实现：

- 首页待复习题进入费曼挑战页。
- 费曼页显示当前错题 OCR 文本。
- 支持按住录音、松手结束。
- 录音结束后展示转写文本编辑器。
- 用户可修正转写文本。
- 提交后调用 `judgeFeynman`。
- 裁判结果展示通过/需要重来。
- 调用 `updateReviewResult` 写入复习结果。
- 通过：当前复习记录标记 `passed`。
- 失败：当前复习记录标记 `failed`，新增 1 天后的 `pending` 复习记录。
- 第 15 天通过时，云函数会把错题 `status` 更新为 2。

未实现：

- 真实 ASR。
- 真实 DeepSeek 费曼裁判。
- 云函数版首页复习记录查询。

当前 ASR 和 DeepSeek 未配置时使用 mock 文本与规则裁判。

## 2. 手工验收路径

1. 完成 M8 生成复习计划。
2. 回到首页。
3. 点击待复习题卡片。
4. 进入费曼挑战页。
5. 按住“按住复述”开始录音。
6. 松手结束录音。
7. 查看并编辑转写文本。
8. 点击“提交裁判”。
9. 查看通过或需要重来的反馈。
10. 点击“完成”返回首页。

## 3. 云函数验收

### judgeFeynman

调用：

```json
{
  "questionId": "question-id",
  "ocrContent": "已知函数 f(x)=ax^2+bx+c，求参数范围。",
  "transcript": "我会先判断函数模型，再把条件转成方程并检查定义域。"
}
```

预期返回：

```json
{
  "ok": true,
  "data": {
    "is_passed": true,
    "feedback": "..."
  }
}
```

### updateReviewResult

调用：

```json
{
  "reviewLogId": "review-log-id",
  "questionId": "question-id",
  "is_passed": false,
  "feynman_transcript": "用户修正后的复述文本"
}
```

失败时预期返回 `nextLog`，其 `ebbinghaus_step = 1`，`status = pending`。

## 4. 内容安全要求

- 用户修正后的 `feynman_transcript` 必须过 `msgSecCheck`。
- AI feedback 必须过 `msgSecCheck`。
- 审核失败返回 `CONTENT_REJECTED`。

## 5. 下一阶段入口

M10：题库。

计划新增：

- `listQuestions` 云函数。
- 真实错题列表查询。
- 搜索、筛选、组卷篮。
- 假性错题不参与题库搜索和组卷。
