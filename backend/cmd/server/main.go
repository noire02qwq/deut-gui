package main

import (
	"os"

	"github.com/go-kratos/kratos/v2"
	"github.com/go-kratos/kratos/v2/log"
	"github.com/go-kratos/kratos/v2/middleware/recovery"
	"github.com/go-kratos/kratos/v2/transport/http"

	"duetgui/backend/internal/biz"
	"duetgui/backend/internal/conf"
	"duetgui/backend/internal/data"
	"duetgui/backend/internal/service"
)

func main() {
	cfg := conf.Load()
	logger := log.With(log.NewStdLogger(os.Stdout),
		"ts", log.DefaultTimestamp,
		"service", "duet-gui-backend",
	)

	store, err := data.NewFileStore(cfg.DataDir)
	if err != nil {
		log.NewHelper(logger).Fatalf("init store: %v", err)
	}
	infer := data.NewInferenceClient(cfg.InferenceURL, cfg.InferTimeout)
	uc := biz.NewJobUsecase(store, infer, store, cfg.DataDir, cfg.InferTimeout, cfg.MaxUploadBytes, logger)
	svc := service.NewJobService(uc, store, cfg.MaxUploadBytes)

	srv := http.NewServer(
		http.Address(cfg.HTTPAddr),
		http.Middleware(recovery.Recovery()),
		http.Filter(service.CORS()),
		http.Timeout(cfg.InferTimeout),
	)
	svc.Register(srv.Route("/"))

	app := kratos.New(
		kratos.Name("duet-gui-backend"),
		kratos.Version("1.0.0"),
		kratos.Logger(logger),
		kratos.Server(srv),
	)
	if err := app.Run(); err != nil {
		log.NewHelper(logger).Fatalf("run: %v", err)
	}
}
