import { YStack, XStack, Text, Button, Spinner, Separator } from 'tamagui'
import type { Job } from '../types'
import { api } from '../api'
import { C } from '../tamagui.config'
import { ScoreViewer } from './ScoreViewer'
import { PianoRoll } from './PianoRoll'

const FILE_DESC: Record<string, string> = {
  'score.musicxml': '可读五线谱（MuseScore 打开）',
  'score.mid': '试听 MIDI（左右手分轨）',
  'notes.json': '原始逐音符预测',
  'score.npz': '汇编后的乐谱数组',
  'frames.csv': '50Hz 帧级预测',
  'report.json': '模型与处理报告',
  'review.json': '制谱存疑点与候选修改',
  'performance.mid': '音频→MIDI 中间结果',
}

function formatSize(n: number): string {
  if (n >= 1 << 20) return `${(n / (1 << 20)).toFixed(1)} MB`
  if (n >= 1 << 10) return `${(n / 1024).toFixed(0)} KB`
  return `${n} B`
}

const STATUS_TONE: Record<string, string> = {
  queued: C.faint,
  running: C.accent,
  succeeded: C.success,
  failed: C.danger,
}

const STAGE_LABEL: Record<string, string> = {
  queued: '排队中',
  starting: '准备中…',
  audio_to_midi: '音频转 MIDI（Transkun）…',
  midi_to_score: 'MIDI 转乐谱（DuET）…',
  engraving: '制谱排版…',
  complete: '完成',
  failed: '失败',
}

export function JobDetail({
  job,
  onChanged,
}: {
  job: Job
  onChanged: () => void
}) {
  const tone = STATUS_TONE[job.status] ?? C.faint
  const report = (job.report ?? {}) as Record<string, unknown>
  const inputNotes =
    typeof report.input_notes === 'number' ? (report.input_notes as number) : null

  return (
    <YStack gap={18} paddingBottom={30}>
      {/* 头部 */}
      <XStack alignItems="center" gap={12}>
        <YStack flex={1} gap={4}>
          <Text fontSize={20} fontWeight="800" numberOfLines={1}>
            {job.input.filename}
          </Text>
          <XStack gap={10} alignItems="center">
            <Text
              fontSize={11}
              fontWeight="700"
              color={tone}
              backgroundColor={tone + '22'}
              borderColor={tone + '55'}
              borderWidth={1}
              borderRadius={999}
              paddingHorizontal={9}
              paddingVertical={2}
            >
              {STAGE_LABEL[job.stage ?? job.status] ?? job.status}
            </Text>
            <Text fontSize={12} color={C.faint}>
              {job.input.kind === 'midi' ? 'MIDI 输入' : '音频输入'} ·{' '}
              {formatSize(job.input.size)}
            </Text>
            {inputNotes !== null && job.status === 'succeeded' && (
              <Text fontSize={12} color={C.muted}>
                预测音符 {inputNotes} 个
              </Text>
            )}
          </XStack>
        </YStack>
        <Button
          size={30}
          backgroundColor={C.elevated}
          borderColor={C.border}
          borderWidth={1}
          color={C.danger}
          onPress={async () => {
            if (window.confirm(`删除任务 ${job.input.filename} 及全部结果？`)) {
              await api.deleteJob(job.id)
              onChanged()
            }
          }}
        >
          删除
        </Button>
      </XStack>

      {/* 进行中 */}
      {(job.status === 'running' || job.status === 'queued') && (
        <YStack
          backgroundColor={C.elevated}
          borderWidth={1}
          borderColor={C.border}
          borderRadius={12}
          padding={18}
          gap={10}
        >
          <XStack alignItems="center" gap={10}>
            <Spinner color={C.accent} />
            <Text fontSize={14} fontWeight="600">
              {STAGE_LABEL[job.stage ?? ''] ?? '正在扒谱…'}
            </Text>
          </XStack>
          {job.progress && (
            <Text fontSize={12} color={C.muted}>
              第 {job.progress.index + 1} 窗 · 起点 {job.progress.start_seconds.toFixed(1)}s ·
              本窗新音符 {job.progress.new_notes}
            </Text>
          )}
          <Text fontSize={11} color={C.faint}>
            首次运行需要下载模型权重，CPU 上音频输入可能需要数分钟到数十分钟。
          </Text>
        </YStack>
      )}

      {/* 失败 */}
      {job.status === 'failed' && (
        <YStack
          backgroundColor="rgba(248,113,113,0.08)"
          borderWidth={1}
          borderColor="rgba(248,113,113,0.35)"
          borderRadius={12}
          padding={16}
          gap={8}
        >
          <Text color={C.danger} fontWeight="700">
            扒谱失败
          </Text>
          <Text color={C.danger} fontSize={12} lineHeight={18}>
            {job.error || '未知错误'}
          </Text>
        </YStack>
      )}

      {/* 音频试听 */}
      {job.status === 'succeeded' && job.input.kind === 'audio' && (
        <YStack gap={8}>
          <Text fontSize={15} fontWeight="700">
            原始音频
          </Text>
          <audio
            controls
            src={api.fileUrl(job.id, '__input__')}
            style={{ width: '100%', height: 40 }}
          />
        </YStack>
      )}

      {/* 乐谱 + 卷帘 */}
      {job.status === 'succeeded' && (
        <>
          <Separator borderColor={C.border} />
          <ScoreViewer jobId={job.id} />
          <Separator borderColor={C.border} />
          <PianoRoll jobId={job.id} />
        </>
      )}

      {/* 结果文件 */}
      {job.files && job.files.length > 0 && (
        <>
          <Separator borderColor={C.border} />
          <YStack gap={10}>
            <Text fontSize={15} fontWeight="700">
              结果文件
            </Text>
            <YStack
              borderWidth={1}
              borderColor={C.border}
              borderRadius={12}
              overflow="hidden"
            >
              {job.files.map((f, i) => (
                <XStack
                  key={f.name}
                  alignItems="center"
                  gap={12}
                  paddingVertical={11}
                  paddingHorizontal={14}
                  backgroundColor={i % 2 ? C.panel : C.elevated}
                >
                  <XStack
                    width={34}
                    height={34}
                    borderRadius={8}
                    backgroundColor={C.accentSoft}
                    alignItems="center"
                    justifyContent="center"
                  >
                    <Text fontSize={11} color={C.accent} fontWeight="700">
                      {f.kind.toUpperCase().slice(0, 4)}
                    </Text>
                  </XStack>
                  <YStack flex={1} gap={2}>
                    <Text fontSize={13} fontWeight="600">
                      {f.name}
                    </Text>
                    <Text fontSize={11} color={C.faint}>
                      {FILE_DESC[f.name] ?? '结果产物'} · {formatSize(f.size)}
                    </Text>
                  </YStack>
                  <Button
                    tag="a"
                    href={api.fileUrl(job.id, f.name)}
                    target="_blank"
                    size={30}
                    backgroundColor={C.accent}
                    color="#1A1500"
                    fontWeight="700"
                    hoverStyle={{ backgroundColor: '#FFC44D' }}
                  >
                    下载
                  </Button>
                </XStack>
              ))}
            </YStack>
          </YStack>
        </>
      )}
    </YStack>
  )
}
