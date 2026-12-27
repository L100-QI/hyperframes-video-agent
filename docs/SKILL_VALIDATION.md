# 工作流 skill 验收记录

## 被验收对象

- 自研 skill：[.agents/skills/bailian-short-video/SKILL.md](../.agents/skills/bailian-short-video/SKILL.md)
- 辅助官方 skill：`.agents/skills/hyperframes/SKILL.md`（HyperFrames 0.10.78）
- 应用入口：本仓库 `npm start` 后的本地 Web 应用
- Pi 运行时：`@earendil-works/pi-coding-agent` 1.12.0，进程内嵌入
- 模型：百炼 `qwen3.8-flash`（文本与工具调用）、`cosyvoice-v2`（非实时 TTS）

## 为什么不是“跑通脚本就算验收”

验收在**全新的工作目录和全新的 Pi 会话**中执行。开始时只有从网页提交的 `input.md`，没有答案分镜、没有预置配音、没有人工先写好的 HTML。模型必须自己决定：

1. 如何把素材压成一个核心想法；
2. 四种镜头类型各承担什么；
3. v1 的问题是什么、如何修改；
4. 哪几句旁白改变、要不要重新配音；
5. 何时构建、检查、渲染，以及验收失败后如何处理。

应用的 5 个业务工具只负责把模型的决定变成可验证的文件，不会自动生成文案或绕过模型创作。

## 本次验收运行

- 任务 ID：`job-my5z8ixi-854510`
- 输入：`主题：TTS 和双工语音的区别`、目标观众、成片要求、三个知识点和播音员/面试官类比
- 首次用户提交后到完成耗时：约 2 分 8 秒（本机；含文本模型、4 次 TTS、渲染和 QA）
- 过程中自动保存了 `storyboard.v1.json`、`storyboard_critique.md`、`storyboard.json`
- 定稿分镜主题：**TTS和双工语音：单向朗读与双向对话**
- 定稿镜头：`statement → flow → duplex → compare`

### 模型实际执行的工具顺序

从 [deliverables/agent-trace.json](../deliverables/agent-trace.json) 可核对：

1. `read` 读取 `input.md`，`ls` 查看工作目录；
2. `write` 写入 `storyboard.v1.json`；
3. `validate_storyboard` 校验 v1：通过；
4. `write` 写入 `storyboard_critique.md`；
5. `write` 写入修订后的 `storyboard.json`；
6. `validate_storyboard` 校验定稿：通过；
7. `synthesize_narration` 调用百炼 TTS 四次；
8. `build_project` 生成 HyperFrames 工程，总长 21.233 秒；
9. `check_composition`：0 error / 0 warning；
10. `render_video`：真实渲染，再执行 ffprobe、音量检测、抽帧和 QA；
11. 独立 QA 13 项通过，任务完成。

关键事件摘录：

```text
shot-01 配音完成：4.992 秒，43 字符
shot-02 配音完成：4.320 秒，45 字符
shot-03 配音完成：5.664 秒，52 字符
shot-04 配音完成：4.080 秒，44 字符
语音合计 19.056 秒，预计成片 21.23 秒
HyperFrames 检查通过：0 个错误，0 个警告
验收通过 · 时长 21.234s · 分辨率 1920×1080 · 帧率 30.00fps
视频 h264 · 音频 aac（2声道） · 音量 mean -24.5 dB / max -5.5 dB
```

## 验收结果

| 验收项 | 结果 |
| --- | --- |
| 是否只使用 skill + 受控工具完成任务 | 是；工作目录起始只有 `input.md` |
| 是否实际产生 v1 与修订 | 是；两个 JSON 不同，评审记录 2,197 字节 |
| 是否调用真实百炼 TTS | 是；四次调用，四段 MP3，实测时长与清单一致 |
| 是否调用 HyperFrames 渲染 | 是；真实渲染 637 帧，最终 MP4 8,377,192 字节 |
| 是否通过 HyperFrames 检查 | 是；0 error / 0 warning |
| 是否通过独立 QA | 是；13/13，0 issues |
| 是否保留可审计轨迹 | 是；`agent-trace.json`、`qa-report.json`、`check-report.json`、`build-report.json` |

验收报告：[deliverables/qa-report.json](../deliverables/qa-report.json)  
验收页截图：[docs/screenshots/result.png](screenshots/result.png)  
主成片：[deliverables/final.mp4](../deliverables/final.mp4)

## 模型与兼容性记录

- 最初配置 `qwen-plus` 时，文本工具调用本身可以通过，但工具结果返回后模型错误地回复了无关文本；直接调用百炼接口同样复现，说明问题不在 Pi。
- 用同一账号、同一工具交换方式对比 `qwen-plus-latest`、`qwen3.8-flash`、`qwen3.8-max`、`qwen3.7-plus`、`deepseek-v4.1-flash`：后四者均正确读取工具结果；本项目选用响应更快的 `qwen3.8-flash` 作为默认。
- Pi SDK 预检验证了模型能通过 `read` 读回文件并作答；应用任务进一步验证了完整的 5 个业务工具链路。
- 这是 2026-12-27 在本机账号上的实测结论，不构成对模型所有版本、其他地域或其他账号的兼容性承诺。

## 尚未由机器证明的部分

- 旁白的自然度、读音、情绪和课堂接受度需要人工试听。
- 新主题的分镜创意质量会随模型与素材波动；固定的组件和 QA 能保证形式规格，但不能替代教师对教学内容的判断。
- 应用没有做多租户安全隔离；详见 README 的安全边界。
