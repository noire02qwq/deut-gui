"""DuET 推理微服务：FastAPI 之上的一层薄封装。"""

import os
import threading

from fastapi import FastAPI, HTTPException

from .schemas import HealthResponse, TranscribeRequest, TranscribeResponse
from .transcriber import TranscribeError, Transcriber

app = FastAPI(title="DuET Inference", version="1.0.0")
transcriber = Transcriber()


@app.on_event("startup")
def _startup() -> None:
    if os.getenv("PREFETCH_MODEL", "1") == "1":
        threading.Thread(target=transcriber.prefetch, daemon=True).start()


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    torch = transcriber._torch()
    try:
        device = transcriber.resolve_device()
    except TranscribeError:
        device = "unavailable"
    return HealthResponse(
        ok=True,
        device=device,
        cuda_available=torch.cuda.is_available(),
        model_loaded=transcriber.model_loaded,
        model_id=transcriber.model_id,
        torch_version=torch.__version__,
    )


@app.post("/transcribe", response_model=TranscribeResponse)
def transcribe(req: TranscribeRequest) -> TranscribeResponse:
    try:
        result = transcriber.transcribe(req.input_path, req.output_dir, req.input_type)
    except TranscribeError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:  # 推理内部错误
        raise HTTPException(status_code=500, detail=f"transcribe failed: {exc}") from exc
    return TranscribeResponse(**result)
