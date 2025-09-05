import React, { useEffect, useRef, useState } from 'react'

export default function Terminal({ engine, onRun, onScan, mission }) {
  const [lines, setLines] = useState([
    'Booting NeonOS...',
    'Loading training simulation nodes...',
    'Type `help` to begin.',
  ])
  const [input, setInput] = useState('')
  const [history, setHistory] = useState([])
  const historyPtr = useRef(0)
  const bottomRef = useRef(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [lines])

  function handleRun(cmd) {
    if (!cmd.trim()) return
    setHistory(prev => [...prev, cmd])
    historyPtr.current = 0

    const out = engine.run(cmd)
    setLines(prev => [...prev, `${engine.prompt()} ${cmd}`, ...out.split('\n')])
    setInput('')
    onRun?.(cmd)
    onScan?.()
  }

  function onKeyDown(e) {
    if (e.key === 'Enter') {
      e.preventDefault()
      handleRun(input)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (history.length === 0) return
      if (historyPtr.current === 0) historyPtr.current = history.length
      historyPtr.current = Math.max(1, historyPtr.current - 1)
      setInput(history[historyPtr.current - 1])
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (history.length === 0) return
      if (historyPtr.current === 0) return
      historyPtr.current = Math.min(history.length, historyPtr.current + 1)
      if (historyPtr.current === history.length) {
        setInput('')
        historyPtr.current = 0
      } else {
        setInput(history[historyPtr.current - 1])
      }
    } else if (e.key === 'c' && (e.ctrlKey || e.metaKey)) {
      setLines(prev => [...prev, '^C'])
      setInput('')
    }
  }

  return (
    <div className="terminal">
      <div className="scanline" />
      <div className="glow" />

      {lines.map((l, i) => (
        <div key={i} className="line">{l}</div>
      ))}
      <div className="input-row">
        <span className="prompt">{engine.prompt()}</span>
        <input
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={onKeyDown}
          autoFocus
          spellCheck={false}
          aria-label="terminal input"
        />
      </div>
      <div ref={bottomRef} />
      <div className="mission-banner">
        <strong>Objective:</strong> {mission.objective}
      </div>
    </div>
  )
}
