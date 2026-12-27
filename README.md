# 声画间 · 百炼 × HyperFrames × Pi 视频智能体

> 输入一段素材，自动交付一条 4 镜、15–25 秒、带百炼配音与中文字幕的中文微课。

[![成片四镜抽帧](deliverables/contact-sheet.png)](deliverables/final.mp4)

主成片：[deliverables/final.mp4](deliverables/final.mp4)（由应用自动生成，21.234 秒，1920×1080，30fps，H.264/AAC）

主界面：
![声画间主界面](docs/screenshots/home.png)

验收页：
![声画间验收页](docs/screenshots/result.png)

---

## 1. 这份作业交付了什么

| 作业要求 | 本仓库中的交付 |
| --- | --- |
| 渲染的视频 | [应用自动生成的成片](deliverables/final.mp4)；[参考样片](examples/tts-vs-duplex/output/tts-vs-duplex.mp4) |
| GitHub 代码仓库 | 本仓库；完整应用源码、skill、验证脚本与运行说明 |
| GitHub 账号名 | 由提交者在作业提交渠道填写；同时用于接受项目团队邀请 |
| 安装 HyperFrames 及配套 skills | 锁定 `hyperframes@0.10.78`；6 个官方核心 skills 放在 [`.agents/skills`](.agents/skills/) |
| 根据素材设计分镜并迭代 | [v1 分镜](examples/tts-vs-duplex/storyboard.v1.md) → [v2 参考分镜](examples/tts-vs-duplex/storyboard.v2.md)；应用内的 [v1](deliverables/storyboard.v1.json) → [评审记录](deliverables/storyboard_critique.md) → [定稿](deliverables/storyboard.json) |
| 调用 HyperFrames 渲染、百炼 TTS 配音 | 四句旁白均为真实百炼 CosyVoice v2 输出；HyperFrames 0.10.78 真实渲染 |
| 工作流沉淀为 skill 并验收 | [bailian-short-video skill](.agents/skills/bailian-short-video/SKILL.md)；由应用内全新 Pi 会话独立执行并通过机器验收 |
| 开发输入素材自动输出视频的智能体应用 | 本仓库的“声画间”本地 Web 应用；内嵌 Pi 1.12，调用阿里云百炼 `qwen3.8-flash` 与 `cosyvoice-v2` |

## 2. 真实运行结果

### 应用自动生成的主成片

- 输入：[演示素材](examples/tts-vs-duplex/brief.txt)
- 方式：浏览器提交 → Pi 嵌入会话读取 skill 与素材 → 写 v1 → 自检修订 → 百炼 TTS → 生成 HyperFrames 工程 → 渲染 → 机器验收
- 结果：**21.234 秒，1920×1080，30fps，H.264/AAC，四镜，中文字幕直接显示**
- 机器验收：**13 项全部通过**；HyperFrames `check` 为 **0 error / 0 warning**
- 音量：mean -24.5 dB，max -5.5 dB（非静音）
- 证据：[验收报告](deliverables/qa-report.json)、[四镜抽帧](deliverables/contact-sheet.png)、[完整工具调用记录](deliverables/agent-trace.json)

> 机器验收完成的是结构、时长、画幅、编码、音轨、音量、字块版面、对比度与抽帧层面的检查；**配音的读音、语气和整体观感仍需要学员本人完整播放试听确认**。应用验收页也明确标注了这个边界。

### 参考样片（底层流程验证）

在同一套场景组件和真实配音流程上，先手工跑通一条参考样片《TTS 和双工语音的区别》：

- 时长 17.367 秒（521 帧），1920×1080，30fps，H.264/AAC
- 四句旁白合计 15.216 秒，均为 CosyVoice v2 / `longxiaochun_v2` 实际输出
- HyperFrames `check`：0 error / 0 warning
- 详见 [参考样片验收记录](examples/tts-vs-duplex/REVIEW.md)

主成片与参考样片都由**真实模型调用、真实 TTS、真实渲染**而来；仓库内没有用示例音频或占位视频冒充成片。

## 3. 应用架构

```mermaid
flowchart LR
  U[用户输入素材] --> W[Web 前端 React + Vite]
  W -->|POST /api/jobs| S[Fastify 本地服务]
  S --> M[JobManager 独立工作目录]
  M --> P[内嵌 Pi 1.12 会话]
  K[bailian-short-video skill] --> P
  H[HyperFrames 入口 skill] --> P
  P -->|qwen3.8-flash: 策划 + 自检修订| B[百炼文本模型]
  P --> T1[validate_storyboard]
  P --> T2[synthesize_narration]
  T2 -->|CosyVoice v2 HTTP API| V[百炼 TTS]
  T2 --> A[audio-manifest.json]
  P --> T3[build_project]
  T3 --> HF[HyperFrames 4 镜 HTML 工程]
  P --> T4[check_composition]
  P --> T5[render_video]
  T5 --> R[final.mp4]
  T5 --> Q[ffprobe / 音量 / 四镜抽帧 / QA]
  Q --> W
```

