package data

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"time"

	"duetgui/backend/internal/biz"
)

// InferenceClient 调用 Python 推理微服务。
type InferenceClient struct {
	base string
	http *http.Client
}

func NewInferenceClient(base string, timeout time.Duration) *InferenceClient {
	return &InferenceClient{
		base: base,
		// 推理可能长达数十分钟，超时由调用方 ctx 控制
		http: &http.Client{Timeout: 0},
	}
}

type transcribeReq struct {
	InputPath string `json:"input_path"`
	OutputDir string `json:"output_dir"`
	InputType string `json:"input_type"`
}

type transcribeResp struct {
	Status    string         `json:"status"`
	InputType string         `json:"input_type"`
	OutputDir string         `json:"output_dir"`
	Report    map[string]any `json:"report"`
}

func (c *InferenceClient) Transcribe(ctx context.Context, inputPath, outputDir, inputType string) (map[string]any, error) {
	body, _ := json.Marshal(transcribeReq{
		InputPath: inputPath,
		OutputDir: outputDir,
		InputType: inputType,
	})
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.base+"/transcribe", bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := c.http.Do(req)
	if err != nil {
		return nil, fmt.Errorf("inference call failed: %w", err)
	}
	defer resp.Body.Close()
	data, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("inference returned %d: %s", resp.StatusCode, truncate(string(data), 500))
	}
	var out transcribeResp
	if err := json.Unmarshal(data, &out); err != nil {
		return nil, err
	}
	if out.Report == nil {
		out.Report = map[string]any{"status": out.Status}
	}
	return out.Report, nil
}

func (c *InferenceClient) Health(ctx context.Context) (map[string]any, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, c.base+"/health", nil)
	if err != nil {
		return nil, err
	}
	resp, err := c.http.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("inference health returned %d", resp.StatusCode)
	}
	out := map[string]any{}
	if err := json.NewDecoder(resp.Body).Decode(&out); err != nil {
		return nil, err
	}
	return out, nil
}

func truncate(s string, n int) string {
	if len(s) > n {
		return s[:n] + "..."
	}
	return s
}

var _ biz.InferenceClient = (*InferenceClient)(nil)
