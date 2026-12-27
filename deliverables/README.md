# 应用自动生成的主成片

- 成片：[final.mp4](final.mp4)
- 四镜抽帧：[contact-sheet.png](contact-sheet.png) · [单镜图](frames/)
- 分镜初稿：[storyboard.v1.json](storyboard.v1.json)
- 分镜评审：[storyboard_critique.md](storyboard_critique.md)
- 分镜定稿：[storyboard.json](storyboard.json)
- 机器验收：[qa-report.json](qa-report.json)
- 实际工具轨迹：[agent-trace.json](agent-trace.json)

## 实测结果

| 项目 | 结果 |
| --- | --- |
| 生成方式 | 声画间应用 → 嵌入式 Pi 会话 → bailian-short-video skill |
| 任务 ID | `job-my5z8ixi-854510` |
| 旁白 | 百炼 CosyVoice v2 / `longxiaochun_v2`，四句真实合成 |
| 时长 | 21.234 秒，637 帧 @ 30fps |
| 规格 | 1920×1080，16:9，MP4，H.264 / AAC 双声道 |
| 文件大小 | 8,377,192 字节 |
| HyperFrames 检查 | 0 error / 0 warning |
| 独立 QA | 13/13 项通过 |
| 音量 | mean -24.5 dB，max -5.5 dB |

## 四镜内容

1. `statement` **按稿朗读**：TTS 把文字变成声音，只单向输出。
2. `flow` **每次合成都独立**：交稿 → 朗读 → 读完；没有回程。
3. `duplex` **边听边回应**：双向流动，用户插话后模型停下。
4. `compare` **播音员 ≠ 面试官**：收束两种声音系统的角色差异。

## 验收说明

机器验收覆盖：分镜结构、分镜迭代证据、四个配音文件、时长范围、成片文件、1920×1080/16:9、H.264、30fps、音轨、成片时长、音轨非静音、逐镜抽帧。

**最终人工试听未由机器替代。** 请用播放器完整播放 `final.mp4`，确认四句旁白的读音、语气、字幕和整体观感后再提交。
