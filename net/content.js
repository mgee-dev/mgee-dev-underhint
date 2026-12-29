import { filterDefaults } from '../game/filters.js'

// Older v4 clients enforce an exact settings schema. Carry new metadata beside
// that schema so they can still play, including after a host upgrades mid-room.
const originalCategories = new Set([
  'Random',
  'Animals',
  'Food',
  'Fast food',
  'Countries',
  'Cities',
  'Celebrities',
  'Films',
  'Television',
  'Video games',
  'Sports',
  'Brands',
  'Technology',
  'Everyday objects',
  'School',
  'Music',
  'Transport',
  'General knowledge',
])
export function packView(view) {
  const { pack, prompt, excluded, category, ...settings } = view.settings
  const bank = ['Classic', 'Last Standing', 'The Insider'].includes(settings.variant)
  settings.category = bank && originalCategories.has(category) ? category : 'Random'
  const difficulty = settings.difficulty
  if (
    !['Standard', 'Blind'].includes(difficulty) &&
    !['Random', 'Animals', 'Food', 'Countries'].includes(settings.category)
  )
    settings.difficulty = 'Standard'
  return { ...view, settings, content: { pack, prompt, excluded, category, difficulty } }
}
export function unpackView(view) {
  if (!view?.settings) return view
  const { content, ...rest } = view
  return { ...rest, settings: { ...filterDefaults, ...view.settings, ...content } }
}
export function upgradeRoom(game) {
  if (!game?.settings) return
  game.settings = { ...filterDefaults, ...game.settings }
  for (const [key, s] of Object.entries(game.party?.preferences ?? {}))
    game.party.preferences[key] = { ...filterDefaults, ...s }
}
