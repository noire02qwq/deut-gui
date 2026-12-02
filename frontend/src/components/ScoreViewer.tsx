import { useEffect, useRef, useState } from 'react'
import { YStack, XStack, Text, Button, Spinner } from 'tamagui'
import { OpenSheetMusicDisplay } from 'opensheetmusicdisplay'
import { api } from '../api'
import { C } from '../tamagui.config'

export function ScoreViewer({ jobId }: { jobId: string }) {
  const divRef = useRef<HTMLDivElement>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [zoom, setZoom] = useState(0.85)
  const [pages, setPages] = useState(0)

  useEffect(() => {
    let cancelled = false
    let osmd: OpenSheetMusicDisplay | null = null
    ;(async () => {
      setLoading(true)
      setError(null)
      try {
        const xml = await api.fetchFileText(jobId, 'score.musicxml')
        if (cancelled || !divRef.current) return
        osmd = new OpenSheetMusicDisplay(divRef.current, {
          autoResize: false,
          backend: 'svg',
          drawTitle: true,
          drawSubtitle: true,
          drawComposer: false,
          drawCredits: false,
          renderSingleHorizontalStaffline: false,
        })
        osmd.Zoom = zoom
        await osmd.load(xml)
        osmd.render()
        setPages(osmd.Sheet ? 1 : 0)
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : '乐谱渲染失败')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [jobId, zoom])

  return (
    <YStack gap={10}>
      <XStack alignItems="center" gap={10}>
        <Text fontSize={15} fontWeight="700">
          乐谱预览
        </Text>
        <Text fontSize={12} color={C.faint}>
          score.musicxml
        </Text>
        <XStack flex={1} />
        <Button
          size={28}
          backgroundColor={C.elevated}
          borderColor={C.border}
          borderWidth={1}
          color={C.text}
          onPress={() => setZoom((z) => Math.max(0.4, +(z - 0.15).toFixed(2)))}
        >
          −
        </Button>
        <Text fontSize={12} color={C.muted} width={42} textAlign="center">
          {Math.round(zoom * 100)}%
        </Text>
        <Button
          size={28}
          backgroundColor={C.elevated}
          borderColor={C.border}
          borderWidth={1}
          color={C.text}
          onPress={() => setZoom((z) => Math.min(2, +(z + 0.15).toFixed(2)))}
        >
          ＋
        </Button>
      </XStack>

      <YStack
        className="osmd-paper"
        minHeight={220}
        alignItems="center"
        justifyContent="center"
      >
        {loading && (
          <YStack alignItems="center" gap={10} padding={30}>
            <Spinner color={C.accent} />
            <Text color={C.faint} fontSize={13}>
              正在渲染乐谱…
            </Text>
          </YStack>
        )}
        {error && (
          <Text color="#B3261E" fontSize={13} padding={24}>
            {error}
          </Text>
        )}
        <div ref={divRef} style={{ width: '100%', display: loading || error ? 'none' : 'block' }} />
        {!loading && !error && pages === 0 && (
          <Text color={C.faint} fontSize={13}>
            没有可显示的乐谱内容
          </Text>
        )}
      </YStack>
    </YStack>
  )
}
