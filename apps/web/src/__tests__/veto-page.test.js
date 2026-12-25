const fs = require('fs')
const path = require('path')

const root = path.join(__dirname, '..')

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8')
}

describe('veto page', () => {
  test('has veto method selector component', () => {
    const s = read('components/veto/VetoMethodSelector.tsx')
    expect(s).toContain('export function VetoMethodSelector')
    expect(s).toContain('RPS')
    expect(s).toContain('BAN_PICK')
    expect(s).toContain('RANDOMIZER')
  })

  test('has veto page with method selector and dynamic method components', () => {
    const s = read('app/(admin)/matches/[id]/veto/page.tsx')
    expect(s).toContain('VetoMethodSelector')
    expect(s).toContain('RPSGame')
    expect(s).toContain('BanPickGame')
    expect(s).toContain('RandomizerWheel')
    expect(s).toContain('veto:select-method')
  })
})
