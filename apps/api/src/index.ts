import app from './app'

const PORT = process.env.PORT || 4000

const server = app.listen(PORT, () => {
  console.log(`API server running on port ${PORT}`)
})

export { server }