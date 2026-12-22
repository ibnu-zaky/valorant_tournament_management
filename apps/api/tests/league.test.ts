import request from 'supertest'
import app from '../src/app'
import { prisma } from '../src/lib/prisma'
import { signAccessToken } from '../src/lib/jwt'

process.env.JWT_SECRET = 'test_jwt_secret_32_chars_long'
process.env.NODE_ENV = 'test'

jest.mock('../src/lib/prisma', () => ({
  prisma: {
    tournaments: { findUnique: jest.fn() },
    matches: { create: jest.fn(), findMany: jest.fn() },
    teams: { findMany: jest.fn() },
    activity_log: { create: jest.fn() },
    $disconnect: jest.fn(),
  },
}))

import { prisma } from '../src/lib/prisma'

const adminToken = signAccessToken({ userId: 'admin-id', role: 'ADMIN' })

function authHeaders(token: string) {
  return [`access_token=${token}`]
}

const mockTournament = { id: 'tourney-id', title: 'T', status: 'OPEN', format: 'LEAGUE' }
const mockTeams = [
  { id: 't1', name: 'Team A', tournament_id: 'tourney-id', group_name: null },
  { id: 't2', name: 'Team B', tournament_id: 'tourney-id', group_name: null },
  { id: 't3', name: 'Team C', tournament_id: 'tourney-id', group_name: null },
  { id: 't4', name: 'Team D', tournament_id: 'tourney-id', group_name: null },
]

beforeEach(() => jest.clearAllMocks())
afterAll(async () => await prisma.$disconnect())

describe('League format', () => {
  it('generates round-robin schedule', async () => {
    (prisma.tournaments.findUnique as jest.Mock).mockResolvedValue({
      ...mockTournament,
      teams: mockTeams,
    })
    ;(prisma.matches.create as jest.Mock).mockResolvedValue({ id: 'match-id' })

    const res = await request(app)
      .post('/league/tournaments/tourney-id/generate-league')
      .set('Cookie', authHeaders(adminToken))
      .expect(201)

    expect(res.body.success).toBe(true)
    expect(res.body.data.rounds).toBe(3)
    expect(res.body.data.matches).toBe(6)
  })

  it('rejects non-league tournament', async () => {
    (prisma.tournaments.findUnique as jest.Mock).mockResolvedValue({
      ...mockTournament,
      format: 'KNOCKOUT_SINGLE',
    })

    await request(app)
      .post('/league/tournaments/tourney-id/generate-league')
      .set('Cookie', authHeaders(adminToken))
      .expect(400)
  })

  it('calculates standings', async () => {
    const matches = [
      {
        id: 'm1',
        tournament_id: 'tourney-id',
        team_a_id: 't1',
        team_b_id: 't2',
        team_a_score: 13,
        team_b_score: 10,
        winner_id: 't1',
        status: 'COMPLETED',
        team_a: { id: 't1', name: 'Team A' },
        team_b: { id: 't2', name: 'Team B' },
        winner: { id: 't1', name: 'Team A' },
      },
      {
        id: 'm2',
        tournament_id: 'tourney-id',
        team_a_id: 't3',
        team_b_id: 't4',
        team_a_score: 10,
        team_b_score: 13,
        winner_id: 't4',
        status: 'COMPLETED',
        team_a: { id: 't3', name: 'Team C' },
        team_b: { id: 't4', name: 'Team D' },
        winner: { id: 't4', name: 'Team D' },
      },
    ]
    ;(prisma.matches.findMany as jest.Mock).mockResolvedValue(matches)
    ;(prisma.teams.findMany as jest.Mock).mockResolvedValue(mockTeams)

    const res = await request(app)
      .get('/league/tournaments/tourney-id/standings')
      .expect(200)

    expect(res.body.success).toBe(true)
    expect(res.body.data[0].name).toBe('Team A')
    expect(res.body.data[0].points).toBe(3)
  })
})