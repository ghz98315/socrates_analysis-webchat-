# 2026-05-29 反馈、产品介绍与复习同步调整文档

## 1. 当前阶段

阶段：开发阶段 / 回归前整理。

状态：已在本地代码中实现，已做基础 JS/JSON 语法检查；仍需在微信开发者工具、真机和云端部署后完成完整回归。

## 2. 本轮需求来源

本轮围绕小程序内测前体验问题做收口，主要问题包括：

- 组卷预览底部按钮和底部 Tab 栏重叠。
- 底部 Tab 栏不应透明，且“错题录入”更适合放在中间。
- “错题录入”流程点错后无法回到首页。
- 需要增加问题反馈收集。
- 首次关闭或完成使用后，是否引导用户提交建议。
- 用户提交有效改善建议后，奖励 20 次 AI 使用额度。
- 奖励入口需要更明显，用户能轻易看到。
- 反馈数据需要跨设备保存，因此需要云端数据表。
- 首页复习清单需要显示所有当天待复习内容，并支持跨设备同步。
- 选取图形按钮要居中，且只在题干疑似需要图形时展示，避免普通题误导用户。
- 增加产品介绍，并按“提取错题 -> 引导思路 -> 不直接给答案 -> 分析错因 -> 题库 -> 艾宾浩斯 -> 费曼复述”的学习流程展示。

## 3. 产品介绍文案

页面标题：错题攻克营

页面副标题：从一道错题开始，完成一次真正有效的复盘。

编号流程：

1. 提取错题题目  
   拍照录入错题，识别题干、条件和图形信息，减少手动整理成本。

2. 引导解题思路  
   围绕题目本身提示知识点、关键条件和第一步突破口，帮助学生自己想清楚怎么入手。

3. 不直接给答案  
   系统不直接给最终答案，而是引导学生建立解题路径，避免“看懂答案但下次仍然不会”。

4. 分析做错原因  
   记录错因：概念不清、条件漏看、方法不熟、计算失误等，把错误变成可改进的问题。

5. 生成个人题库  
   错题、题干、图形、错因和复盘内容会沉淀到个人题库，方便查找、筛选和组卷。

6. 艾宾浩斯复习  
   按照 1、3、7、15 天的节奏提醒复习，让错题在遗忘前重新被巩固。

7. 费曼学习复述  
   用自己的话复述解题入口和关键思路。能讲清楚，才说明真正掌握。

底部按钮：开始录入错题。

## 4. 已实现功能

### 4.1 产品介绍页

新增页面：

- `miniprogram/pages/product_intro/index.wxml`
- `miniprogram/pages/product_intro/index.wxss`
- `miniprogram/pages/product_intro/index.js`
- `miniprogram/pages/product_intro/index.json`

入口：

- `miniprogram/pages/profile/index.wxml` 设置页新增“产品介绍”入口。
- `miniprogram/pages/profile/index.js` / `index.ts` 新增 `handleProductIntro` 跳转。
- `miniprogram/app.json` 注册 `pages/product_intro/index`。

交互：

- 产品介绍页底部“开始录入错题”按钮会 `switchTab` 回到首页。

### 4.2 问题反馈收集

新增页面：

- `miniprogram/pages/feedback/index.wxml`
- `miniprogram/pages/feedback/index.wxss`
- `miniprogram/pages/feedback/index.js`
- `miniprogram/pages/feedback/index.json`

新增云函数：

- `cloudfunctions/submitFeedback`

反馈类型：

- 识别不准
- 裁剪不好用
- AI 提示问题
- 试卷生成问题
- 体验建议
- 其他

数据集合：

- 新增集合：`feedbacks`

反馈内容会写入云数据库，并记录用户 openid、反馈类型、内容、联系方式、来源页面、设备上下文和创建时间。

有效性判断：

- 反馈不是只看字数，云函数会做基础有效性判断。
- 无意义重复内容、纯测试内容、泛泛夸奖、只为领取额度的内容不会保存，也不会发奖励。
- 通过判断的反馈会记录 `quality.reason` 与 `quality.matched_keywords`，方便后续筛选。
- 不通过时前端会提示用户重新填写更具体的问题或建议。

