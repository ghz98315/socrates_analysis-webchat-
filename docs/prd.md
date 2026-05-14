📁 “除错大师”错题管理小程序 Master PRD (For Cursor & AI IDE)
一、 项目全局设定 (Global Context)
产品名称：除错大师 (Bug-Free Study)
终端平台：微信小程序 (WeChat Mini-Program)
设计系统：Notion-style（极简、大留白、效率工具风）。背景色 #F7F7F9，主品牌色【薄荷绿 #E3F9E5】与【宁静蓝 #E5F0FF】，全局大圆角卡片，禁用大面积红色。
技术栈要求：
前端：微信原生小程序语法 (WXML/WXSS) 或 Uni-app + TypeScript。
后端 & 数据库：微信云开发 (CloudBase) - Serverless + NoSQL。
核心 API：腾讯云教育 OCR，微信同声传译 (ASR)，大语言模型 (DeepSeek-V3 或 通义千问 Max)。
合规极高优 (Blocker)：凡是用户手动输入的文本、语音转录的文本、AI 生成的上屏文本，必须通过微信云开发的 msgSecCheck（内容安全审核），否则不予入库和展示。
二、 核心数据结构 (Data Schema - NoSQL)
(注：请 Cursor 基于此结构生成对应的 TypeScript Interfaces)
1. users (用户集合)
_id: string (云开发自动生成)
openid: string (微信唯一标识)
credit_balance: number (剩余 AI 解析次数，初始赠送 50)
created_at: timestamp
settings: object (预留，如默认学科偏好)
2. questions (错题主集合)
_id: string
openid: string (关联用户)
image_url: string (错题原图云存储 FileID)
ocr_content: string (OCR提取的文本/LaTeX公式)
question_type: number (1: 选择题, 2: 填空题, 3: 解答题/应用题)
subject: string (如 'math', 'physics')
status: number (0: 假性错题-直接归档, 1: 待复习/记忆周期中, 2: 彻底通关)
tags: string[] (如 ['知识盲区', '审题错误'])
anti_mistake_action: string (打补丁：物理防呆动作)
ai_steps_cache: string[] (缓存的AI苏格拉底分步提示，避免重复调用扣费)
created_at: timestamp
3. review_logs (艾宾浩斯复习日程集合)
_id: string
openid: string
question_id: string (关联 questions._id)
scheduled_date: string (计划复习日期，格式 YYYY-MM-DD)
ebbinghaus_step: number (当前处于第几天周期：1, 3, 7, 15)
status: string ('pending': 待复习, 'passed': 费曼通关, 'failed': 失败重置)
feynman_transcript: string (用户最后一次口述并手动修改确认的文本)
created_at: timestamp
三、 核心业务流与功能模块 (Business Logic)
1. 录入与拆解引擎 (Intake & AI Socratic)
图片处理：调用微信原生相机/相册，支持四边形裁剪。
多模态识别：提取图中文本并自动判定 question_type。
真假错题分流：弹窗询问“粗心失误（假错）”还是“真不会（真Bug）”。假错题写入 status: 0；真错题进入拆解流。
苏格拉底启发（锦囊模式）：
绝不直接给答案计算过程。
页面使用【手风琴折叠卡片】。
用户点击“揭晓下一步骤”，按顺序解锁：①知识点探测 -> ②突破口密码 -> ③避坑指南。
2. 根因诊断与防呆设计 (Root Cause & Patching)
AI 智能推荐：根据错题特征推荐 Bug 标签，推入 tags 数组。用户可手动增删。
防呆动作设置：AI 推荐具体的物理动作（如“下次圈出单位”），写入 anti_mistake_action。支持用户手动输入补充。
3. 费曼通关挑战 (Feynman Stage)
记忆日历：按 1、3、7、15 天生成 review_logs。
录音验收：屏幕只显示原题图。用户长按按钮录音。
【关键特性：容错编辑】：语音转为文本后，显示在编辑框内，允许用户手动修改错别字。确认无误后再提交大模型验证逻辑。
结果处理：通过则生成下一周期的 log；未通过则将下一周期的天数重置为 1。第 15 天通过则更新主表 status: 2 (彻底通关)。
4. 智能组卷导出 (PDF Print Shop)
排序算法高优：组卷时，不论用户选择的顺序如何，最终生成的 PDF 必须严格按照 question_type 排序：选择题 (1) -> 填空题 (2) -> 解答题 (3)。
双卷输出：同时生成【重做空白卷】和【分析答案卷】（包含标签和防呆动作）。
四、 UI/UX 页面架构蓝图 (Page Layouts)
全局导航 (Tab Bar)
pages/home/index (工作台)：含今日待复习进度、中心大扫题按钮。
pages/library/index (题库)：错题列表检索，悬浮购物车。
pages/profile/index (我的)：统计与设置。
核心页面布局规范
首页工作台：顶部 今日待击破：X 题 + 4个环形进度条。底部 Tab 中央悬浮大号绿色【📷 录入错题】胶囊按钮。
苏格拉底拆解页 (pages/analyze/socratic)：上半屏题目图片。下半屏为 3 个折叠卡片。底部固定按钮【💡 揭晓下一步骤】。
防呆诊断页 (pages/analyze/diagnosis)：标签流式布局（淡灰未选/宁静蓝高亮）。防呆动作卡片带 [✅ 采纳] 按钮，下方跟随无边框输入框供手动补充。
费曼录音挑战页 (pages/feynman/stage)：深色模式/沉浸模式。居中错题图。底部大麦克风图标。松手后弹出文本编辑器供修改，带【🚀 提交裁判】按钮。
组卷预览页 (pages/library/print_preview)：瀑布流展示已排序好的题目，顶部提示“已自动按题型排序”。底部按钮组【分享空白卷 | 分享答案卷】。
五、 AI Prompt 约束指南 (For LLM Integration)
(Cursor 需将此逻辑实现在云函数或服务端)
拆解 Prompt：不要计算结果，分三步输出 JSON，包含 knowledge_point, breakthrough, pitfall。
费曼裁判 Prompt：输入题目内容与用户口述文本（feynman_transcript），判定用户是否讲到了核心知识点与解题逻辑起点。计算错误可忽略，方向对即判通过。输出 JSON 包含 is_passed: boolean 和 feedback: string。