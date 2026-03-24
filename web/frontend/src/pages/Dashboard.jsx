import { useState, useEffect } from 'react'
import { motion, useMotionValue, useTransform, animate } from 'framer-motion'
import { useNavigate } from 'react-router-dom'

const API = 'http://localhost:8000/api'

const container = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.1 } }
}
const item = {
  hidden: { opacity: 0, y: 30, scale: 0.95 },
  show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.5, ease: [0.25, 0.46, 0.45, 0.94] } }
}

function AnimatedNumber({ value, color }) {
  const motionVal = useMotionValue(0)
  const rounded = useTransform(motionVal, v => Math.round(v))
  const [display, setDisplay] = useState(0)

  useEffect(() => {
    const controls = animate(motionVal, value, {
      duration: 1.2,
      ease: [0.25, 0.46, 0.45, 0.94],
    })
    const unsub = rounded.on('change', v => setDisplay(v))
    return () => { controls.stop(); unsub() }
  }, [value])

  return <span style={{ color }}>{display}</span>
}

export default function Dashboard() {
  const [stats, setStats] = useState({ templates: 0, knowledge_files: 0, knowledge_chunks: 0, generated: 0 })
  const navigate = useNavigate()

  useEffect(() => {
    fetch(`${API}/stats`).then(r => r.json()).then(setStats).catch(() => {})
  }, [])

  const cards = [
    { label: '模板库', value: stats.templates, suffix: '份', desc: '历史中标模板', color: '#3b82f6' },
    { label: '知识库文件', value: stats.knowledge_files, suffix: '个', desc: '已入库文档', color: '#06b6d4' },
    { label: '知识片段', value: stats.knowledge_chunks, suffix: '条', desc: '可检索内容', color: '#f59e0b' },
    { label: '已生成', value: stats.generated, suffix: '份', desc: '标书文档', color: '#22c55e' },
  ]

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="page-header">
        <h1 className="page-title">工作台</h1>
        <p className="page-subtitle">智能售前标书生成平台</p>
      </div>

      <motion.div className="stats-grid" variants={container} initial="hidden" animate="show">
        {cards.map((c, i) => (
          <motion.div key={i} className="stat-card" variants={item} whileHover={{ y: -4 }}>
            <div className="stat-label">{c.label}</div>
            <div className="stat-value">
              <AnimatedNumber value={c.value} color={c.color} /><span style={{ fontSize: 16, fontWeight: 400, marginLeft: 4, color: 'var(--text-muted)' }}>{c.suffix}</span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 8 }}>{c.desc}</div>
          </motion.div>
        ))}
      </motion.div>

      <motion.div variants={container} initial="hidden" animate="show" className="grid-2" style={{ marginTop: 24 }}>
        <motion.div variants={item} className="card" style={{ cursor: 'pointer' }} onClick={() => navigate('/generate')} whileHover={{ scale: 1.01 }}>
          <div style={{ marginBottom: 16, color: 'var(--accent)' }}><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z M14 2v6h6 M16 13H8 M16 17H8 M10 9H8" /></svg></div>
          <h3 style={{ fontSize: 18, fontWeight: 600, marginBottom: 8 }}>生成标书</h3>
          <p style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
            上传招标文件，选择历史中标模板，AI 自动逐章改写生成投标文件
          </p>
          <div style={{ marginTop: 16 }}>
            <span className="btn btn-primary" style={{ fontSize: 13 }}>开始生成</span>
          </div>
        </motion.div>

        <motion.div variants={item} className="card" style={{ cursor: 'pointer' }} onClick={() => navigate('/templates')} whileHover={{ scale: 1.01 }}>
          <div style={{ marginBottom: 16, color: 'var(--text-secondary)' }}><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4h16v16H4z M4 9h16 M9 4v16" /></svg></div>
          <h3 style={{ fontSize: 18, fontWeight: 600, marginBottom: 8 }}>管理模板</h3>
          <p style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
            上传和管理历史中标书模板，作为新标书的基底进行改写
          </p>
          <div style={{ marginTop: 16 }}>
            <span className="btn btn-secondary" style={{ fontSize: 13 }}>进入模板库</span>
          </div>
        </motion.div>
      </motion.div>
    </motion.div>
  )
}