### 4.3 20 次 AI 额度奖励

规则：

- 用户首次提交有效反馈后，奖励 20 次 AI 额度。
- 奖励只发一次。
- 服务端通过 `users.feedback_reward_granted_at` 判断是否已经领取。
- 成功奖励后更新 `users.credit_balance`。

奖励露出位置：

- 首页录题按钮下方：`提建议 +20 次`。
- 设置页额度卡内：`提交改善建议 +20 次`。
- 设置页“问题反馈”入口右侧：`+20 次额度`。
- 反馈页顶部：大数字 `20` 奖励卡。

相关文件：

- `miniprogram/pages/home/index.wxml`
- `miniprogram/pages/home/index.wxss`
- `miniprogram/pages/home/index.js`
- `miniprogram/pages/home/index.ts`
- `miniprogram/pages/profile/index.wxml`
- `miniprogram/pages/profile/index.wxss`
- `miniprogram/pages/feedback/index.wxml`
- `miniprogram/pages/feedback/index.wxss`
- `miniprogram/pages/feedback/index.js`
- `cloudfunctions/submitFeedback/index.js`

### 4.4 反馈引导弹窗

在诊断完成后，如果用户没有提交过反馈，也没有处理过反馈邀请，会弹窗邀请用户提建议。

相关文件：

- `miniprogram/pages/analyze/diagnosis/index.js`
- `miniprogram/pages/analyze/diagnosis/index.ts`

弹窗入口跳转到：

- `/pages/feedback/index?source=diagnosis_complete`

提交完成后会回到首页。

### 4.5 跨设备复习同步

新增云函数：

- `cloudfunctions/listReviewLogs`

首页现在会同时拉取：

- `listQuestions`
- `listReviewLogs`

本地缓存：

- `question.list`
- `review.logs`

首页待复习清单逻辑：

- 读取所有 `status = pending` 且 `scheduled_date <= today` 的复习记录。
- 按题目 ID 去重。
- 显示所有当天及以前应复习的错题。
- 支持跨设备通过云端重新拉取题库与复习记录。

相关文件：

- `miniprogram/pages/home/index.js`
- `miniprogram/pages/home/index.ts`
- `miniprogram/services/review.ts`
- `miniprogram/services/question.ts`
- `cloudfunctions/listReviewLogs`

### 4.6 图形选取体验

调整点：

- “选取图形”按钮在确认页居中。
- 只有 OCR 或手动题干疑似为图形相关题目时才展示图形选取区域。
- 目的：普通题不展示图形入口，降低用户混淆。

相关文件：

- `miniprogram/pages/intake/confirm/index.wxml`
- `miniprogram/pages/intake/confirm/index.wxss`
- `miniprogram/pages/intake/confirm/index.js`
- `miniprogram/pages/intake/confirm/index.ts`

### 4.7 底部 Tab 与组卷预览

调整点：

- 底部 Tab 改为不透明背景。
- Tab 顺序调整为：题库 / 错题录入 / 设置。
- “错题录入”位于中间。
- 组卷预览底部操作按钮整体上移，减少与 Tab 栏重叠风险。

相关文件：

- `miniprogram/app.json`
- `miniprogram/custom-tab-bar/*`
- `miniprogram/pages/library/print_preview/index.wxss`

## 5. 云数据库与云函数

### 5.1 需要新增集合

集合名：

```text
feedbacks
```

建议字段：

```js
{
  _openid: string,
  type: string,
  content: string,
  contact: string,
  source: string,
  context: object,
  quality: {
    reason: string,
    matched_keywords: string[]
  },
  reward_granted: boolean,
  reward_amount: number,
  created_at: Date
}
```

### 5.2 users 集合新增字段

```js
{
  credit_balance: number,
  feedback_reward_granted_at: Date
}
```

说明：

- `credit_balance` 已存在，用于 AI 额度。
- `feedback_reward_granted_at` 用于限制反馈奖励只发一次。

### 5.3 需要部署的云函数

新增或改动后需要部署：

