import request from 'supertest'
import app from '../src/app'
import { prisma } from '../src/lib/prisma'
import { signAccessToken } from '../src/lib/jwt'

process.env.JWT_SECRET = 'test_jwt_secret_32_chars_long'
process.env.NODE_ENV = 'test'

jest.mock('../src/lib/prisma', () => ({
  prisma: {
    tournaments: { findUnique: jest.fn() },
    matches: { create: jest.fn(), findMany: jest.fn(), findFirst: jest.fn() },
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

beforeEach(() => {
  jest.clearAllMocks()
  ;(prisma.matches.findFirst as jest.Mock).mockResolvedValue(null)
})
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

  it('generates a double round-robin with home/away reversals for an even team count', async () => {
    (prisma.tournaments.findUnique as jest.Mock).mockResolvedValue({
      ...mockTournament,
      teams: mockTeams,
    })
    ;(prisma.matches.create as jest.Mock).mockResolvedValue({ id: 'match-id' })

    const res = await request(app)
      .post('/league/tournaments/tourney-id/generate-league')
      .set('Cookie', authHeaders(adminToken))
      .send({ double: true })
      .expect(201)

    expect(res.body.data).toEqual({ rounds: 6, matches: 12 })
    const pairings = (prisma.matches.create as jest.Mock).mock.calls.map(([{ data }]) => [
      data.team_a_id,
      data.team_b_id,
    ])
    for (const [teamA, teamB] of pairings.slice(0, 6)) {
      expect(pairings.slice(6)).toContainEqual([teamB, teamA])
    }
  })

  it('generates a double round-robin with an odd team count and rejects duplicate schedules', async () => {
    (prisma.tournaments.findUnique as jest.Mock).mockResolvedValue({
      ...mockTournament,
      teams: mockTeams.slice(0, 3),
    })
    ;(prisma.matches.create as jest.Mock).mockResolvedValue({ id: 'match-id' })

    const res = await request(app)
      .post('/league/tournaments/tourney-id/generate-league')
      .set('Cookie', authHeaders(adminToken))
      .send({ double: true })
      .expect(201)

    expect(res.body.data).toEqual({ rounds: 6, matches: 6 })
    expect(prisma.matches.create).toHaveBeenCalledTimes(6)

    ;(prisma.matches.findFirst as jest.Mock).mockResolvedValue({ id: 'existing-match' })
    await request(app)
      .post('/league/tournaments/tourney-id/generate-league')
      .set('Cookie', authHeaders(adminToken))
      .send({ double: true })
      .expect(400)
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

  it('uses head-to-head results only among teams tied on points', async () => {
    const match = (id: string, team_a_id: string, team_b_id: string, winner_id: string) => ({
      id,
      tournament_id: 'tourney-id',
      team_a_id,
      team_b_id,
      team_a_score: winner_id === team_a_id ? 13 : 10,
      team_b_score: winner_id === team_b_id ? 13 : 10,
      winner_id,
      status: 'COMPLETED',
    })
    ;(prisma.matches.findMany as jest.Mock).mockResolvedValue([
      match('a-b', 't1', 't2', 't1'),
      match('a-c', 't1', 't3', 't3'),
      match('a-d', 't1', 't4', 't1'),
      match('b-c', 't2', 't3', 't2'),
      match('b-d', 't2', 't4', 't2'),
      match('c-d', 't3', 't4', 't4'),
    ])
    ;(prisma.teams.findMany as jest.Mock).mockResolvedValue(mockTeams)

    const res = await request(app)
      .get('/league/tournaments/tourney-id/standings')
      .expect(200)

    expect(res.body.data.slice(0, 2).map((standing: any) => standing.id)).toEqual(['t1', 't2'])
    expect(res.body.data[0].points).toBe(res.body.data[1].points)
    expect(res.body.data[0].round_differential).toBe(res.body.data[1].round_differential)
  })
})