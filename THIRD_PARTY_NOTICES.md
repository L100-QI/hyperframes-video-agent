# Third-party notices

This repository contains or depends on the following third-party components.
The MIT license in [LICENSE](LICENSE) applies to this repository's original
code and the `bailian-short-video` skill, not to the third-party components
listed here.

| Component | Use in this repository | License / terms |
| --- | --- | --- |
| HyperFrames CLI and official skills (`hyperframes@0.10.78`, `heygen-com/hyperframes`) | Pinned dependency; six core skills under [`.agents/skills`](.agents/skills); composition renderer | Apache License 2.0. Full text: [HyperFrames-LICENSE.txt](docs/licenses/HyperFrames-LICENSE.txt) |
| `@earendil-works/pi-coding-agent` 1.12.0 | Embedded Pi runtime and SDK | MIT/upstream package license; see `node_modules/@earendil-works/pi-coding-agent` after install |
| Noto Sans SC Variable (`@fontsource-variable/noto-sans-sc` 6.0.0) | Bundled Chinese display font in [templates/microcourse/assets/fonts](templates/microcourse/assets/fonts) and the rendered example projects | SIL Open Font License 1.1. Full text: [Noto Sans SC license](templates/microcourse/assets/fonts/NotoSansSC-LICENSE.txt) |
| GSAP 3.15.0 | Bundled browser animation runtime in [templates/microcourse/assets/vendor/gsap.min.js](templates/microcourse/assets/vendor/gsap.min.js); obtained from HyperFrames' vendored package | GSAP Standard "No Charge" License. Full text: [GSAP-Standard-License.txt](docs/licenses/GSAP-Standard-License.txt); terms page: <https://gsap.com/standard-license> |
| React 19, Vite, Fastify, TypeBox, Zod and other npm dependencies | Application runtime, UI, schema validation and build tooling | Their respective package licenses in `node_modules` after install |
| Alibaba Cloud Model Studio (Bailian) APIs | Text model `qwen3.8-flash` and speech synthesis `cosyvoice-v2` (CosyVoice) | Subject to Alibaba Cloud Model Studio service terms, model availability, pricing and usage policies |
| Agent Skills conventions | Skill file format | See the Agent Skills specification and the licenses of the above skill authors |

No API keys, credentials, student records, personal recordings or third-party
course materials from the training handout are included in this repository.
