import { shared } from './library/shared.js'
// Authored sets share a hint across multiple answers. Standard uses the full bank.
// Easy names a distinguishing trait, Hard gives a looser association.
export const hintSets = [
  ['Animals', 'Striped mammal', 'Pattern', ['Tiger', 'Zebra']],
  ['Animals', 'Large wild cat', 'Stealth', ['Lion', 'Leopard', 'Cheetah']],
  ['Animals', 'Small burrowing pet', 'Bedding', ['Rabbit', 'Hamster']],
  ['Animals', 'Water bird', 'Reflection', ['Duck', 'Swan', 'Goose']],
  ['Animals', 'Flying pollinator', 'Spring', ['Bee', 'Butterfly']],
  ['Animals', 'Ocean mammal', 'Surface', ['Whale', 'Dolphin', 'Seal']],
  ['Animals', 'Shellfish with claws', 'Pinch', ['Crab', 'Lobster']],
  ['Animals', 'Large African herbivore', 'Dust', ['Elephant', 'Giraffe', 'Rhino', 'Hippo']],
  ['Animals', 'Farm animal with hooves', 'Fence', ['Cow', 'Horse', 'Sheep', 'Goat', 'Donkey']],
  ['Animals', 'Tree-climbing primate', 'Canopy', ['Monkey', 'Gorilla']],
  ['Food', 'Citrus fruit', 'Zest', ['Lemon', 'Lime', 'Orange']],
  ['Food', 'Green salad leaf', 'Garden', ['Lettuce', 'Spinach', 'Kale']],
  ['Food', 'Small summer berry', 'Picking', ['Strawberry', 'Blueberry', 'Raspberry']],
  ['Food', 'Fruit with a stone', 'Orchard', ['Peach', 'Plum', 'Cherry']],
  ['Food', 'Dairy product', 'Pasture', ['Milk', 'Cheese', 'Yogurt', 'Butter']],
  ['Food', 'Warm breakfast with syrup', 'Weekend', ['Pancake', 'Waffle']],
  ['Food', 'Edible fish', 'Net', ['Salmon', 'Tuna']],
  ['Food', 'Bulb used for flavour', 'Layers', ['Onion', 'Garlic']],
  ['Food', 'Hot bowl with a spoon', 'Comfort', ['Soup', 'Stew']],
  ['Food', 'Baking ingredient', 'Measure', ['Sugar', 'Flour', 'Egg']],
  ['Countries', 'Nordic country', 'Aurora', ['Norway', 'Sweden', 'Finland', 'Iceland']],
  [
    'Countries',
    'South American country',
    'Continent',
    ['Brazil', 'Argentina', 'Peru', 'Chile', 'Colombia'],
  ],
  ['Countries', 'Mediterranean coastline', 'Olive', ['Italy', 'Greece', 'Spain', 'Turkey']],
  ['Countries', 'East Asian country', 'Sunrise', ['China', 'Japan', 'South Korea']],
  ['Countries', 'Island in the Caribbean', 'Rhythm', ['Cuba', 'Jamaica']],
  ['Countries', 'Landlocked in Europe', 'Border', ['Austria', 'Switzerland', 'Hungary', 'Czechia']],
  ['Countries', 'North African country', 'Desert', ['Egypt', 'Morocco']],
  ['Countries', 'Pacific island nation', 'Horizon', ['New Zealand', 'Fiji']],
]

export const groups = new Map(
  shared.map(([key, Easy, Standard, Hard]) => [key, { Easy, Standard, Hard }]),
)
const extras = new Map(
  hintSets.flatMap(([, Easy, Hard, answers]) => answers.map((word) => [word, { Easy, Hard }])),
)

export function associations(group, word, legacy) {
  const common = groups.get(group)
  const extra = extras.get(word)
  return {
    Easy: extra ? [...new Set([...common.Easy, extra.Easy])] : common.Easy,
    Standard: legacy.length ? [...new Set([...common.Standard, ...legacy])] : common.Standard,
    Hard: extra ? [...new Set([...common.Hard, extra.Hard])] : common.Hard,
  }
}
