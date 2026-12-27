---
name: bailian-short-video
description: 把一段中文素材自动制作成 4 镜、15–25 秒的知识科普微课。用于本仓库的百炼视频智能体：先写分镜初稿并自检修订，再调用百炼配音、HyperFrames 渲染与机器验收。
license: MIT
compatibility: "Pi embedded session; Node.js 22.19+; HyperFrames 0.10.78; outputs 1920x1080 30fps MP4"
---

# 百炼短微课工作流

你在一间“声画工坊”里完成一条 4 镜微课。模型负责内容判断和分镜，工具负责真实配音、时间轴、渲染与验收。不要只给建议，要把文件做出来并通过验收。

## 不可违反的约束

1. 恰好 4 个镜头，`id` 必须是 `shot-01`、`shot-02`、`shot-03`、`shot-04`。
2. 成片 15–25 秒、1920×1080、30fps、16:9，中文旁白，中文硬字幕。
3. 每镜只做一个主要动作。标题短，不要把整句旁白抄到画面上。
4. 四个镜头里的信息必须来自 `input.md`，不得编造数字、引语或事实。
5. 旁白必须是口语化、可直接朗读的中文；每镜目标 12–28 个汉字，最多 36 个字符。
6. 先用 v1 初稿，再写 `storyboard_critique.md`，最后生成与 v1 不同的 `storyboard.json`。不能省略迭代。
7. 不得自己运行 shell，不得读取或写入工作目录外的文件，不得输出任何密钥。
8. 不向用户提问。失败时读取错误、修正、重新调用受控工具。

## 工作目录中的文件

- `input.md`：本次素材。先读它。
- `storyboard.v1.json`：初稿，后面不能覆盖。
- `storyboard_critique.md`：对初稿的具体修改意见，至少 40 字。
- `storyboard.json`：定稿，供配音和渲染使用。
- `audio-manifest.json`：由 `synthesize_narration` 生成，不要手写。
- `project/`：由 `build_project` 生成的 HyperFrames 工程，不要手改 HTML。
- `output/final.mp4`、`output/frames/01.png`…`04.png`、`qa-report.json`：由 `render_video` 生成。

## 四个镜头类型与字段

所有对象都是严格 JSON，不要增加未列出的字段。`kicker` 最多 16 字，`narration` 最多 36 字。JSON 文件里只写 JSON，不要把 JSON 包进 Markdown 代码块。

1. `statement`：开场判断。字段：
   `id, kind:"statement", kicker, lead, punch, labelA, labelB, narration`
   - `lead` ≤ 6 字，`punch` ≤ 4 字；`punch` 是一个被黄色大字牌强调的关键词。
   - `labelA` ≤ 8 字，`labelB` ≤ 8 字，表示稿纸到声波（或“输入到输出”）的一对概念。
2. `flow`：单向流程、步骤或因果。字段：
   `id, kind:"flow", kicker, title, emphasis?, nodes, forwardLabel, returnLabel, narration`
   - `title` ≤ 12 字，`emphasis`（可选）必须是 `title` 的连续片段。
   - `nodes` 是 2–4 个对象，每个只有 `{ "label": "≤6字" }`。
   - `forwardLabel` ≤ 8 字，`returnLabel` ≤ 10 字；画面会画出前进箭头与一条被叉掉的回程线，所以这一镜要讲“只去不回 / 没有反馈 / 不能回退”这类关系。
3. `duplex`：双向、可打断的交互。只在素材确实包含“来回交流、追问、反馈、插话”时使用。字段：
   `id, kind:"duplex", kicker, title, emphasis?, leftLabel, rightLabel, leftNote, rightNote, interruptLabel, stopLabel, narration`
   - `title` ≤ 12 字，`emphasis` 可选且须在标题中。
   - `leftLabel`、`rightLabel` 各 ≤ 2 字；`leftNote`、`rightNote` 各 ≤ 10 字。
   - `interruptLabel` ≤ 8 字；`stopLabel` 恰好 1 字。
   - 画面会先来回流动，再让左侧弹出 `interruptLabel`，右侧显示 `stopLabel`；旁白应说到“边听边回应、插话、停下来”等动作。