- `submitFeedback`
- `listReviewLogs`

如果当前云端未同步其他前序修改，也建议同步检查：

- `listQuestions`
- `createReviewLogs`
- `updateReviewResult`

## 6. 测试清单

### 6.1 产品介绍

1. 打开微信开发者工具。
2. 进入底部 Tab：设置。
3. 点击“产品介绍”。
4. 确认进入产品介绍页。
5. 确认 01 到 07 的流程顺序正确。
6. 点击“开始录入错题”。
7. 确认回到首页。

### 6.2 反馈入口与奖励展示

检查以下位置是否能看到奖励：

1. 首页录题按钮下方：`提建议 +20 次`。
2. 设置页额度卡：`提交改善建议 +20 次`。
3. 设置页问题反馈入口：`+20 次额度`。
4. 反馈页顶部：大数字 `20`。

分别点击入口，确认能进入反馈页。

### 6.3 反馈提交与奖励

前置条件：

- 云数据库已创建 `feedbacks` 集合。
- 已部署 `submitFeedback` 云函数。
- 当前用户还没有 `feedback_reward_granted_at`。

测试步骤：

1. 进入问题反馈页。
2. 输入不少于 5 个字的反馈。
3. 点击提交。
4. 确认反馈成功写入 `feedbacks`。
5. 确认首次提交弹出奖励提示。
6. 确认 `users.credit_balance` 增加 20。
7. 再提交一次反馈。
8. 确认第二次不会重复奖励。
9. 提交“很好很好”“测试测试”“领额度”等无效内容。
10. 确认不会写入反馈，不会发放奖励，并提示用户重新提交具体建议。

### 6.4 首页复习清单跨设备

前置条件：

- 已部署 `listReviewLogs` 云函数。
- 同一用户在云端已有 `questions` 和 `review_logs`。

测试步骤：

1. 在设备 A 录入错题并生成复习计划。
2. 在设备 B 登录同一微信用户。
3. 打开首页。
4. 确认首页能拉取云端题库和复习记录。
5. 确认当天应复习的错题全部展示。

### 6.5 图形选取

1. 录入普通文字题。
2. 确认确认页不展示“选取图形”入口。
3. 录入几何、坐标、函数图像等题。
4. 确认确认页展示“选取图形”入口。
5. 确认按钮在文本框区域视觉居中。

### 6.6 组卷预览与 Tab

1. 进入题库。
2. 选择题目加入组卷篮。
3. 点击预览试卷。
4. 确认底部操作按钮不和 Tab 栏重叠。
5. 确认 Tab 栏背景不透明。
6. 确认 Tab 顺序为：题库 / 错题录入 / 设置。

## 7. 已做的本地检查

已通过基础语法检查：

- `miniprogram/pages/home/index.js`
- `miniprogram/pages/profile/index.js`
- `miniprogram/pages/feedback/index.js`
- `miniprogram/pages/product_intro/index.js`
- `cloudfunctions/submitFeedback/index.js`
- `cloudfunctions/listReviewLogs/index.js`

已通过 JSON 解析：

- `miniprogram/app.json`
- `miniprogram/pages/product_intro/index.json`

## 8. 未完成 / 待验证

- 未在微信开发者工具中完成页面预览截图验证。
- 未在真机上验证反馈提交、奖励发放和额度刷新。
- 未确认云端 `feedbacks` 集合是否已经创建。
- 未确认 `submitFeedback`、`listReviewLogs` 是否已经部署到目标云环境。
- 组卷预览按钮上移已改样式，但仍需真机检查不同机型安全区。
- 产品介绍页已新增，但还未确认是否需要首次打开自动展示。

## 9. 建议验收顺序

1. 先确认页面不报错：编译小程序。
2. 再确认产品介绍入口和文案。
3. 部署 `submitFeedback` 与 `listReviewLogs`。
4. 创建 `feedbacks` 集合。
5. 测试首次反馈奖励 20 次。
6. 用两个设备测试首页待复习清单跨设备同步。
7. 最后做 UI 回归：Tab、组卷预览、图形选取、错题录入返回首页。
