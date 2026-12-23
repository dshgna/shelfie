export const PROVIDER_COMPARISON_SAMPLES = [
  {
    kind: 'text',
    text: 'Product: Meadow Soap by Green Field. Size: 250 ml. A single bar for daily use.',
    expectedRows: [{ name: 'Meadow Soap', brand: 'Green Field', size: '250 ml', count: 1 }],
  },
  {
    kind: 'text',
    text: 'Brightwell Lemon Dishwashing Liquid, 500 ml bottle. This offer contains a pack of 3.',
    expectedRows: [
      { name: 'Lemon Dishwashing Liquid', brand: 'Brightwell', size: '500 ml', count: 3 },
    ],
  },
] as const
