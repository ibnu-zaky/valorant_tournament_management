import express from 'express'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import helmet from 'helmet'
import { ZodError } from 'zod'
import { authRoutes } from './modules/auth/auth.routes'
import { usersRoutes } from './modules/users/users.routes'
import { tournamentsRoutes } from './modules/tournaments/tournaments.routes'
import { activityRoutes } from './modules/activity/activity.routes'
import { balancerRoutes } from './modules/balancer/balancer.routes'
import { leagueRoutes } from './modules/league/league.routes'
import { matchesRoutes } from './modules/matches/matches.routes'
import { bracketRoutes } from './modules/bracket/bracket.routes'
import { registrationRoutes } from './modules/registration/registration.routes'
import { playersRoutes } from './modules/players/players.routes'

const app = express()

app.use(helmet())
app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:3000', credentials: true }))
app.use(express.json())
app.use(cookieParser())

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' })
})

app.use('/auth', authRoutes)
app.use('/users', usersRoutes)
app.use('/tournaments', tournamentsRoutes)
app.use('/bracket', bracketRoutes)
app.use('/league', leagueRoutes)
app.use('/matches', matchesRoutes)
app.use('/registration', registrationRoutes)
app.use('/players', playersRoutes)
app.use('/activity', activityRoutes)
app.use(balancerRoutes)


app.use((_req, res) => {
  res.status(404).json({ success: false, message: 'Not found' })
})

app.use((err: any, _req: any, res: any, _next: any) => {
  if (err instanceof ZodError) {
    res.status(400).json({ success: false, message: 'Validation error', errors: err.errors })
    return
  }
  const status = err?.status || 500
  res.status(status).json({ success: false, message: err?.message || 'Internal server error' })
})

export default app