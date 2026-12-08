// Shelves to suggest from what an item is called, for Fill my shelves' "Add each item" (design
// 2d, 8 Dec 2026: "I suggest a shelf from the name. Tap another to change it."). The first shelf
// is the suggestion; a second, when there is one, is the likeliest other shelf. A name that
// matches nothing gets no suggestion, and the person picks a shelf.

import type { Shelf } from './import-rows'

/** At most this many shelves are suggested. */
export const MAX_SUGGESTIONS = 2

/**
 * A pattern tested against the lowercased name, and the shelves it means, likeliest first. First
 * match wins, so the more exact rules come first ("fabric conditioner" before "conditioner",
 * "toilet roll" before "toilet", "hand soap" before "soap").
 */
export const SHELF_RULES: readonly (readonly [RegExp, readonly Shelf[]])[] = [
  [
    /cleansing (balm|oil)|oil cleanser/,
    [
      { category: 'skincare', group: 'Step 1 · Oil Cleanser' },
      { category: 'skincare', group: 'Step 2 · Water Cleanser' },
    ],
  ],
  [
    /micellar|cleanser|face wash|foaming wash/,
    [
      { category: 'skincare', group: 'Step 2 · Water Cleanser' },
      { category: 'skincare', group: 'Step 1 · Oil Cleanser' },
    ],
  ],
  [
    /toner|tonic/,
    [
      { category: 'skincare', group: 'Step 3 · Toner' },
      { category: 'skincare', group: 'Step 4 · Essence' },
    ],
  ],
  [
    /essence/,
    [
      { category: 'skincare', group: 'Step 4 · Essence' },
      { category: 'skincare', group: 'Step 3 · Toner' },
    ],
  ],
  [
    /serum|ampoule/,
    [
      { category: 'skincare', group: 'Step 5 · Serum or Ampoule' },
      { category: 'skincare', group: 'Step 4 · Essence' },
    ],
  ],
  [
    /eye cream/,
    [
      { category: 'skincare', group: 'Eye Cream' },
      { category: 'skincare', group: 'Step 6 · Moisturiser' },
    ],
  ],
  [
    /moistur|face cream|day cream|night cream/,
    [
      { category: 'skincare', group: 'Step 6 · Moisturiser' },
      { category: 'skincare', group: 'Eye Cream' },
    ],
  ],
  [
    /spf|sun ?screen|sun ?cream/,
    [
      { category: 'skincare', group: 'Step 7 · Sun Protection' },
      { category: 'beauty', group: 'Body Creams' },
    ],
  ],
  [
    /fabric (softener|conditioner)/,
    [
      { category: 'laundry', group: 'Stain & Fabric Care' },
      { category: 'laundry', group: 'Washing' },
    ],
  ],
  [
    /shampoo/,
    [
      { category: 'hair', group: 'Shampoo' },
      { category: 'hair', group: 'Conditioner' },
    ],
  ],
  [
    /conditioner/,
    [
      { category: 'hair', group: 'Conditioner' },
      { category: 'hair', group: 'Shampoo' },
    ],
  ],
  [
    /hand (soap|wash)/,
    [
      { category: 'hair', group: 'Hand Soap' },
      { category: 'kitchen', group: 'Hand Soap' },
    ],
  ],
  [
    /washing[- ]up|dish/,
    [
      { category: 'kitchen', group: 'Dishwashing' },
      { category: 'kitchen', group: 'Oven & Surfaces' },
    ],
  ],
  [
    /body wash|shower gel|soap|bath/,
    [
      { category: 'hair', group: 'Body Soap' },
      { category: 'hair', group: 'Hand Soap' },
    ],
  ],
  [
    /hand cream|body (lotion|cream|butter)|lotion|deodorant/,
    [{ category: 'beauty', group: 'Body Creams' }],
  ],
  [/mascara|lipstick|foundation|make-?up|nail polish/, [{ category: 'beauty', group: 'Make-Up' }]],
  [/tooth|floss|mouthwash/, [{ category: 'dental', group: 'Dental Care' }]],
  [
    /laundry|detergent|washing (powder|liquid|capsules|pods)/,
    [
      { category: 'laundry', group: 'Washing' },
      { category: 'laundry', group: 'Stain & Fabric Care' },
    ],
  ],
  [/stain/, [{ category: 'laundry', group: 'Stain & Fabric Care' }]],
  [/toilet (roll|paper|tissue)/, [{ category: 'bathroom', group: 'Toilet Paper' }]],
  [
    /toilet|limescale|bathroom|bleach/,
    [
      { category: 'bathroom', group: 'Cleaning' },
      { category: 'household', group: 'Floors, Surfaces & Cloths' },
    ],
  ],
  [/bin bag|kitchen (roll|paper)|foil|cling/, [{ category: 'kitchen', group: 'Waste & Paper' }]],
  [
    /oven/,
    [
      { category: 'kitchen', group: 'Oven & Surfaces' },
      { category: 'household', group: 'Floors, Surfaces & Cloths' },
    ],
  ],
  [
    /surface|floor|cloth|spray|cleaner|wipes/,
    [
      { category: 'household', group: 'Floors, Surfaces & Cloths' },
      { category: 'kitchen', group: 'Oven & Surfaces' },
    ],
  ],
  [/plaster|bandage|first aid|antiseptic/, [{ category: 'health', group: 'First Aid' }]],
  [/paracetamol|ibuprofen|medicine|vitamin/, [{ category: 'health', group: 'Medicines' }]],
]

/** The shelves to suggest for a name, likeliest first; none when nothing matches. */
export function suggestShelves(name: string): Shelf[] {
  const lower = name.toLowerCase().trim()
  if (lower === '') return []
  const rule = SHELF_RULES.find(([pattern]) => pattern.test(lower))
  return rule ? rule[1].slice(0, MAX_SUGGESTIONS).map((shelf) => ({ ...shelf })) : []
}
