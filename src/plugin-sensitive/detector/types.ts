export interface DetectResult {
  hit: boolean
  hitWords: string[]
  category: string
  level: number
  confidence: number
  layer: string
}

export const MISS: DetectResult = {
  hit: false,
  hitWords: [],
  category: '',
  level: 0,
  confidence: 0,
  layer: '',
}
