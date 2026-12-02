package main

import (
	"context"
	"embed"
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"

	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
	wailsrt "github.com/wailsapp/wails/v2/pkg/runtime"
)

//go:embed all:frontend/dist
var assets embed.FS

// Config 桌面壳配置（含用户选择的安装路径）。
type Config struct {
	InstallDir string `json:"installDir"` // 安装/栈目录（用户可选）
	BackendURL string `json:"backendUrl"` // 后端地址（前端 API 基址）
	StackPort  string `json:"stackPort"`  // 前端端口
}

type App struct {
	ctx        context.Context
	configPath string
	cfg        Config
}

func NewApp() *App {
	return &App{}
}

func defaultInstallDir() string {
	base, err := os.UserConfigDir()
	if err != nil {
		base = "."
	}
	return filepath.Join(base, "DuET-GUI")
}

func (a *App) loadConfig() {
	data, err := os.ReadFile(a.configPath)
	if err != nil {
		a.cfg = Config{
			InstallDir: defaultInstallDir(),
			BackendURL: "http://localhost:8010",
			StackPort:  "3000",
		}
		return
	}
	_ = json.Unmarshal(data, &a.cfg)
	if a.cfg.InstallDir == "" {
		a.cfg.InstallDir = defaultInstallDir()
	}
	if a.cfg.BackendURL == "" {
		a.cfg.BackendURL = "http://localhost:8010"
	}
	if a.cfg.StackPort == "" {
		a.cfg.StackPort = "3000"
	}
}

func (a *App) saveConfig() error {
	if err := os.MkdirAll(filepath.Dir(a.configPath), 0o755); err != nil {
		return err
	}
	data, _ := json.MarshalIndent(a.cfg, "", "  ")
	return os.WriteFile(a.configPath, data, 0o644)
}

func (a *App) startup(ctx context.Context) {
	a.ctx = ctx
	base, err := os.UserConfigDir()
	if err != nil {
		base = "."
	}
	a.configPath = filepath.Join(base, "DuET-GUI", "config.json")
	a.loadConfig()
}

// ---------- 前端绑定 ----------

// GetConfig 读取当前配置。
func (a *App) GetConfig() Config { return a.cfg }

// ChooseInstallDir 弹出目录选择框，选择安装路径。
func (a *App) ChooseInstallDir() (string, error) {
	dir, err := wailsrt.OpenDirectoryDialog(a.ctx, wailsrt.OpenDialogOptions{
		Title:            "选择安装路径",
		DefaultDirectory: a.cfg.InstallDir,
	})
	if err != nil || dir == "" {
		return a.cfg.InstallDir, err
	}
	a.cfg.InstallDir = dir
	return dir, a.saveConfig()
}

// SaveConfig 保存配置。
func (a *App) SaveConfig(cfg Config) error {
	a.cfg = cfg
	return a.saveConfig()
}

// OpenInBrowser 用系统浏览器打开 URL。
func (a *App) OpenInBrowser(url string) error {
	wailsrt.BrowserOpenURL(a.ctx, url)
	return nil
}

// InstallStack 把服务栈文件复制到安装目录（幂等）。
func (a *App) InstallStack(bundleDir string) (string, error) {
	dst := a.cfg.InstallDir
	if err := os.MkdirAll(dst, 0o755); err != nil {
		return "", err
	}
	// bundleDir 为随安装包分发的栈目录（含 docker-compose.yml 等）
	entries, err := os.ReadDir(bundleDir)
	if err != nil {
		return "", fmt.Errorf("找不到打包内容 %s: %w", bundleDir, err)
	}
	for _, e := range entries {
		src := filepath.Join(bundleDir, e.Name())
		target := filepath.Join(dst, e.Name())
		if e.IsDir() {
			if err := copyDir(src, target); err != nil {
				return "", err
			}
			continue
		}
		if err := copyFile(src, target); err != nil {
			return "", err
		}
	}
	return dst, nil
}

// StackUp 在安装目录执行 docker compose up -d。
func (a *App) StackUp() (string, error) {
	return a.runCompose("up", "-d")
}

// StackDown 停止服务栈。
func (a *App) StackDown() (string, error) {
	return a.runCompose("down")
}

// StackStatus 查看服务栈状态。
func (a *App) StackStatus() (string, error) {
	return a.runCompose("ps")
}

func (a *App) runCompose(args ...string) (string, error) {
	cmdName := "docker"
	full := append([]string{"compose"}, args...)
	cmd := exec.Command(cmdName, full...)
	cmd.Dir = a.cfg.InstallDir
	out, err := cmd.CombinedOutput()
	if err != nil {
		return string(out), fmt.Errorf("%v: %s", err, out)
	}
	return string(out), nil
}

func copyFile(src, dst string) error {
	data, err := os.ReadFile(src)
	if err != nil {
		return err
	}
	return os.WriteFile(dst, data, 0o644)
}

func copyDir(src, dst string) error {
	if err := os.MkdirAll(dst, 0o755); err != nil {
		return err
	}
	entries, err := os.ReadDir(src)
	if err != nil {
		return err
	}
	for _, e := range entries {
		s := filepath.Join(src, e.Name())
		d := filepath.Join(dst, e.Name())
		if e.IsDir() {
			if err := copyDir(s, d); err != nil {
				return err
			}
			continue
		}
		if err := copyFile(s, d); err != nil {
			return err
		}
	}
	return nil
}

func main() {
	app := NewApp()
	err := wails.Run(&options.App{
		Title:     "DuET 扒谱工作台",
		Width:     1320,
		Height:    860,
		MinWidth:  980,
		MinHeight: 620,
		AssetServer: &assetserver.Options{
			Assets: assets,
		},
		OnStartup: app.startup,
		Bind:      []interface{}{app},
	})
	if err != nil {
		fmt.Println("Error:", err)
		os.Exit(1)
	}
}
