// Open Food Facts category tags to Shelfie's shelves. The universal endpoint answers from four
// databases (`source`): food, beauty, petfood and product (household). Each source has a default
// shelf; a tag that matches a row below picks a more exact one. A product with no matching tag
// goes on its source's default shelf with the group "Other", flagged so the person chooses a
// shelf in Review. Shelfie has no food or pet shelf, so food lands in Kitchen › Other and pet food
// in Household › Other, both flagged.

import { OTHER_GROUP } from '../../domain/import-rows'
import type { Category, Group } from '../../domain/item'

export type LookupSource = 'food' | 'beauty' | 'petfood' | 'product'

export interface ShelfGuess {
  category: Category
  group: Group
  /** True when a tag matched: the row isn't flagged for its shelf. */
  sure: boolean
}

/** Words in a tag (after its language prefix, e.g. "en:") and the shelf they mean. First match wins. */
const RULES: readonly [LookupSource, RegExp, Category, Group][] = [
  ['beauty', /shampoo/, 'hair', 'Shampoo'],
  ['beauty', /conditioner/, 'hair', 'Conditioner'],
  ['beauty', /hand-(soap|wash)/, 'hair', 'Hand Soap'],
  ['beauty', /shower|body-wash|bath|soap/, 'hair', 'Body Soap'],
  ['beauty', /tooth|mouthwash|dental|floss/, 'dental', 'Dental Care'],
  ['beauty', /sun|spf/, 'skincare', 'Step 7 · Sun Protection'],
  ['beauty', /eye-cream|eye-contour/, 'skincare', 'Eye Cream'],
  ['beauty', /cleans|face-wash|micellar/, 'skincare', 'Step 2 · Water Cleanser'],
  ['beauty', /toner|tonic/, 'skincare', 'Step 3 · Toner'],
  ['beauty', /essence/, 'skincare', 'Step 4 · Essence'],
  ['beauty', /serum|ampoule/, 'skincare', 'Step 5 · Serum or Ampoule'],
  ['beauty', /face-cream|moisturi|facial-care/, 'skincare', 'Step 6 · Moisturiser'],
  ['beauty', /make-?up|lipstick|mascara|foundation|nail/, 'beauty', 'Make-Up'],
  ['beauty', /body-(lotion|cream|milk)|deodorant|lotion/, 'beauty', 'Body Creams'],
  ['product', /dish|washing-up/, 'kitchen', 'Dishwashing'],
  ['product', /stain|fabric-softener/, 'laundry', 'Stain & Fabric Care'],
  ['product', /laundry|detergent|washing-powder|washing-liquid/, 'laundry', 'Washing'],
  ['product', /toilet-(paper|tissue|roll)/, 'bathroom', 'Toilet Paper'],
  ['product', /toilet|bathroom|limescale/, 'bathroom', 'Cleaning'],
  ['product', /bin-bag|kitchen-(paper|roll)|foil|cling/, 'kitchen', 'Waste & Paper'],
  ['product', /oven/, 'kitchen', 'Oven & Surfaces'],
  [
    'product',
    /surface|floor|cloth|cleaner|cleaning|disinfect/,
    'household',
    'Floors, Surfaces & Cloths',
  ],
  ['product', /hand-(soap|wash)/, 'hair', 'Hand Soap'],
  ['product', /tooth/, 'dental', 'Dental Care'],
  ['product', /plaster|bandage|first-aid/, 'health', 'First Aid'],
]

const DEFAULTS: Record<LookupSource, Category> = {
  food: 'kitchen',
  beauty: 'beauty',
  petfood: 'household',
  product: 'household',
}

export function shelfFor(source: LookupSource, tags: readonly string[]): ShelfGuess {
  const words = tags.map((tag) => tag.toLowerCase().replace(/^[a-z]{2}:/, ''))
  for (const [from, pattern, category, group] of RULES) {
    if (from !== source) continue
    if (words.some((word) => pattern.test(word))) return { category, group, sure: true }
  }
  return { category: DEFAULTS[source], group: OTHER_GROUP, sure: false }
}
