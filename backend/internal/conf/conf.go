package conf

import (
	"os"
	"strconv"
	"time"
)

// Config 从环境变量读取运行配置。
type Config struct {
	HTTPAddr       string
	DataDir        string
	InferenceURL   string
	InferTimeout   time.Duration
	MaxUploadBytes int64
}

func Load() Config {
	return Config{
		HTTPAddr:       getenv("HTTP_ADDR", ":8000"),
		DataDir:        getenv("DATA_DIR", "/data"),
		InferenceURL:   getenv("INFERENCE_URL", "http://inference:8001"),
		InferTimeout:   time.Duration(getenvInt("INFER_TIMEOUT_MINUTES", 180)) * time.Minute,
		MaxUploadBytes: int64(getenvInt("MAX_UPLOAD_MB", 512)) << 20,
	}
}

func getenv(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}

func getenvInt(key string, def int) int {
	if v := os.Getenv(key); v != "" {
		if n, err := strconv.Atoi(v); err == nil && n > 0 {
			return n
		}
	}
	return def
}
