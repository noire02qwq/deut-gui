"""DuET 扒谱封装：懒加载模型、设备自动选择、串行执行与进度落盘。"""

import json
import os
import threading
import time
from pathlib import Path

MIDI_SUFFIXES = {".mid", ".midi"}


class TranscribeError(Exception):
    pass


class Transcriber:
    def __init__(self) -> None:
        self.model_id = os.getenv("MODEL_ID", "Wayne42/DuET")
        self.device_pref = os.getenv("DEVICE", "auto").lower()
        self.data_dir = Path(os.getenv("DATA_DIR", "/data")).resolve()
        # 本地权重目录（config.json + model.safetensors 齐全时优先使用，无需联网）
        self.local_model_dir = Path(
            os.getenv("MODEL_DIR", str(self.data_dir / "models" / "DuET"))
        )
        threads = int(os.getenv("TORCH_THREADS", "4"))
        self._threads = max(1, threads)
        self._model = None
        self._lock = threading.Lock()  # 同一进程串行扒谱，避免显存/内存互相挤占
        self._load_lock = threading.Lock()

    # ---------- 设备与模型 ----------

    def _torch(self):
        import torch

        return torch

    def resolve_device(self) -> str:
        torch = self._torch()
        if self.device_pref == "cpu":
            return "cpu"
        if self.device_pref == "cuda":
            if not torch.cuda.is_available():
                raise TranscribeError("DEVICE=cuda 但当前环境没有可用的 CUDA")
            return "cuda"
        return "cuda" if torch.cuda.is_available() else "cpu"

    @property
    def model_loaded(self) -> bool:
        return self._model is not None

    def ensure_model(self):
        with self._load_lock:
            if self._model is None:
                torch = self._torch()
                torch.set_num_threads(self._threads)
                torch.backends.cuda.matmul.allow_tf32 = False
                torch.backends.cudnn.allow_tf32 = False
                from duet import DuET

                model_id = self.model_id
                if (self.local_model_dir / "config.json").is_file() and (
                    self.local_model_dir / "model.safetensors"
                ).is_file():
                    model_id = str(self.local_model_dir)
                    print(f"[transcriber] using local model bundle: {model_id}", flush=True)

                # 网络抖动时重试权重下载；本地目录加载无需下载
                last = None
                for attempt in range(4):
                    try:
                        self._model = DuET.from_pretrained(
                            model_id,
                            device=self.resolve_device(),
                            local_files_only=False,
                        )
                        break
                    except Exception as exc:  # noqa: BLE001
                        last = exc
                        print(f"[transcriber] load attempt {attempt + 1} failed: {exc}", flush=True)
                        time.sleep(5 * (attempt + 1))
                if self._model is None:
                    raise TranscribeError(
                        f"模型加载失败（请检查网络或将权重放入 {self.local_model_dir}）: {last}"
                    )
            return self._model

    def prefetch(self) -> None:
        """启动后台预热：提前下载/加载权重，首个任务不用等。"""
        try:
            self.ensure_model()
        except Exception as exc:  # 预热失败不致命，首个任务时再报错
            print(f"[transcriber] prefetch failed: {exc}", flush=True)

    # ---------- 扒谱 ----------

    def classify(self, input_path: Path, input_type: str) -> str:
        if input_type != "auto":
            return input_type
        return "midi" if input_path.suffix.lower() in MIDI_SUFFIXES else "audio"

    def _guard_paths(self, input_path: Path, output_dir: Path) -> None:
        for p in (input_path, output_dir):
            try:
                p.resolve().relative_to(self.data_dir)
            except ValueError:
                raise TranscribeError(f"路径必须位于共享数据卷 {self.data_dir} 内: {p}")
        if not input_path.is_file():
            raise TranscribeError(f"输入文件不存在: {input_path}")
        if output_dir.exists():
            raise TranscribeError(f"输出目录必须是新目录: {output_dir}")

    def transcribe(self, input_path: str, output_dir: str, input_type: str = "auto") -> dict:
        src = Path(input_path)
        dst = Path(output_dir)
        self._guard_paths(src, dst)
        kind = self.classify(src, input_type)

        with self._lock:
            model = self.ensure_model()
            device = str(model.device)

            def progress(detail: dict) -> None:
                try:
                    dst.mkdir(parents=True, exist_ok=True)
                    (dst / "progress.json").write_text(
                        json.dumps(detail, ensure_ascii=False), encoding="utf-8"
                    )
                except OSError:
                    pass

            try:
                if kind == "midi":
                    report = model.transcribe(str(src), str(dst), progress=progress)
                else:
                    report = model.transcribe_audio(str(src), str(dst), progress=progress)
            except Exception as exc:
                raise TranscribeError(str(exc)) from exc

        return {
            "status": report.get("status", "complete"),
            "input_type": kind,
            "device": device,
            "output_dir": str(dst),
            "report": report,
        }