- **方案选择：** 作业推荐方案一；本应用直接嵌入 **Pi 编码智能体运行时**（`@earendil-works/pi-coding-agent` 1.12.0），不是把固定脚本包一层网页。
- **模型调用：** 文本通过百炼 OpenAI 兼容接口调用 `qwen3.8-flash`，并验证了工具调用；TTS 通过百炼 CosyVoice HTTP API 调用 `cosyvoice-v2`。
- **受控执行：** Pi 会话没有 `bash` 工具；模型只能读写当前任务目录、调用 5 个业务工具。前端拿到的是成品和报告，不接触 API Key。
- **闭环修复：** 应用在会话结束后独立做 QA；如果未通过，会向同一个 Pi 会话发起一次带具体失败项的修正请求。`render_video` 每次最多允许两次渲染尝试。
- **数据落盘：** 每个任务使用独立 `runs/<job-id>/` 目录，保存输入、分镜初稿/定稿、评审、配音、工程、成片、抽帧、QA 与运行记录；`runs/` 在 `.gitignore` 中，不会进入公开仓库。

## 4. 快速启动

### 前置条件

- Windows / macOS / Linux，Node.js **22.19+**（本机验证：24.19.0）
- FFmpeg 与 ffprobe
- Git
- 一个阿里云百炼账号，开通文本模型与 CosyVoice v2 的非实时语音合成权限
- 首字节下载约 200MB 的 Chrome headless shell（HyperFrames 首次渲染时缓存）

### 安装

```bash
npm install
npx hyperframes browser ensure
```

### 配置本地凭据

复制 `.env.example` 为 `.env`，填写：

```env
DASHSCOPE_API_KEY=你的北京地域百炼APIKey
DASHSCOPE_WORKSPACE_ID=你的业务空间ID
```

关键说明：

- 当前 CosyVoice v2 的官方文档标注为**华北 2（北京）**地域；API Key、业务空间和接入域名必须匹配。
- Windows 上的 FFmpeg 路径请写正斜杠，例如 `C:/Tools/ffmpeg.exe`；或直接把 ffmpeg/ffprobe 放到 PATH。
- **不要把 `.env` 发给任何人，也不要提交到 Git。** 应用不会把 Key 发送到浏览器；错误与日志会做脱敏处理。

### 启动

```bash
npm run build
npm start
```

打开 `http://127.0.0.1:4317`。

开发模式（两个终端）：

```bash
npm run dev:server
npm run dev
```

### 预检

```bash
npm run preflight:bailian   # 文本工具调用 + 一段短 TTS，会消耗极少量额度
npm run preflight:pi        # 嵌入 Pi 会话 + 百炼模型 + read 工具
npm run typecheck
npm test
```

## 5. 使用流程

1. 在输入框放入主题、课程讲义或产品卖点。
2. 点击“交给智能体”。
3. 右侧制作轨道实时显示 Pi 的工具调用与当前阶段。
4. 完成后播放成片；机器验收清单、时长、画幅、音量和四镜抽帧会显示在下方。
5. 勾选你本人的试听确认；这一步是作业要求的最终人工验收。

应用当前把一条微课锁定为 4 个镜头、15–25 秒、1920×1080/30fps、中文旁白与中文字幕。素材长度限制为 40–20,000 字符。

## 6. 工作流 skill

自研 skill：[`.agents/skills/bailian-short-video/SKILL.md`](.agents/skills/bailian-short-video/SKILL.md)

它沉淀的不是“帮我生成一条视频”这样一句泛化指令，而是一套可交接的制作规程：

- 输入目标、四镜职责、四种画面组件和严格 JSON 字段上限；
- 先写 v1、写评审、再写定稿的硬顺序；
- 先做真实 TTS、再按实测时长定时间轴的硬规则；
- 15–25 秒越界时“改文案，不加速、不裁尾音”的修订方式；
- 构建/检查/渲染工具的参数化调用与失败反馈处理；
- 机器验收通过前的退出门禁。

### Skill 验收

应用中的主成片就是一个**全新 Pi 会话**的验收运行：

- 初始工作目录只有 `input.md`；没有人工预填分镜或配音；
- 加载的 skills 为 `bailian-short-video` 与 `hyperframes`；
- agent 自己写出 v1 与定稿，留下评审文件，生成真实配音；
- HyperFrames 检查 0 error / 0 warning；
- 独立 QA 13 项全部通过，成片 21.234 秒。

完整的工具顺序和每次工具返回可见 [deliverables/agent-trace.json](deliverables/agent-trace.json)。
更完整的验收记录见 [docs/SKILL_VALIDATION.md](docs/SKILL_VALIDATION.md)。

