# DuET 桌面版（Wails 壳）

复用 `../frontend` 的 Vite+React+Tamagui 界面，Go 侧用 Wails v2 包成 Windows 桌面应用：

- **选择安装路径**：应用内弹目录框选择安装目录；用 `-nsis` 构建时安装器自带目录选择页
- **打包全部内容**：`../scripts/package-all.ps1` 会把三镜像（`docker save`）、compose 文件、模型目录占位、桌面 exe 装进一个分发包
- **管理服务栈**：应用内按钮在安装目录执行 `docker compose up -d / down / ps`（需要本机 Docker Desktop）

## 构建

前置：Go 1.25+、Node 20+、WebView2 Runtime（Win11 自带）。

```powershell
# 1. 安装 Wails CLI（一次）
go install github.com/wailsapp/wails/v2/cmd/wails@latest

# 2. 构建桌面 exe（输出 desktop/build/bin/DuET-GUI.exe）
cd E:\duet-gui\desktop
wails build

# 3.（可选）带安装器（支持选择安装路径的 Setup.exe）
winget install NSIS.NSIS      # 装 makensis
wails build -nsis             # 输出 DuET-GUI-AMD64-Setup.exe
```

也可以直接跑 `E:\duet-gui\scripts\build-desktop.ps1`，它会自动完成前端构建、产物拷贝与 wails build。

## 全量打包（分发给别人）

```powershell
E:\duet-gui\scripts\package-all.ps1
```

产物在 `E:\duet-gui\dist\duet-gui-bundle\`：

```
duet-gui-bundle/
├── DuET-GUI.exe              # 桌面壳
├── docker-compose.yml        # 服务栈
├── docker-compose.gpu.yml
├── frontend/ backend/ inference/ vendor/   # 源码（便于目标机重新 build）
├── models/DuET/              # 权重放置目录（把两个权重文件放进来）
├── images/duet-gui-images.tar.gz   # 三镜像离线包（docker load -i）
└── README.txt
```

目标机流程：解压 →（可选 `docker load`）→ 运行 `DuET-GUI.exe` → 选择安装路径 → 启动服务栈。
