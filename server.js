import express from 'express'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApiRouter } from './server/routes.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PORT || 3000)
const HOST = '0.0.0.0'

const app = express()
app.disable('x-powered-by')
app.use(express.json({ limit: '10mb' }))
app.use(express.urlencoded({ extended: true, limit: '10mb' }))

// Static uploads directory
const uploadsDir = path.join(__dirname, 'uploads')
fs.mkdirSync(uploadsDir, { recursive: true })
app.use('/uploads', express.static(uploadsDir))

// API, Open Data, Mock Source & Mock Consumer routes
app.use(createApiRouter())

// Serve built Vue 3 SPA frontend from frontend/dist
const distDir = path.join(__dirname, 'frontend', 'dist')
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir, {
    index: false,
    maxAge: '1h'
  }))
  app.use((req, res, next) => {
    if (req.method !== 'GET') return next()
    if (req.path.startsWith('/api/') || req.path.startsWith('/open-data/') || req.path.startsWith('/mock-')) {
      return next()
    }
    res.sendFile(path.join(distDir, 'index.html'))
  })
} else {
  app.use((req, res, next) => {
    if (req.method !== 'GET') return next()
    res.status(503).send('Frontend build not found. Run `npm run build` first.')
  })
}

// JSON error handler
app.use((err, _req, res, _next) => {
  const status = err.status || err.statusCode || 500
  res.status(status).json({ message: err.message || '服务器内部错误' })
})

app.listen(PORT, HOST, () => {
  console.log(`Fixed Source Platform listening on http://${HOST}:${PORT}`)
})
