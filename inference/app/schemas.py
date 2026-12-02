from typing import Literal, Optional

from pydantic import BaseModel, Field


class TranscribeRequest(BaseModel):
    input_path: str = Field(..., description="输入文件绝对路径（容器内共享数据卷）")
    output_dir: str = Field(..., description="输出目录绝对路径，必须不存在")
    input_type: Literal["auto", "midi", "audio"] = "auto"


class TranscribeResponse(BaseModel):
    status: str
    input_type: str
    output_dir: str
    report: dict


class HealthResponse(BaseModel):
    ok: bool
    device: str
    cuda_available: bool
    model_loaded: bool
    model_id: str
    torch_version: Optional[str] = None
