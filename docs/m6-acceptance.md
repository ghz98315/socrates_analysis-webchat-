# M6 验收说明：苏格拉底拆解

日期：2026-05-12

## 1. 本阶段范围

已实现：

- 苏格拉底拆解页展示错题摘要。
- 三张手风琴卡片：
  - 知识点探测
  - 突破口密码
  - 避坑指南
- 底部按钮按顺序揭晓三步。
- 三步全部解锁后进入防呆诊断页。
- 新增 `aiSocratic` 云函数。
- 云函数优先读取 `questions.ai_steps_cache`。
- 无缓存时生成三步提示。
- AI 展示文本调用 `msgSecCheck`。
- 生成成功后扣减 1 次 AI 额度。
- 生成成功后写入 `questions.ai_steps_cache`。
- 未配置 DeepSeek Key 时使用 mock 输出跑通流程。

未实现：

- 真实 DeepSeek API 调用。
- 服务端答案泄露检测。
- 防呆诊断保存。
- 复习计划生成。

这些从 M7/M8 或 DeepSeek Key 提供后继续。

## 2. 手工验收路径

1. 完成 M5 真错题分流，进入苏格拉底拆解页。
2. 点击“揭晓知识点”。
3. 第一张卡片解锁。
4. 点击“揭晓突破口”。
5. 第二张卡片解锁。
6. 点击“揭晓避坑指南”。
7. 第三张卡片解锁。
8. 点击“进入防呆诊断”。
9. 进入防呆诊断页。

## 3. 云函数验收

部署 `aiSocratic` 后调用：

```json
{
  "questionId": "数据库中真实 question _id",
  "ocrContent": "已知函数 f(x)=ax^2+bx+c，求参数范围。"
}
```

预期返回：

```json
{
  "ok": true,
  "data": {
    "knowledge_point": "...",
    "breakthrough": "...",
    "pitfall": "..."
  }
}
```

## 4. 扣费规则

- 命中 `ai_steps_cache` 不扣费。
- 新生成三步提示时，内容安全通过后扣 1 次。
- 额度不足返回 `INSUFFICIENT_CREDIT`。
- 内容安全失败返回 `CONTENT_REJECTED`。

## 5. 下一阶段入口

M7：根因诊断与防呆动作。

计划新增：

- 标签选择。
- 自定义标签内容安全。
- 防呆动作采纳/编辑。
- `saveDiagnosis` 云函数。
