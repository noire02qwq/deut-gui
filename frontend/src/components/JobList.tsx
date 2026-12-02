import { YStack, XStack, Text } from 'tamagui'
import type { Job } from '../types'
import { C } from '../tamagui.config'

const STATUS_META: Record<string, { label: string; tone: string }> = {
  queued: { label: '排队中', tone: C.faint },
  running: { label: '扒谱中', tone: C.accent },
  succeeded: { label: '完成', tone: C.success },
  failed: { label: '失败', tone: C.danger },
}

function formatTime(iso: string): string {
  const d = new Date(iso)
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(
    d.getMinutes(),
  ).padStart(2, '0')}`
}

function formatSize(n: number): string {
  if (n >= 1 << 20) return `${(n / (1 << 20)).toFixed(1)} MB`
  if (n >= 1 << 10) return `${(n / (1 << 10)).toFixed(0)} KB`
  return `${n} B`
}

export function JobList({
  jobs,
  selectedId,
  onSelect,
}: {
  jobs: Job[]
  selectedId: string | null
  onSelect: (id: string) => void
}) {
  return (
    <YStack gap={8} flex={1}>
      <Text fontSize={12} color={C.faint} fontWeight="700" letterSpacing={1} paddingHorizontal={4}>
        任务列表
      </Text>
      {jobs.length === 0 && (
        <Text fontSize={13} color={C.faint} paddingHorizontal={4}>
          还没有任务，先上传一个文件吧。
        </Text>
      )}
      {jobs.map((job) => {
        const meta = STATUS_META[job.status] ?? STATUS_META.queued
        const active = job.id === selectedId
        return (
          <YStack
            key={job.id}
            backgroundColor={active ? C.accentSoft : C.elevated}
            borderColor={active ? C.accent + '66' : C.border}
            borderWidth={1}
            borderRadius={10}
            padding={12}
            gap={6}
            cursor="pointer"
            hoverStyle={{ backgroundColor: active ? C.accentSoft : '#262C39' }}
            onPress={() => onSelect(job.id)}
          >
            <XStack alignItems="center" gap={8}>
              <XStack width={7} height={7} borderRadius={999} backgroundColor={meta.tone} />
              <Text flex={1} fontSize={13} fontWeight="600" numberOfLines={1}>
                {job.input.filename}
              </Text>
              <Text fontSize={11} color={C.faint}>
                {formatTime(job.created_at)}
              </Text>
            </XStack>
            <XStack gap={8} alignItems="center">
              <Text fontSize={11} color={meta.tone} fontWeight="600">
                {meta.label}
              </Text>
              {job.status === 'running' && job.progress && (
                <Text fontSize={11} color={C.muted}>
                  窗口 {job.progress.index + 1}
                </Text>
              )}
              <XStack flex={1} />
              <Text fontSize={11} color={C.faint}>
                {job.input.kind === 'midi' ? 'MIDI' : 'AUDIO'} · {formatSize(job.input.size)}
              </Text>
            </XStack>
          </YStack>
        )
      })}
    </YStack>
  )
}
