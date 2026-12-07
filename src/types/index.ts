export interface AugmentInfo {
  id: number | string
  name: string
  rarity: number
  rarityName: string
  icon: string
  iconLarge?: string
  desc: string
}

export type AugmentMap = Record<string, AugmentInfo>

export interface ChampionAugment {
  id: number
  tier: number
  rank: number
  winRate: number
  pickRate: number
  games?: number
}

export interface Combo {
  ids: number[]
  names: string[]
  winRate: number
  games?: number
}

export interface ItemInfo {
  name: string
  icon: string
  winRate?: number
  pickRate?: number
}

export interface BuildRow {
  items: ItemInfo[]
  winRate: number
  pickRate: number
}

export interface Build {
  tags: string[]
  core: BuildRow[]
  situational?: ItemInfo[]
  starters?: BuildRow[]
  winRate?: number
}

export interface SpellRow {
  spells: string[]
  icons: string[]
  pickRate: number
  winRate: number
}

export interface SkillRow {
  order: string
  pickRate: number
  winRate: number
}

export interface Champion {
  id: string | number
  name: string
  icon: string
  tier?: string | null
  winRate: number
  pickRate: number
  rank?: number
  version?: string
  augments: ChampionAugment[]
  combos: Combo[]
  summonerSpells: SpellRow[]
  skillOrders: SkillRow[]
  builds: Build[]
}

export interface SearchOption {
  id: string | number
  label: string
  icon?: string
  badge?: string
  badgeColor?: string
  augment?: AugmentInfo
}

export interface OcrCard {
  x0: number
  y0: number
  x1: number
  y1: number
}

export interface OcrWord {
  text: string
  x: number
  y: number
  w: number
  h: number
}

export interface OcrResult {
  cardIndex: number
  augment: AugmentInfo | null
  rawText: string
  score: number
}
