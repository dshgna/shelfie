import { beforeEach, describe, expect, it } from 'vitest'
import { STEP_NAMES, clearSteps, recentSteps, recordStep } from '../steps'

beforeEach(() => clearSteps())

describe('last steps', () => {
  it('keeps names from the fixed list only', () => {
    recordStep('Shelves')
    recordStep('Bathroom Cupboard') // an invented shelf name
    recordStep('Gentle Cleanser') // an invented item name
    recordStep('Shopping')
    expect(recentSteps()).toEqual(['Shelves', 'Shopping'])
  })

  it('keeps at most 5, newest last', () => {
    for (const name of STEP_NAMES) recordStep(name)
    expect(recentSteps()).toEqual([
      'Item details',
      'Account settings',
      'Privacy',
      'Sign in',
      'Create account',
    ])
  })

  it('ignores a repeat of the last step', () => {
    recordStep('Shelves')
    recordStep('Shelves')
    recordStep('Shopping')
    recordStep('Shelves')
    expect(recentSteps()).toEqual(['Shelves', 'Shopping', 'Shelves'])
  })
})
