# M8 验收说明：复习计划生成

日期：2026-05-12

## 1. 本阶段范围

已实现：

- 新增 `createReviewLogs` 云函数。
- 真实错题完成诊断后生成 1、3、7、15 天复习计划。
- 每条复习记录写入：
  - `openid`
  - `question_id`
  - `scheduled_date`
  - `ebbinghaus_step`
  - `status = pending`
  - `feynman_transcript = ""`
  - `created_at`
- 重复调用同一题不会重复生成计划，返回已有记录。
- 假性错题不生成复习计划。
- 前端诊断保存成功后调用 `createReviewLogs`。
- 首页读取本地复习计划概览，展示今日待击破数、周期进度、待复习题。

未实现：

- 云函数版首页复习概览查询。
- 费曼挑战。
- 复习通过/失败推进。
- 第 15 天通过后更新错题为已通关。

这些从 M9 开始。

## 2. 手工验收路径

1. 完成真实错题录入。
2. 完成苏格拉底拆解。
3. 进入防呆诊断。
4. 保存诊断。
5. 看到“复习计划已生成”提示。
6. 回到首页。
7. 首页展示复习计划概览。

## 3. 云函数验收

部署 `createReviewLogs` 后调用：

```json
{
  "questionId": "数据库中真实 question _id"
}
```

预期返回：

```json
{
  "ok": true,
  "data": {
    "logs": [
      { "ebbinghaus_step": 1, "status": "pending" },
      { "ebbinghaus_step": 3, "status": "pending" },
      { "ebbinghaus_step": 7, "status": "pending" },
      { "ebbinghaus_step": 15, "status": "pending" }
    ]
  }
}
```

## 4. 规则

- 只为 `questions.status = 1` 的真实错题生成复习计划。
- 同一题已有复习记录时直接返回已有记录，不重复创建。
- `scheduled_date` 按当前日期加 1、3、7、15 天生成。
- M8 阶段只创建计划，不处理复习结果。

## 5. 下一阶段入口

M9：费曼挑战。

计划新增：

- 首页待复习题进入费曼挑战页。
- 录音和 ASR。
- 转写文本编辑。
- `judgeFeynman` 云函数。
- 通过/失败后更新 `review_logs`。
