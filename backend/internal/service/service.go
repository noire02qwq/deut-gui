package service

import (
	"context"
	"io"
	"mime"
	"net/http"
	"path/filepath"
	"strings"

	khttp "github.com/go-kratos/kratos/v2/transport/http"
	kerrors "github.com/go-kratos/kratos/v2/errors"

	"duetgui/backend/internal/biz"
	"duetgui/backend/internal/data"
)

// JobService 扒谱任务 HTTP 服务。
type JobService struct {
	uc    *biz.JobUsecase
	store *data.FileStore
	maxMB int64
}

func NewJobService(uc *biz.JobUsecase, store *data.FileStore, maxUploadBytes int64) *JobService {
	return &JobService{uc: uc, store: store, maxMB: maxUploadBytes}
}

// Register 注册全部路由。
func (s *JobService) Register(r *khttp.Router) {
	r.GET("/api/v1/health", s.health)
	r.GET("/api/v1/system", s.system)
	r.GET("/api/v1/jobs", s.listJobs)
	r.POST("/api/v1/jobs", s.createJob)
	r.GET("/api/v1/jobs/{id}", s.getJob)
	r.DELETE("/api/v1/jobs/{id}", s.deleteJob)
	r.GET("/api/v1/jobs/{id}/files", s.listFiles)
	r.GET("/api/v1/jobs/{id}/files/{name}", s.downloadFile)
}

func (s *JobService) health(ctx khttp.Context) error {
	return ctx.JSON(http.StatusOK, map[string]any{"ok": true, "service": "duet-gui-backend"})
}

func (s *JobService) system(ctx khttp.Context) error {
	info, err := s.uc.System(ctx)
	if err != nil {
		return err
	}
	return ctx.JSON(http.StatusOK, info)
}

func (s *JobService) listJobs(ctx khttp.Context) error {
	jobs, err := s.uc.List()
	if err != nil {
		return err
	}
	if jobs == nil {
		jobs = []*biz.Job{}
	}
	return ctx.JSON(http.StatusOK, map[string]any{"jobs": jobs})
}

func (s *JobService) createJob(ctx khttp.Context) error {
	req := ctx.Request()
	req.Body = http.MaxBytesReader(ctx.Response(), req.Body, s.maxMB+(1<<20))
	if err := req.ParseMultipartForm(8 << 20); err != nil {
		return kerrors.BadRequest("BAD_UPLOAD", "无法解析上传内容（可能超过大小上限）")
	}
	file, header, err := req.FormFile("file")
	if err != nil {
		return kerrors.BadRequest("NO_FILE", "缺少上传字段 file")
	}
	defer file.Close()

	job, err := s.uc.Create(ctx, header.Filename, header.Size, io.LimitReader(file, s.maxMB))
	if err != nil {
		return err
	}
	return ctx.JSON(http.StatusCreated, job)
}

func (s *JobService) getJob(ctx khttp.Context) error {
	job, err := s.uc.Get(ctx.Vars().Get("id"))
	if err != nil {
		return err
	}
	return ctx.JSON(http.StatusOK, job)
}

func (s *JobService) deleteJob(ctx khttp.Context) error {
	if err := s.uc.Delete(ctx.Vars().Get("id")); err != nil {
		return err
	}
	return ctx.JSON(http.StatusOK, map[string]any{"deleted": true})
}

func (s *JobService) listFiles(ctx khttp.Context) error {
	files, err := s.uc.Files(ctx.Vars().Get("id"))
	if err != nil {
		return err
	}
	if files == nil {
		files = []biz.FileInfo{}
	}
	return ctx.JSON(http.StatusOK, map[string]any{"files": files})
}

func (s *JobService) downloadFile(ctx khttp.Context) error {
	id := ctx.Vars().Get("id")
	name := ctx.Vars().Get("name")
	// __input__ 特殊名称 → 回放用户上传的原始文件
	if name == "__input__" {
		full, err := s.store.InputFilePath(id)
		if err != nil {
			return kerrors.NotFound("FILE_NOT_FOUND", "原始输入文件不存在")
		}
		job, jerr := s.uc.Get(id)
		dispName := "input"
		ctype := "application/octet-stream"
		if jerr == nil {
			dispName = job.Input.Filename
			if job.Input.Kind == "audio" {
				ctype = "audio/mpeg"
				if ext := strings.ToLower(filepath.Ext(dispName)); ext == ".wav" {
					ctype = "audio/wav"
				}
			} else {
				ctype = "audio/midi"
			}
		}
		w := ctx.Response()
		w.Header().Set("Content-Type", ctype)
		w.Header().Set("Content-Disposition", mime.FormatMediaType("inline", map[string]string{"filename": dispName}))
		f, err := openFile(full)
		if err != nil {
			return kerrors.NotFound("FILE_NOT_FOUND", "原始输入文件不存在")
		}
		defer f.Close()
		w.WriteHeader(http.StatusOK)
		_, _ = io.Copy(w, f)
		return nil
	}
	full, err := s.store.ResultFilePath(id, name)
	if err != nil {
		return kerrors.NotFound("FILE_NOT_FOUND", "结果文件不存在")
	}
	ctype := mime.TypeByExtension(strings.ToLower(filepath.Ext(name)))
	if ctype == "" {
		ctype = "application/octet-stream"
	}
	w := ctx.Response()
	w.Header().Set("Content-Type", ctype)
	w.Header().Set("Content-Disposition", mime.FormatMediaType("attachment", map[string]string{"filename": name}))
	f, err := openFile(full)
	if err != nil {
		return kerrors.NotFound("FILE_NOT_FOUND", "结果文件不存在")
	}
	defer f.Close()
	w.WriteHeader(http.StatusOK)
	_, _ = io.Copy(w, f)
	return nil
}

// CORS 本地桌面场景下的宽松跨域（Wails Webview 会跨源访问）。
func CORS() khttp.FilterFunc {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Access-Control-Allow-Origin", "*")
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
			if r.Method == http.MethodOptions {
				w.WriteHeader(http.StatusNoContent)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

// 确保 context.Context 满足 khttp.Context 的嵌入。
var _ = context.Background
