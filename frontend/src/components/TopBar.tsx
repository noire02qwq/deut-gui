import { XStack, Text, Paragraph } from 'tamagui'
import type { SystemInfo } from '../types'
import { C } from '../tamagui.config'

function Badge({ tone, label }: { tone: string; label: string }) {
  return (
    <XStack
      backgroundColor={tone + '22'}
      borderColor={tone + '55'}
      borderWidth={1}
      borderRadius={999}
      paddingHorizontal={10}
      paddingVertical={3}
      alignItems="center"
      gap={6}
    >
      <XStack width={7} height={7} borderRadius={999} backgroundColor={tone} />
      <Text color={tone} fontSize={12} fontWeight="600">
        {label}
      </Text>
    </XStack>
  )
}

export function TopBar({ system }: { system: SystemInfo | null }) {
  const inf = system?.inference
  return (
    <XStack
      height={58}
      alignItems="center"
      paddingHorizontal={20}
      borderBottomWidth={1}
      borderBottomColor={C.border}
      backgroundColor={C.panel}
      gap={14}
    >
      <XStack
        width={32}
        height={32}
        borderRadius={8}
        backgroundColor={C.accentSoft}
        borderWidth={1}
        borderColor={C.accent + '66'}
        alignItems="center"
        justifyContent="center"
      >
        <Text color={C.accent} fontWeight="800" fontSize={15}>
          D
        </Text>
      </XStack>
      <Text fontSize={17} fontWeight="700" letterSpacing={0.2}>
        DuET 扒谱工作台
      </Text>
      <Paragraph color={C.faint} fontSize={12} marginTop={2}>
        钢琴演奏 → 乐谱
      </Paragraph>
      <XStack flex={1} />
      {!system && <Badge tone={C.faint} label="连接中…" />}
      {system && !system.inference_ok && <Badge tone={C.danger} label="推理服务离线" />}
      {inf && (
        <>
          <Badge
            tone={inf.device === 'cuda' ? C.success : C.info}
            label={inf.device === 'cuda' ? 'GPU · CUDA' : 'CPU 推理'}
          />
          <Badge
            tone={inf.model_loaded ? C.success : C.accent}
            label={inf.model_loaded ? '模型已就绪' : '模型加载中…'}
          />
        </>
      )}
    </XStack>
  )
}
