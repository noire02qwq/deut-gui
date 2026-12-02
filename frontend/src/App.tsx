import { useCallback, useEffect, useRef, useState } from 'react'
import { XStack, YStack, Text } from 'tamagui'
import { api } from './api'
import type { Job, SystemInfo } from './types'
import { C } from './tamagui.config'
import { TopBar } from './components/TopBar'
import { UploadPanel } from './components/UploadPanel'
import { JobList } from './components/JobList'
import { JobDetail } from './components/JobDetail'

export default function App() {
  const [jobs, setJobs] = useState<Job[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [system, setSystem] = useState<SystemInfo | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadRatio, setUploadRatio] = useState(0)
  const [uploadError, setUploadError] = useState<string | undefined>()
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const refresh = useCallback(async () => {
    try {
      const [{ jobs: list }, sys] = await Promise.all([api.listJobs(), api.system()])
      setJobs(list)
      setSystem(sys)
      setSelectedId((cur) => {
        if (cur && list.some((j) => j.id === cur)) return cur
        return list[0]?.id ?? null
      })
    } catch {
      /* 网络波动时保留旧数据 */
    }
  }, [])

  useEffect(() => {
    void refresh()
    pollRef.current = setInterval(() => {
      void refresh()
    }, 3000)
    return () => {
      if (pollRef.current) clearInterval(pollRef.current)
    }
  }, [refresh])

  const handleUpload = async (file: File) => {
    setUploadError(undefined)
    setUploading(true)
    setUploadRatio(0)
    try {
      const job = await api.createJob(file, setUploadRatio)
      setSelectedId(job.id)
      await refresh()
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : '上传失败')
    } finally {
      setUploading(false)
    }
  }

  const selected = jobs.find((j) => j.id === selectedId) ?? null

  return (
    <YStack height="100%" backgroundColor={C.bg}>
      <TopBar system={system} />
      <XStack flex={1} overflow="hidden">
        {/* 侧栏 */}
        <YStack
          width={318}
          flexShrink={0}
          borderRightWidth={1}
          borderRightColor={C.border}
          backgroundColor={C.panel}
          padding={14}
          gap={16}
          overflow="scroll"
        >
          <UploadPanel
            onUpload={handleUpload}
            uploading={uploading}
            uploadRatio={uploadRatio}
            error={uploadError}
          />
          <JobList jobs={jobs} selectedId={selectedId} onSelect={setSelectedId} />
        </YStack>

        {/* 主舞台 */}
        <YStack flex={1} overflow="scroll" padding={24}>
          {selected ? (
            <JobDetail job={selected} onChanged={refresh} />
          ) : (
            <YStack flex={1} alignItems="center" justifyContent="center" gap={14}>
              <Text fontSize={42} color={C.accent} opacity={0.7}>
                ♪
              </Text>
              <Text fontSize={18} fontWeight="700">
                导入音频，生成钢琴乐谱
              </Text>
              <Text fontSize={13} color={C.muted} textAlign="center" maxWidth={420} lineHeight={22}>
                支持钢琴音频与演奏 MIDI。模型会推断音符、节拍与调性，
                输出 MusicXML 五线谱、试听 MIDI 与逐音符数据。
              </Text>
            </YStack>
          )}
        </YStack>
      </XStack>
    </YStack>
  )
}
