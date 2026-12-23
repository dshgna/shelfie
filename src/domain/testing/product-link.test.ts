import { describe, expect, it } from 'vitest'
import { cleanProductLink, readProductLinkLocally } from '../product-link'

describe('product links read locally', () => {
  it('extracts name, known brand, size, pack count, shop and suggested shelves', () => {
    expect(
      readProductLinkLocally(
        'https://www.green-grove.example/products/ecover-laundry-detergent-400ml-pack-of-6/123456?utm_source=mail&variant=blue',
      ),
    ).toEqual({
      name: 'Laundry Detergent',
      brand: 'Ecover',
      size: '400 ml',
      count: 6,
      shop: 'Green Grove',
      shelves: [
        { category: 'laundry', group: 'Washing' },
        { category: 'laundry', group: 'Stain & Fabric Care' },
      ],
      link: 'https://www.green-grove.example/products/ecover-laundry-detergent-400ml-pack-of-6/123456?variant=blue',
    })
  })

  it('ignores query strings and drops ids and dp codes from the name', () => {
    expect(
      readProductLinkLocally('https://shop.example/dp/B012345678/fairy-washing-up-liquid?x=1'),
    ).toMatchObject({ name: 'Washing Up Liquid', brand: 'Fairy' })
  })

  it.each(['javascript:alert(1)', 'data:text/html,hi', 'https://user:pass@shop.example/item'])(
    'rejects unsafe address %s',
    (url) => {
      expect(cleanProductLink(url)).toBeUndefined()
      expect(readProductLinkLocally(url)).toBeUndefined()
    },
  )

  it('keeps safe http links but removes tracking parameters', () => {
    expect(cleanProductLink('http://shop.example/soap?fbclid=x&id=2')).toBe(
      'http://shop.example/soap?id=2',
    )
  })
})
