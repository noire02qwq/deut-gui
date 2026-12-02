# DuET 扒谱工作台（duet-gui）

把钢琴音频 / 演奏 MIDI 变成可读五线谱的桌面级 Web 工具：导入文件 → DuET 模型推理 → 下载 MusicXML / MIDI / 逐音符数据，网页内直接预览乐谱与音符卷帘。

基于 [wei-zeng98/DuET](https://github.com/wei-zeng98/DuET)（Note–Frame Dual Encoding for Piano Performance-to-Score Transcription）。

```mermaid
flowchart LR
    A[浏览器 GUI<br/>Vite+React+Tamagui<br/>:3000] -->|/api 反代| B[Kratos 后端<br/>Go 任务/文件服务<br/>:8010]
    B -->|HTTP| C[推理微服务<br/>FastAPI + DuET<br/>:8001]
    C -->|读写| V[(共享数据卷 /data<br/>uploads / results / models)]
    B -->|读写| V
    C -.->|首次联网下载或读本地| M[模型权重<br/>models/DuET]
```

三个 Docker 容器：`frontend`（nginx + 前端静态资源）、`backend`（Go Kratos）、`inference`（Python + PyTorch + DuET + Transkun）。

## 快速开始

前置：Docker Desktop（WSL2）。

```powershell
cd E:\duet-gui

# 1. 准备模型权重（见下一节，重要）

# 2. 启动
docker compose up -d --build     # 旧版 docker-compose 亦可

# 3. 打开
#    http://localhost:3000
```

拖入 `.wav/.mp3/.flac/.ogg/.m4a/.mid` 等文件即可开始扒谱。任务完成后可：

- 预览 `score.musicxml` 五线谱（可缩放）
- 钢琴卷帘预览 `score.mid`，点击音符发声
- 试听原始音频
- 下载全部产物（MusicXML、MIDI、notes.json、frames.csv、report.json 等）

## 模型权重（必读）

DuET 权重托管在 Hugging Face `Wayne42/DuET`，**国内网络经常连不上 HF**。两种准备方式：

**方式 A（推荐，离线可靠）**：手动下载两个文件，放进 `E:\duet-gui\models\DuET\`：

| 文件 | 下载地址 |
|------|----------|
| `config.json` | https://huggingface.co/Wayne42/DuET/resolve/main/config.json |
| `model.safetensors` | https://huggingface.co/Wayne42/DuET/resolve/main/model.safetensors |

网络不佳时可把域名换成 `hf-mirror.com`（如 `https://hf-mirror.com/Wayne42/DuET/resolve/main/model.safetensors`），用支持断点续传的工具下载后放入该目录。推理服务检测到 `config.json` + `model.safetensors` 齐全时**自动优先使用本地权重**（日志里会打印 `using local model bundle`）。

**方式 B**：网络通畅时无需任何操作，服务会在后台自动从 Hugging Face 下载并缓存（`.env` 里可配 `HF_ENDPOINT`、`HF_TOKEN`）。

> 权重许可为 **CC BY-NC 4.0**（非商业），代码为 MIT。详见上游仓库 LICENSE-MODEL。

放置权重后重启推理容器：`docker compose restart inference`。

## GPU 模式

CPU 任何机器都能跑（音频输入还要过 Transkun，耗时较长）。有 NVIDIA GPU + NVIDIA Container Toolkit 时：

```powershell
docker compose -f docker-compose.yml -f docker-compose.gpu.yml up -d --build
```

设备选择默认 `auto`（有 CUDA 用 GPU，否则 CPU），可在 `.env` 里强制 `DEVICE=cpu` / `DEVICE=cuda`。

## 端口与配置

| 服务 | 宿主端口 | 说明 |
|------|---------|------|
| frontend | 3000 | 网页入口（nginx，/api 反代后端） |
| backend | 8010 | Kratos API（本机 8000 被占用时选了 8010） |
| inference | 8001 | 推理服务（调试用） |

配置项见 `.env.example`（复制为 `.env` 后修改）：上传大小上限、扒谱超时、设备、HF token 等。

## 目录结构

```
duet-gui/
├── docker-compose.yml        # 三服务编排（另有 .gpu.yml 变体）
├── frontend/                 # Vite + React + Tamagui（OSMD 乐谱渲染、MIDI 卷帘）
├── backend/                  # Go Kratos：任务队列、上传、结果文件、推理调用
├── inference/                # FastAPI 封装 DuET/Transkun（Dockerfile 支持 CPU/CUDA）
│   └── wheels/               # 本地 torch CPU 轮子（不入库，需自备；构建期离线安装，可选）
├── vendor/DuET/              # 上游 DuET 推理代码（构建时装入镜像）
├── desktop/                  # Wails 桌面壳（可选，打包全部内容 + 选择安装路径）
├── models/DuET/              # 权重放置目录（不入库；config.json + model.safetensors）
├── scripts/                  # 测试 MIDI 生成、桌面打包脚本
└── test-performance.mid      # 示例输入
```

## API 一览（backend :8010）

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/v1/health` | 健康检查 |
| GET | `/api/v1/system` | 推理服务状态（设备/模型） |
| POST | `/api/v1/jobs` | multipart `file` 上传并创建任务 |
| GET | `/api/v1/jobs` | 任务列表 |
| GET | `/api/v1/jobs/{id}` | 任务详情（含实时进度） |
| DELETE | `/api/v1/jobs/{id}` | 删除任务与文件 |
| GET | `/api/v1/jobs/{id}/files` | 结果文件列表 |
| GET | `/api/v1/jobs/{id}/files/{name}` | 下载结果文件（`__input__`=原文件） |

## Wails 桌面版（可选）

`desktop/` 是 Wails v2 桌面壳：复用同一套前端，打包时可把 compose 栈与 Docker 镜像一起分发，安装器支持选择安装路径。构建说明见 `desktop/README.md`。

## 常见问题

- **拉镜像/装包很慢或失败**：本项目已在构建里内置国内源（dockerproxy 镜像加速、清华 apt/pip、goproxy.cn、npmmirror）。若仍失败，重试即可，Docker 层有缓存。
- **8000 端口被占**：backend 宿主端口已映射为 8010，如仍冲突改 `docker-compose.yml` 的 `ports`。
- **任务失败显示「模型加载失败」**：权重没就位或 HF 被墙——按上文「模型权重」一节放置本地权重后重启 inference。
- **CPU 上音频任务很慢**：正常现象（Transkun + DuET 都在 CPU 上跑），MIDI 输入会快得多；有 GPU 用 GPU 模式。

## 许可

- 本仓库代码：MIT（见 LICENSE）
- DuET 模型权重：CC BY-NC 4.0（非商业），归上游 [wei-zeng98/DuET](https://github.com/wei-zeng98/DuET) 所有；权重不入库，按上文「模型权重」一节自取
