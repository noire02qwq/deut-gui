package biz

import (
	"context"
	"fmt"
	"io"
	"path"
	"strings"
	"sync"
	"time"

	kerrors "github.com/go-kratos/kratos/v2/errors"
	"github.com/go-kratos/kratos/v2/log"
)

// 任务状态
const (
	StatusQueued    = "queued"
	StatusRunning   = "running"
	StatusSucceeded = "succeeded"
	StatusFailed    = "failed"
)

var audioSuffixes = map[string]bool{
	".wav": true, ".mp3": true, ".flac": true, ".ogg": true,
	".m4a": true, ".aac": true, ".wma": true, ".opus": true,
}

var midiSuffixes = map[string]bool{".mid": true, ".midi": true}

// InputMeta 上传输入的元信息。
type InputMeta struct {
	Filename string `json:"filename"`
	Size     int64  `json:"size"`
	Kind     string `json:"kind"` // audio | midi
}

// Progress 推理过程中的窗口进度。
type Progress struct {
	Index  int     `json:"index"`
	Start  float64 `json:"start_seconds"`
	New    int     `json:"new_notes"`
	Anchor int     `json:"anchor_bar"`
}

// Job 扒谱任务。
type Job struct {
	ID        string         `json:"id"`
	CreatedAt time.Time      `json:"created_at"`
	Input     InputMeta      `json:"input"`
	Status    string         `json:"status"`
	Stage     string         `json:"stage,omitempty"`
	Progress  *Progress      `json:"progress,omitempty"`
	Error     string         `json:"error,omitempty"`
	Report    map[string]any `json:"report,omitempty"`
	Files     []FileInfo     `json:"files,omitempty"`
}

// FileInfo 结果产物。
type FileInfo struct {
	Name string `json:"name"`
	Size int64  `json:"size"`
	Kind string `json:"kind"`
}

// JobRepo 任务持久化接口（含上传文件管理）。
type JobRepo interface {
	Save(job *Job) error
	Get(id string) (*Job, error)
	List() ([]*Job, error)
	Delete(id string) error
	SaveUpload(id, filename string, r io.Reader) (int64, error)
	UploadPath(id, filename string) string
	ResultPath(id string) string
}

// InferenceClient 推理服务客户端接口。
type InferenceClient interface {
	Transcribe(ctx context.Context, inputPath, outputDir, inputType string) (map[string]any, error)
	Health(ctx context.Context) (map[string]any, error)
}

// ResultStore 结果目录访问（与推理服务共享数据卷）。
type ResultStore interface {
	// LiveState 读取运行中任务的 report.json / progress.json。
	LiveState(jobID string) (stage string, prog *Progress, report map[string]any)
	// ListFiles 列出结果产物。
	ListFiles(jobID string) ([]FileInfo, error)
}

// JobUsecase 任务用例。
type JobUsecase struct {
	repo     JobRepo
	infer    InferenceClient
	results  ResultStore
	dataDir  string
	timeout  time.Duration
	uploadMB int64
	log      *log.Helper

	mu sync.Mutex // 限制并发提交，避免推理队列无限膨胀
}

func NewJobUsecase(repo JobRepo, infer InferenceClient, results ResultStore, dataDir string, timeout time.Duration, uploadMB int64, logger log.Logger) *JobUsecase {
	return &JobUsecase{
		repo: repo, infer: infer, results: results,
		dataDir: dataDir, timeout: timeout, uploadMB: uploadMB,
		log: log.NewHelper(logger),
	}
}

// Classify 根据扩展名判定输入类型。
func Classify(filename string) (string, error) {
	ext := strings.ToLower(path.Ext(filename))
	switch {
	case midiSuffixes[ext]:
		return "midi", nil
	case audioSuffixes[ext]:
		return "audio", nil
	default:
		return "", kerrors.BadRequest("UNSUPPORTED_TYPE", "仅支持音频(wav/mp3/flac/ogg/m4a/aac/wma/opus)或MIDI(mid/midi)")
	}
}