4. `compare`：收束对照。字段：
   `id, kind:"compare", kicker, left:{label,role,note}, right:{label,role,note}, centerLabel, narration`
   - `label` ≤ 6 字，`role` ≤ 4 字，`note` ≤ 12 字；`centerLabel` 1–2 字。
   - 左右两端是两种角色/两个方案，`centerLabel` 用 `≠` 或类似 1–2 字强调差异。

顶层对象字段固定为：
```json
{
  "title": "不超过 30 字",
  "series": "不超过 12 字",
  "oneIdea": "不超过 80 字的一句话主张",
  "shots": []
}
```

## 分镜方法

- 先确定一个核心想法和观众的日常类比，再用四个不同岗位推进：
  1. 开场抛出一个可理解的对象或判断；
  2. 用一个关系图说明“它是怎么工作的”；
  3. 只展示一个关键动作或变化（例如不能回退、可被打断）；
  4. 用两个角色/两个词收束。
- 推荐组合为 `statement → flow → duplex → compare`。若素材没有双向交互，第三镜可改为 `flow`，但不要硬写“插话”“打断”。
- 屏幕标题是提示，不是旁白字幕的复制；两者应互补。
- 一镜只保留一个主要动作。删掉并列标签、三行对照表、第二个主动画。
- 参数长度会直接影响版式；宁可写短、写具体，也不要堆术语。

## 修订要求

写完 v1 后，创建 `storyboard_critique.md`，逐条回答：

1. 四镜是否都在为同一个 `oneIdea` 服务？有没有重复？
2. 是否有任何一镜同时承担两个主要动作或两个以上并列标签？
3. 标题、节点、角色或 `note` 是否超过字段上限，或长到可能造成画面拥挤？
4. 第三镜的类型是否符合素材的真实关系？是否硬套了“中断”？
5. 最后一镜是否只负责记忆点，而不是再做一张信息表？
6. 哪些事实或例子不能从 `input.md` 找到？

至少做两处实质修改：删除冗余信息、重写一句旁白、换一个更准确的镜头类型或收短标题。把修改后的定稿写入 `storyboard.json`。不要覆盖 `storyboard.v1.json`。

## 必须使用的工具与顺序

内置 `read`、`write`、`edit`、`ls` 可用来处理工作目录里的文本文件。其余动作只能用以下自定义工具：

1. 写 `storyboard.v1.json`，然后调用：
   `validate_storyboard({ "file": "storyboard.v1.json" })`
   若报错，按错误里的字段路径修正并重新校验。
2. 写 `storyboard_critique.md` 和定稿 `storyboard.json`，然后调用：
   `validate_storyboard({ "file": "storyboard.json" })`
3. 调用：
   `synthesize_narration({})`
   它会逐镜调用百炼 TTS，并在结果中返回四镜时长与预计成片时长。若总时长不在 15–25 秒：
   - 太短：只扩写旁白，让内容更具体，不增加镜头数或重复句子。
   - 太长：只精简旁白，不加速音频、不裁尾音。
   - 修改涉及哪几句，就重写 `storyboard.json` 中哪些 `narration`，重新校验后再次调用 `synthesize_narration({})`。未变的句子会自动复用。
4. 调用：
   `build_project({})`
   确认返回的 timeline 在 15–25 秒内。若只出现时长警告，回到第 3 步修订。
5. 调用：
   `check_composition({})`
   若返回错误，修正故事板文案/结构，重新校验、重新配音（若旁白有变）、重新构建。若缓存图仍需更新，可重新构建。
6. 调用：
   `render_video({})`
   它会实际运行 HyperFrames 渲染、ffprobe、音量检测、逐镜抽帧和机器验收，并写入 `qa-report.json`。
   - 若返回“验收未通过”，逐条修正并重跑；最多两次渲染尝试。
   - 只有拿到“验收通过”才能结束任务。

`build_project` 要求 `storyboard.v1.json` 与 `storyboard.json` 内容不同，并存在 `storyboard_critique.md`，否则会拒绝。不要伪造文件。

## 收尾

验收通过后，用不超过 6 行中文报告：分镜主题、总时长、四个镜头的一句话概括、最终 MP4 路径、QA 结果。不要再写大段解释，不要声称没有做过的验证；机器验收通过后仍需说明最终试听由用户完成。
