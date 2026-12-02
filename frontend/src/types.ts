export interface InputMeta {
  filename: string
  size: number
  kind: 'audio' | 'midi'
}

export interface FileInfo {
  name: string
  size: number
  kind: string
}

export interface Progress {
  index: number
  start_seconds: number
  new_notes: number
  anchor_bar: number
}

export interface Job {
  id: string
  created_at: string
  input: InputMeta
  status: 'queued' | 'running' | 'succeeded' | 'failed'
  stage?: string
  progress?: Progress
  error?: string
  report?: Record<string, unknown>
  files?: FileInfo[]
}

export interface InferenceHealth {
  ok: boolean
  device: string
  cuda_available: boolean
  model_loaded: boolean
  model_id: string
  torch_version?: string
}

export interface SystemInfo {
  inference_ok: boolean
  inference?: InferenceHealth
  error?: string
}
