const fs = require('fs')
const path = require('path')

const root = path.join(__dirname, '..')

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8')
}

describe('player profile page', () => {
  test('has player profile route', () => {
    const s = read('app/players/[id]/page.tsx')
    expect(s).toContain('PlayerMatchHistory')
    expect(s).toContain('AgentPerformance')
    expect(s).toContain("api.players.getStats")
    expect(s).toContain("api.players.getMatches")
  })

  test('has PlayerMatchHistory component', () => {
    const s = read('components/players/PlayerMatchHistory.tsx')
    expect(s).toContain('export function PlayerMatchHistory')
    expect(s).toContain('Match history')
  })

  test('has AgentPerformance component', () => {
    const s = read('components/players/AgentPerformance.tsx')
    expect(s).toContain('export function AgentPerformance')
    expect(s).toContain('Agent performance')
  })
})
