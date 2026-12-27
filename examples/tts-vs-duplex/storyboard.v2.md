---
format: 1920x1080
duration: 17.37s
message: "TTS 像照稿朗读的播音员，双工模型像会听、会回应、可被打断的面试官。"
arc: "念稿 → 只去不回 → 双向且可停 → 角色对照"
audience: "第一次接触语音 AI 的学生与教师"
mode: autonomous
---

# 分镜 v2：声音工坊（定稿）

## 已锁定的制作约束

- 4 个镜头、1920×1080、30fps、16:9。
- 四句旁白由百炼 CosyVoice v2 的 `longxiaochun_v2` 音色逐句合成。
- 每镜时长 = 0.167 秒起势 + 实测配音时长 + 0.367 秒收尾；总长来自真实音频，不是预估。
- 字幕就是该镜旁白原文，直接绘制在画面安全区内。
- 每镜只有一个主动作；屏幕短句与旁白互相补充，不逐字重复整句。
- 无配乐、无未授权图片或音效；画面全部由 HTML/CSS/SVG 生成。

## Frame 1 — 它，只会念稿

- status: animated
- duration: 3.533s
- transition_in: cut
- scene: 蓝色大底上的“它，只会 / 念稿”，右侧稿纸被黄色扫描带扫过，文字线随即立成珊瑚色声波。
- voiceover: "一句话要念出来，交给语音合成。"
- reads: "念稿 (0.1-0.9s)；稿纸扫成声波 (0.9-2.2s)"
- sound: 无配乐；旁白 0.167s 起，3.000s；尾巴 0.367s
- caption: "一句话要念出来，交给语音合成。"
- src: compositions/01-statement.html

主画面只做一个转换：写好的文字变成发出的声音。稿纸和波形共用同一组“写好的文字 / 发出的声”标签。

## Frame 2 — 只去，不回

- status: animated
- duration: 3.967s
- transition_in: cut
- scene: 稿纸节点通过粗黑箭头流向声波节点；下方虚线回程被一个墨色圆章里的叉号截断。
- voiceover: "它照着稿子读，不会接着你的话往下聊。"
- reads: "节点出现 (0.2-0.8s)；箭头只去 (0.6-1.5s)；回程被划掉 (1.2-2.2s)"
- sound: 无配乐；旁白 0.167s 起，3.432s；尾巴 0.367s
- caption: "它照着稿子读，不会接着你的话往下聊。"
- src: compositions/02-flow.html

把 v1 的三个否定短语删到只留“不会回话”，用一个被叉掉的回程箭头表达“不能继续聊”，不与字幕抢读。

## Frame 3 — 边听，边回应

- status: animated
- duration: 6.367s
- transition_in: cut
- scene: “你”和“模型”两端之间有两条反向信号流；用户一侧弹出“你插话”后，模型侧波形压成短线，落到“停”的圆章。
- voiceover: "另一种叫双工模型：它会边听边回应，你插话时还会停下来。"
- reads: "双向信号流动 (0.6-3.3s)；你插话，模型回应停下 (3.9s 起)"
- sound: 无配乐；旁白 0.167s 起，5.832s；尾巴 0.367s
- caption: "另一种叫双工模型：它会边听边回应，你插话时还会停下来。"
- src: compositions/03-duplex.html

只保留“来回流动 → 插话 → 停”一个动作；“听、想、说、停”和“上下文”标签全部删除。停下时刻取旁白约 64% 处，与“你插话时”对应。

## Frame 4 — 播音员 ≠ 面试官

- status: animated
- duration: 3.500s
- transition_in: cut
- scene: 左黄右蓝的分屏上，两张角色卡从两边滑入：“播音员”配单向箭头，“面试官”配双向箭头，中间盖上不等号圆章。
- voiceover: "一个像播音员，一个像面试官。"
- reads: "角色卡出现 (0.1-0.8s)；不等号落章 (0.7-1.2s)"
- sound: 无配乐；旁白 0.167s 起，2.952s；尾巴 0.367s
- caption: "一个像播音员，一个像面试官。"
- src: compositions/04-compare.html

删除三行对照表，改成一个角色、一个动词、一个符号。画面只负责把类比钉在记忆里。

## 最终实测

- 总帧数：521 帧 @ 30fps
- 总时长：17.367 秒
- 四句配音合计：15.216 秒
- 全片 HyperFrames 检查：0 error、0 warning（lint / layout / contrast / runtime）
- 实际成片抽帧与验收结果见同目录 `REVIEW.md`