## 7. 场景视觉系统

四个镜头对应四个可复用的讲解组件（[`src/video/scenes`](src/video/scenes/)）：

| 类型 | 作用 | 主动作 |
| --- | --- | --- |
| `statement` | 开场抛出一个判断 | 稿纸被扫成声波 |
| `flow` | 多步流程 / 单向关系 | 只前进的箭头与被叉掉的回程 |
| `duplex` | 双向交互、反馈、可打断 | 来回信号流动后插话、停住 |
| `compare` | 两个角色 / 两种方案的收束对照 | 两张角色卡与不等号落章 |

场景约束来自 HyperFrames 的渲染契约：所有动画由暂停的 GSAP 时间线按帧 seek；计时常量全部由真实配音时长计算；字幕直接绘制在画面内，不依赖外部 SRT。字体与 GSAP 随项目分发，不依赖在线 CDN。

参考视频是在 6 个官方核心 skills 安装后，用同一套组件验证出来的；应用阶段再由 Pi 通过受控工具调用。因此提交内容同时覆盖了“安装官方 skills 并实际使用”和“沉淀自己的 skill”两层。

## 8. 安全、边界与局限

- **API Key 边界：** Key 只存在于后端进程环境；`.env` 被忽略；日志与错误做 `sk-***` / `Bearer ***` 脱敏；前端/公开仓库/提示词中都没有密钥。
- **执行边界：** 本应用不是多租户安全沙箱。虽然关闭了 `bash` 并提供参数化工具，内置文件工具仍由受信的本地模型使用；不要把服务直接暴露到不可信公网。
- **网络绑定：** 本地服务固定监听 `127.0.0.1`；未实现登录鉴权与公网部署。
- **成本控制：** 每次生成会调用文本模型与多次 TTS；相同文案/音色/模型会复用已有配音；单任务最多渲染两次；不会无限重试。
- **事实边界：** 提示词与 skill 要求所有信息来自输入素材，但模型仍可能误读，需要用人工审核和最终试听把关。
- **当前版本范围：** 单模板的 4 镜中文知识微课；不含配乐/BGM、数字人、视频素材剪辑或多语言配音。
- **时序粒度：** 当前以“镜”为字幕单位，字幕显示和镜头时长为实测；没有做逐字词级时间戳对齐。
- **环境实测：** 本仓库的成片与检查结果来自 Windows 11 + Node 24.19 + FFmpeg 8.1.3。macOS/Linux 上需要自行准备 FFmpeg 与 Chrome，未知兼容性如实保留。

## 9. 仓库结构

```text
.
├─ src/
│  ├─ agent/           Pi 业务工具：分镜校验、TTS、建工程、检查、渲染 + QA
│  ├─ hyperframes/     本地 HyperFrames CLI 调用封装
│  ├─ pi/              Pi 模型运行时与百炼 OpenAI 兼容配置
│  ├─ server/          Fastify 服务、任务存储与 Pi 会话生命周期
│  └─ video/           分镜 schema、时间轴、四种场景组件、配音、工程生成、QA
├─ web/                React + Vite 界面
├─ scripts/            预检、CLI 生成、独立 TTS、独立 QA
├─ tests/              Vitest 单元测试
├─ .agents/skills/
│  ├─ bailian-short-video/  自研制作工作流 skill
│  └─ hyperframes*/ ...     官方 v0.10.78 核心 skills
├─ templates/microcourse/   可复用字体、GSAP 资产
├─ examples/tts-vs-duplex/  参考分镜、HyperFrames 工程、参考成片与验收
├─ deliverables/      应用自动生成的主成片、分镜、抽帧、QA 与工具记录
├─ docs/screenshots/  UI 截图
├─ README.md
├─ THIRD_PARTY_NOTICES.md
└─ LICENSE
```

## 10. 测试与验证

```bash
npm run typecheck   # 后端 + 前端
npm test            # schema 与真实时长时间轴单元测试
npm run preflight:bailian
npm run preflight:pi
```

当前仓库记录：

- TypeScript：通过
- Vitest：2 个测试文件、7 个测试全部通过
- 主成片：HyperFrames check 0/0，QA 13/13，Pi 嵌入链路预检通过
- 参考样片：HyperFrames check 0/0，交付级别渲染实际完成

## 11. 许可与第三方

本仓库自己的代码与自研 skill 使用 [MIT License](LICENSE)。仓库同时包含或依赖第三方组件，详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)：

- HyperFrames 0.10.78 及官方 skills：Apache-2.0
- Noto Sans SC Variable 字体：SIL Open Font License 1.1
- GSAP 3.15：按随附的 GSAP 许可文件
- Pi 运行时、百炼模型与相关 SDK：遵循各自许可证与平台条款

---

**声画间** · 本地运行 · 真实调用 · 可抽帧、可审计、可重跑
