import React, { useMemo, useState } from 'react'
import Terminal from './Terminal.jsx'
import { createEngine } from './engine.js'
import { missions } from './missions.js'

export default function App() {
  const [engine] = useState(() => createEngine())
  const [activeMissionIndex, setActiveMissionIndex] = useState(0)
  const [attempts, setAttempts] = useState({})        // missionId -> count since last hint
  const [hintLevel, setHintLevel] = useState({})      // missionId -> number of revealed hints
  const [completed, setCompleted] = useState({})      // missionId -> true

  const activeMission = missions[activeMissionIndex]
  const missionId = activeMission.id
  const revealed = hintLevel[missionId] || 0

  function nextHint() {
    setHintLevel(h => ({ ...h, [missionId]: Math.min((h[missionId] || 0) + 1, (activeMission.hints?.length || 0)) }))
    setAttempts(a => ({ ...a, [missionId]: 0 }))
  }

  function onCommandRun(cmd) {
    if (completed[missionId]) return
    const ignore = /^(help|clear|env|ls\b|pwd\b)$/i.test(cmd.trim())
    if (ignore) return

    const wasSolved = activeMission.check(engine)
    if (!wasSolved) {
      setAttempts(a => {
        const n = (a[missionId] || 0) + 1
        // reveal hint when attempts exceed 2 (i.e., on the 3rd failed attempt)
        if (n > 2) {
          nextHint()
          return { ...a, [missionId]: 0 }
        }
        return { ...a, [missionId]: n }
      })
    }
  }

  function checkProgress(autoAdvance=true) {
    const ok = activeMission.check(engine)
    if (ok) {
      setCompleted(c => ({ ...c, [missionId]: true }))
      if (autoAdvance && activeMissionIndex < missions.length - 1) {
        setActiveMissionIndex(i => i + 1)
      }
    }
    return ok
  }

  const hintBlocks = useMemo(() => {
    if (!activeMission.hints || revealed === 0) return null
    return (
      <ul className="hint-list">
        {activeMission.hints.slice(0, revealed).map((h, i) => (
          <li key={i}><span className="badge">Hint {i+1}</span> {h}</li>
        ))}
      </ul>
    )
  }, [activeMission, revealed])

  return (
    <div className="page">
      <aside className="hud">
        <div className="logo">
          <span className="accent">NEON</span> HACK LAB
        </div>
        <div className="panel">
          <div className="panel-title">Operation</div>
          <div className="mission-title">{activeMission.title}</div>
          <p className="mission-desc">{activeMission.objective}</p>
          <div className="controls">
            <button className="btn" onClick={() => checkProgress(true)}>Scan Progress</button>
            <button className="btn ghost" onClick={nextHint}>Reveal Hint</button>
          </div>

          {activeMission.hint && <div className="hint">Starter hint: {activeMission.hint}</div>}
          {hintBlocks}

          <div className="divider" />
          <div className="panel-title">Missions</div>
          <ol className="missions">
            {missions.map((m, idx) => {
              const state = completed[m.id] ? 'done' : (idx === activeMissionIndex ? 'active' : '')
              return (
                <li key={m.id} className={state}>
                  <button onClick={() => setActiveMissionIndex(idx)}>{idx+1}. {m.title}</button>
                </li>
              )
            })}
          </ol>
        </div>
        <footer className="footer">© 2025 Neon Systems // v1.2</footer>
      </aside>

      <main className="console-wrap">
        <Terminal engine={engine} mission={activeMission} onRun={onCommandRun} onScan={() => checkProgress(false)} />
      </main>
    </div>
  )
}
