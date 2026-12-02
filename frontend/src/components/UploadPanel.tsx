import { useRef, useState } from 'react'
import { YStack, XStack, Text, Button, Progress } from 'tamagui'
import { C } from '../tamagui.config'

const ACCEPT = '.wav,.mp3,.flac,.ogg,.m4a,.aac,.wma,.opus,.mid,.midi'

export function UploadPanel({
  onUpload,
  uploading,
  uploadRatio,
  error,
}: {
  onUpload: (file: File) => void
  uploading: boolean
  uploadRatio: number
  error?: string
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [drag, setDrag] = useState(false)

  const pick = (files: FileList | null) => {
    if (files && files.length > 0) onUpload(files[0])
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault()
        setDrag(true)
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDrag(false)
        pick(e.dataTransfer.files)
      }}
    >
    <YStack
      borderWidth={1.5}
      borderStyle="dashed"
      borderColor={drag ? C.accent : C.border}
      backgroundColor={drag ? C.accentSoft : C.elevated}
      borderRadius={12}
      padding={18}
      gap={12}
    >
      <YStack alignItems="center" gap={6}>
        <XStack
          width={44}
          height={44}
          borderRadius={10}
          backgroundColor={C.accentSoft}
          alignItems="center"
          justifyContent="center"
        >
          <Text fontSize={20} color={C.accent}>
            ♫
          </Text>
        </XStack>
        <Text fontSize={14} fontWeight="600">
          拖入音频 / MIDI 文件
        </Text>
        <Text fontSize={12} color={C.muted} textAlign="center" lineHeight={18}>
          wav · mp3 · flac · ogg · m4a · mid
        </Text>
      </YStack>

      <Button
        backgroundColor={C.accent}
        color="#1A1500"
        fontWeight="700"
        hoverStyle={{ backgroundColor: '#FFC44D' }}
        pressStyle={{ backgroundColor: '#D9A01F' }}
        disabled={uploading}
        onPress={() => inputRef.current?.click()}
      >
        {uploading ? `上传中 ${Math.round(uploadRatio * 100)}%` : '选择文件'}
      </Button>

      {uploading && (
        <Progress value={uploadRatio * 100} backgroundColor={C.border}>
          <Progress.Indicator backgroundColor={C.accent} />
        </Progress>
      )}

      {error ? (
        <Text color={C.danger} fontSize={12}>
          {error}
        </Text>
      ) : null}

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        style={{ display: 'none' }}
        onChange={(e) => {
          pick(e.target.files)
          e.target.value = ''
        }}
      />
    </YStack>
    </div>
  )
}
