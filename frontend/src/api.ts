import type { Job, SystemInfo, FileInfo } from './types'

// 桌面壳（Wails）可通过 window.__DUET_API_BASE__ 覆盖后端地址
declare global {
  interface Window {
    __DUET_API_BASE__?: string
  }
}

export function apiBase(): string {
  return window.__DUET_API_BASE__ ?? ''
}

function url(path: string): string {
  return `${apiBase()}${path}`
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url(path), init)
  if (!res.ok) {
    let detail = res.statusText
    try {
      const body = await res.json()
      detail = body.message || body.reason || body.error || detail
    } catch {
      /* keep statusText */
    }
    throw new Error(detail)
  }
  return res.json() as Promise<T>
}

export const api = {
  system: () => req<SystemInfo>('/api/v1/system'),
  listJobs: () => req<{ jobs: Job[] }>('/api/v1/jobs'),
  getJob: (id: string) => req<Job>(`/api/v1/jobs/${id}`),
  deleteJob: (id: string) =>
    req<{ deleted: boolean }>(`/api/v1/jobs/${id}`, { method: 'DELETE' }),
  listFiles: (id: string) =>
    req<{ files: FileInfo[] }>(`/api/v1/jobs/${id}/files`),

  fileUrl: (id: string, name: string) =>
    url(`/api/v1/jobs/${id}/files/${encodeURIComponent(name)}`),

  async fetchFileText(id: string, name: string): Promise<string> {
    const res = await fetch(this.fileUrl(id, name))
    if (!res.ok) throw new Error(`无法读取 ${name}`)
    return res.text()
  },

  async fetchFileBlob(id: string, name: string): Promise<ArrayBuffer> {
    const res = await fetch(this.fileUrl(id, name))
    if (!res.ok) throw new Error(`无法读取 ${name}`)
    return res.arrayBuffer()
  },

  /** 带上传进度的建任务请求 */
  createJob(
    file: File,
    onProgress?: (ratio: number) => void,
  ): Promise<Job> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      xhr.open('POST', url('/api/v1/jobs'))
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total)
      }
      xhr.onload = () => {
        try {
          const body = JSON.parse(xhr.responseText)
          if (xhr.status >= 200 && xhr.status < 300) resolve(body)
          else reject(new Error(body.message || body.reason || `HTTP ${xhr.status}`))
        } catch {
          reject(new Error(`HTTP ${xhr.status}`))
        }
      }
      xhr.onerror = () => reject(new Error('网络错误，上传失败'))
      const form = new FormData()
      form.append('file', file)
      xhr.send(form)
    })
  },
}
