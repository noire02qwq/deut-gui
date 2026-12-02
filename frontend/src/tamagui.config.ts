import { config as baseConfig } from '@tamagui/config/v3'
import { createTamagui } from 'tamagui'

export const C = {
  bg: '#12141A',
  panel: '#1A1E26',
  elevated: '#222733',
  border: '#2B3140',
  text: '#E8EAF0',
  muted: '#8B93A7',
  faint: '#5A6274',
  accent: '#F0B429',
  accentSoft: 'rgba(240,180,41,0.14)',
  success: '#4ADE80',
  danger: '#F87171',
  info: '#7C8CF8',
  paper: '#F7F3EA',
  paperInk: '#2A2A2A',
} as const

export const tamaguiConfig = createTamagui({
  ...baseConfig,
  themes: {
    ...baseConfig.themes,
    dark: {
      ...baseConfig.themes.dark,
      background: C.bg,
      backgroundHover: C.panel,
      backgroundPress: C.elevated,
      backgroundFocus: C.elevated,
      borderColor: C.border,
      borderColorHover: '#3A4154',
      color: C.text,
      colorHover: '#FFFFFF',
      colorPress: C.text,
      colorFocus: C.text,
      placeholderColor: C.faint,
    },
  },
})

export type AppConfig = typeof tamaguiConfig
