package data

import (
	"encoding/json"
	"errors"
	"io"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"

	"duetgui/backend/internal/biz"
)

// FileStore 基于共享数据卷的任务存储（JSON 文件 + 上传/结果目录）。
type FileStore struct {
	root string
	mu   sync.Mutex
}

func NewFileStore(root string) (*FileStore, error) {
	for _, sub := range []string{"jobs", "uploads", "results"} {
		if err := os.MkdirAll(filepath.Join(root, sub), 0o755); err != nil {
			return nil, err
		}
	}
	return &FileStore{root: root}, nil
}

func (s *FileStore) jobFile(id string) string {
	return filepath.Join(s.root, "jobs", id+".json")
}

func (s *FileStore) UploadPath(id, filename string) string {
	return filepath.Join(s.root, "uploads", id, filename)
}

func (s *FileStore) ResultPath(id string) string {
	return filepath.Join(s.root, "results", id)
}

// SaveUpload 落盘上传内容，返回实际字节数。
func (s *FileStore) SaveUpload(id, filename string, r io.Reader) (int64, error) {
	dir := filepath.Join(s.root, "uploads", id)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return 0, err
	}
	f, err := os.Create(filepath.Join(dir, filename))
	if err != nil {
		return 0, err
	}
	defer f.Close()
	return io.Copy(f, r)
}

func (s *FileStore) Save(job *biz.Job) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	data, err := json.MarshalIndent(job, "", "  ")
	if err != nil {
		return err
	}
	tmp := s.jobFile(job.ID) + ".tmp"
	if err := os.WriteFile(tmp, data, 0o644); err != nil {
		return err
	}
	return os.Rename(tmp, s.jobFile(job.ID))
}

func (s *FileStore) Get(id string) (*biz.Job, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if !validID(id) {
		return nil, errors.New("invalid id")
	}
	data, err := os.ReadFile(s.jobFile(id))
	if err != nil {
		return nil, err
	}
	job := new(biz.Job)
	if err := json.Unmarshal(data, job); err != nil {
		return nil, err
	}
	return job, nil
}

func (s *FileStore) List() ([]*biz.Job, error) {
	entries, err := os.ReadDir(filepath.Join(s.root, "jobs"))
	if err != nil {
		return nil, err
	}
	var jobs []*biz.Job
	for _, e := range entries {
		if e.IsDir() || !strings.HasSuffix(e.Name(), ".json") {
			continue
		}
		id := strings.TrimSuffix(e.Name(), ".json")
		if job, err := s.Get(id); err == nil {
			jobs = append(jobs, job)
		}
	}
	sort.Slice(jobs, func(i, j int) bool {
		return jobs[i].CreatedAt.After(jobs[j].CreatedAt)
	})
	return jobs, nil
}

func (s *FileStore) Delete(id string) error {
	if _, err := s.Get(id); err != nil {
		return err
	}
	_ = os.Remove(s.jobFile(id))
	_ = os.RemoveAll(filepath.Join(s.root, "uploads", id))
	_ = os.RemoveAll(filepath.Join(s.root, "results", id))
	return nil
}

// LiveState 读取运行中任务的实时进度（progress.json / report.json）。
func (s *FileStore) LiveState(id string) (string, *biz.Progress, map[string]any) {
	dir := s.ResultPath(id)
	var stage string
	var prog *biz.Progress
	var report map[string]any

	if data, err := os.ReadFile(filepath.Join(dir, "report.json")); err == nil {
		rep := map[string]any{}
		if json.Unmarshal(data, &rep) == nil {
			report = rep
			if st, ok := rep["stage"].(string); ok {
				stage = st
			}
		}
	}
	if data, err := os.ReadFile(filepath.Join(dir, "progress.json")); err == nil {
		p := new(biz.Progress)
		if json.Unmarshal(data, p) == nil {
			prog = p
		}
	}
	return stage, prog, report
}

// ListFiles 列出结果产物。
func (s *FileStore) ListFiles(id string) ([]biz.FileInfo, error) {
	entries, err := os.ReadDir(s.ResultPath(id))
	if err != nil {
		if os.IsNotExist(err) {
			return nil, nil
		}
		return nil, err
	}
	files := make([]biz.FileInfo, 0, len(entries))
	for _, e := range entries {
		if e.IsDir() || e.Name() == "progress.json" {
			continue
		}
		info, err := e.Info()
		if err != nil {
			continue
		}
		files = append(files, biz.FileInfo{
			Name: e.Name(),
			Size: info.Size(),
			Kind: fileKind(e.Name()),
		})
	}
	sort.Slice(files, func(i, j int) bool { return files[i].Name < files[j].Name })
	return files, nil
}

// ResultFilePath 校验并返回结果文件绝对路径。
func (s *FileStore) ResultFilePath(id, name string) (string, error) {
	if !validID(id) || strings.ContainsAny(name, "/\\") {
		return "", errors.New("invalid path")
	}
	full := filepath.Join(s.ResultPath(id), filepath.Base(name))
	if _, err := os.Stat(full); err != nil {
		return "", err
	}
	return full, nil
}

// InputFilePath 返回上传的原始输入文件路径。
func (s *FileStore) InputFilePath(id string) (string, error) {
	if !validID(id) {
		return "", errors.New("invalid id")
	}
	dir := filepath.Join(s.root, "uploads", id)
	entries, err := os.ReadDir(dir)
	if err != nil {
		return "", err
	}
	for _, e := range entries {
		if !e.IsDir() {
			return filepath.Join(dir, e.Name()), nil
		}
	}
	return "", errors.New("input file not found")
}

func fileKind(name string) string {
	switch strings.ToLower(filepath.Ext(name)) {
	case ".musicxml", ".xml":
		return "musicxml"
	case ".mid", ".midi":
		return "midi"
	case ".json":
		return "json"
	case ".csv":
		return "csv"
	case ".npz":
		return "npz"
	default:
		return "file"
	}
}

func validID(id string) bool {
	if len(id) != 36 {
		return false
	}
	for _, c := range id {
		if c != '-' && (c < '0' || c > '9') && (c < 'a' || c > 'f') {
			return false
		}
	}
	return true
}

var _ biz.JobRepo = (*FileStore)(nil)
var _ biz.ResultStore = (*FileStore)(nil)

// 时间戳格式工具，供日志使用。
func FormatTime(t time.Time) string { return t.Format(time.RFC3339) }
