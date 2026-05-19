import { useState, useEffect, useCallback, useRef } from 'react'
import { io } from 'socket.io-client'
import './App.css'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8080'
const WS_URL  = import.meta.env.VITE_WS_URL  || 'http://localhost:8080'

const GRID_SIZE = 40
const CELL_SIZE = 16
const PALETTE = [
  '#FF0000', '#FF6600', '#FFCC00', '#00CC00',
  '#0066FF', '#6600CC', '#FF66CC', '#FFFFFF',
  '#000000', '#666666', '#AAAAAA', '#00CCCC',
  '#FF9999', '#99FF99', '#9999FF', '#FFCC99',
]

const emptyGrid = () =>
  Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill('#FFFFFF'))

export default function App() {
  const [grid, setGrid]           = useState(emptyGrid)
  const [selectedColor, setColor] = useState('#FF0000')
  const [connected, setConnected] = useState(false)
  const [isPainting, setPainting] = useState(false)
  const [lastPainted, setLast]    = useState(null)
  const socketRef = useRef(null)

  useEffect(() => {
    fetch(`${API_URL}/api/pixels`)
      .then(r => r.json())
      .then(pixels => {
        if (!Array.isArray(pixels)) return
        setGrid(prev => {
          const next = prev.map(row => [...row])
          pixels.forEach(({ x, y, color }) => {
            if (x >= 0 && x < GRID_SIZE && y >= 0 && y < GRID_SIZE)
              next[y][x] = color
          })
          return next
        })
      })
      .catch(() => console.warn('No se pudo cargar el estado inicial'))
  }, [])

  useEffect(() => {
    const socket = io(WS_URL, { transports: ['websocket', 'polling'] })
    socketRef.current = socket

    socket.on('connect', () => setConnected(true))
    socket.on('disconnect', () => setConnected(false))

    socket.on('pixel:update', ({ x, y, color }) => {
      setGrid(prev => {
        const next = prev.map(row => [...row])
        next[y][x] = color
        return next
      })
    })

    socket.on('canvas:reset', () => setGrid(emptyGrid()))

    return () => socket.disconnect()
  }, [])

  const paintPixel = useCallback((x, y) => {
    const key = `${x},${y}`
    if (lastPainted === key) return
    setLast(key)

    setGrid(prev => {
      if (prev[y][x] === selectedColor) return prev
      const next = prev.map(row => [...row])
      next[y][x] = selectedColor
      return next
    })

    socketRef.current?.emit('pixel:paint', { x, y, color: selectedColor })
  }, [selectedColor, lastPainted])

  const handleReset = async () => {
    if (!confirm('¿Resetear el canvas? Se borrarán todos los píxeles.')) return
    setGrid(emptyGrid())
    await fetch(`${API_URL}/api/pixels`, { method: 'DELETE' }).catch(() => {})
  }

  return (
    <div className="app">
      <header className="header">
        <h1>PixelBoard 2.0</h1>
        <div className="status">
          <span className={`dot ${connected ? 'online' : 'offline'}`} />
          <span>{connected ? 'Conectado' : 'Desconectado'}</span>
        </div>
      </header>

      <div className="layout">
        <aside className="sidebar">
          <h3>Color</h3>
          <div className="palette">
            {PALETTE.map(color => (
              <button
                key={color}
                className={`swatch ${color === selectedColor ? 'active' : ''}`}
                style={{ background: color }}
                onClick={() => setColor(color)}
                title={color}
              />
            ))}
          </div>

          <div className="custom-color">
            <label>Personalizado</label>
            <input
              type="color"
              value={selectedColor}
              onChange={e => setColor(e.target.value)}
            />
          </div>

          <div className="selected-preview">
            <span>Seleccionado</span>
            <div className="preview-box" style={{ background: selectedColor }} />
            <code>{selectedColor}</code>
          </div>

          <button className="reset-btn" onClick={handleReset}>
            Resetear canvas
          </button>

          <div className="info">
            <p>Canvas: {GRID_SIZE}x{GRID_SIZE}</p>
            <p>Clic o arrastra para pintar</p>
          </div>
        </aside>

        <main className="canvas-container">
          <div
            className="canvas"
            style={{
              gridTemplateColumns: `repeat(${GRID_SIZE}, ${CELL_SIZE}px)`,
              width: GRID_SIZE * CELL_SIZE,
            }}
            onMouseLeave={() => { setPainting(false); setLast(null) }}
          >
            {grid.map((row, y) =>
              row.map((color, x) => (
                <div
                  key={`${x}-${y}`}
                  className="cell"
                  style={{ background: color, width: CELL_SIZE, height: CELL_SIZE }}
                  onMouseDown={() => { setPainting(true); paintPixel(x, y) }}
                  onMouseUp={() => { setPainting(false); setLast(null) }}
                  onMouseEnter={() => { if (isPainting) paintPixel(x, y) }}
                />
              ))
            )}
          </div>
        </main>
      </div>
    </div>
  )
}