// Create 保存上传文件并异步触发扒谱。
func (u *JobUsecase) Create(ctx context.Context, filename string, size int64, r io.Reader) (*Job, error) {
	safeName := path.Base(strings.ReplaceAll(filename, "\\", "/"))
	if safeName == "." || safeName == "/" || safeName == "" {
		return nil, kerrors.BadRequest("BAD_FILENAME", "文件名不合法")
	}
	kind, err := Classify(safeName)
	if err != nil {
		return nil, err
	}
	if size > u.uploadMB {
		return nil, kerrors.BadRequest("FILE_TOO_LARGE", fmt.Sprintf("文件超过上限 %d MB", u.uploadMB>>20))
	}

	u.mu.Lock()
	defer u.mu.Unlock()

	job := &Job{
		ID:        newID(),
		CreatedAt: time.Now().UTC(),
		Input:     InputMeta{Filename: safeName, Size: size, Kind: kind},
		Status:    StatusQueued,
		Stage:     "queued",
	}
	saved, err := u.repo.SaveUpload(job.ID, safeName, r)
	if err != nil {
		return nil, kerrors.InternalServer("SAVE_FAILED", err.Error())
	}
	job.Input.Size = saved
	if err := u.repo.Save(job); err != nil {
		return nil, kerrors.InternalServer("SAVE_FAILED", err.Error())
	}
	go u.run(job.ID, kind)
	return job, nil
}

func (u *JobUsecase) run(jobID, kind string) {
	ctx, cancel := context.WithTimeout(context.Background(), u.timeout)
	defer cancel()

	job, err := u.repo.Get(jobID)
	if err != nil {
		u.log.Errorf("job %s load failed: %v", jobID, err)
		return
	}
	job.Status = StatusRunning
	job.Stage = "starting"
	_ = u.repo.Save(job)

	inputPath := u.repo.UploadPath(jobID, job.Input.Filename)
	outputDir := u.repo.ResultPath(jobID)

	report, err := u.infer.Transcribe(ctx, inputPath, outputDir, kind)
	if err != nil {
		job.Status = StatusFailed
		job.Stage = "failed"
		job.Error = err.Error()
		// 尽量保留推理侧已写的 report
		if _, _, rep := u.results.LiveState(jobID); rep != nil {
			job.Report = rep
		}
		_ = u.repo.Save(job)
		u.log.Errorf("job %s failed: %v", jobID, err)
		return
	}

	job.Status = StatusSucceeded
	job.Stage = "complete"
	job.Report = report
	if files, ferr := u.results.ListFiles(jobID); ferr == nil {
		job.Files = files
	}
	_ = u.repo.Save(job)
	u.log.Infof("job %s done", jobID)
}

// Get 查询任务；运行中时合并实时进度。
func (u *JobUsecase) Get(id string) (*Job, error) {
	job, err := u.repo.Get(id)
	if err != nil {
		return nil, kerrors.NotFound("JOB_NOT_FOUND", "任务不存在")
	}
	if job.Status == StatusRunning || job.Status == StatusQueued {
		if stage, prog, report := u.results.LiveState(id); report != nil || prog != nil {
			if stage != "" {
				job.Stage = stage
			}
			job.Progress = prog
			if report != nil {
				job.Report = report
			}
		}
		if files, ferr := u.results.ListFiles(id); ferr == nil && len(files) > 0 {
			job.Files = files
		}
	}
	return job, nil
}

// List 全部任务（新→旧）。
func (u *JobUsecase) List() ([]*Job, error) {
	jobs, err := u.repo.List()
	if err != nil {
		return nil, kerrors.InternalServer("LIST_FAILED", err.Error())
	}
	out := make([]*Job, 0, len(jobs))
	for _, j := range jobs {
		enriched, err := u.Get(j.ID)
		if err != nil {
			continue
		}
		out = append(out, enriched)
	}
	return out, nil
}

// Files 结果产物列表。
func (u *JobUsecase) Files(id string) ([]FileInfo, error) {
	if _, err := u.repo.Get(id); err != nil {
		return nil, kerrors.NotFound("JOB_NOT_FOUND", "任务不存在")
	}
	files, err := u.results.ListFiles(id)
	if err != nil {
		return nil, kerrors.InternalServer("LIST_FILES_FAILED", err.Error())
	}
	return files, nil
}

// Delete 删除任务与全部文件。
func (u *JobUsecase) Delete(id string) error {
	if err := u.repo.Delete(id); err != nil {
		return kerrors.NotFound("JOB_NOT_FOUND", "任务不存在")
	}
	return nil
}

// System 推理服务状态。
func (u *JobUsecase) System(ctx context.Context) (map[string]any, error) {
	h, err := u.infer.Health(ctx)
	if err != nil {
		return map[string]any{"inference_ok": false, "error": err.Error()}, nil
	}
	return map[string]any{"inference_ok": true, "inference": h}, nil
}
