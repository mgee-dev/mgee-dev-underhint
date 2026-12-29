import { words, normalize } from './words.js'
import { relations } from './library/relations.js'
import { questions1 } from './library/questions1.js'
import { questions2 } from './library/questions2.js'

export const pairs = relations.map(([id, category, level, word, other, hints]) => ({
  id,
  category,
  level,
  word,
  other,
  hints,
  concepts: [normalize(word), normalize(other)],
}))
export const questions = [...questions1, ...questions2].map(
  ([id, category, level, word, other]) => ({
    id,
    category,
    level,
    word,
    other,
    concepts: [id],
  }),
)

// An explicit opt-in list of shared associations qualifies a pair for the third role.
export const banks = {
  bank: words,
  pairs,
  trios: pairs.filter((row) => row.hints.length),
  questions,
}
