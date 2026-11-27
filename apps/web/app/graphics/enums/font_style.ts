export const FONT_STYLES = ['normal', 'italic'] as const

export type FontStyle = (typeof FONT_STYLES)[number]

export const FONT_WEIGHTS = [100, 200, 300, 400, 500, 600, 700, 800, 900] as const
