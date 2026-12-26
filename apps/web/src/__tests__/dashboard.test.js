const fs = require('fs')
const path = require('path')

const root = path.join(__dirname, '..')

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8')
}

describe('dashboard tournament list', () => {
  test('loads tournaments and links each item to its details', () => {
    const page = read('app/dashboard/page.tsx')

    expect(page).toContain('api.tournaments.list()')
    expect(page).toContain('tournaments.map((tournament)')
    expect(page).toContain('href={`/tournaments/${tournament.id}`}')
    expect(page).toContain('statusLabels[tournament.status]')
  })

  test('provides loading, error, and empty states', () => {
    const page = read('app/dashboard/page.tsx')

    expect(page).toContain('Memuat daftar turnamen')
    expect(page).toContain('role="alert"')
    expect(page).toContain('Belum ada turnamen yang tersedia.')
  })
})

describe('home page authentication actions', () => {
  test('provides routes to register and log in', () => {
    const page = read('app/page.tsx')

    expect(page).toContain('href="/register"')
    expect(page).toContain('href="/login"')
  })
})
