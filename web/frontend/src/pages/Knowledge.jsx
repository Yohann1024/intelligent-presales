import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useDropzone } from 'react-dropzone'
import { useToast } from '../Toast'

const API = 'http://localhost:8000/api'

function IngestOverlay({ fileCount }) {
  const stages = ['读取文件内容', '智能分段', '生成向量', '写入知识库']
  const [stage, setStage] = useState(0)

  useEffect(() => {
    const timers = stages.map((_, i) =>
      setTimeout(() => setStage(i), i * 2500)
    )
    return () => timers.forEach(clearTimeout)
  }, [])

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      style={{
        position: 'fixed', inset: 0, zIndex: 100,
        background: 'rgba(0,0,0,0.75)',
        backdropFilter: 'blur(12px)',
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
        gap: 32,
      }}
    >
      {/* Spinning rings */}
      <div style={{ position: 'relative', width: 80, height: 80 }}>
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 3, ease: 'linear' }}
          style={{
            position: 'absolute', inset: 0, borderRadius: '50%',
            border: '2px solid transparent',
            borderTopColor: '#3b82f6', borderRightColor: '#3b82f6',
          }}
        />
        <motion.div
          animate={{ rotate: -360 }}
          transition={{ repeat: Infinity, duration: 2, ease: 'linear' }}
          style={{
            position: 'absolute', inset: 8, borderRadius: '50%',
            border: '2px solid transparent',
            borderBottomColor: '#06b6d4', borderLeftColor: '#06b6d4',
          }}
        />
        <motion.div
          animate={{ scale: [1, 1.2, 1] }}
          transition={{ repeat: Infinity, duration: 1.5, ease: 'easeInOut' }}
          style={{
            position: 'absolute', top: '50%', left: '50%',
            transform: 'translate(-50%, -50%)',
            width: 12, height: 12, borderRadius: '50%',
            background: 'var(--gradient-brand)',
          }}
        />
      </div>

      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 20, fontWeight: 600, marginBottom: 12 }}>
          正在处理 {fileCount} 个文件
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {stages.map((s, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0.3 }}
              animate={{ opacity: i <= stage ? 1 : 0.3 }}
              style={{
                fontSize: 14,
                color: i < stage ? 'var(--success)' : i === stage ? 'var(--accent)' : 'var(--text-muted)',
                display: 'flex', alignItems: 'center', gap: 8,
              }}
            >
              {i < stage ? (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--success)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>
              ) : i === stage ? (
                <motion.span animate={{ opacity: [1, 0.3, 1] }} transition={{ repeat: Infinity, duration: 1 }} style={{ color: 'var(--accent)' }}>--</motion.span>
              ) : (
                <span style={{ width: 14 }} />
              )}
              {s}
            </motion.div>
          ))}
        </div>
      </div>
    </motion.div>
  )
}

export default function Knowledge() {
  const [stats, setStats] = useState({ total_files: 0, total_chunks: 0, files: [], project_types: {} })
  const [uploading, setUploading] = useState(false)
  const [uploadCount, setUploadCount] = useState(0)
  const [searchQuery, setSearchQuery] = useState('')
  const [results, setResults] = useState([])
  const [searching, setSearching] = useState(false)
  const toast = useToast()

  const load = () => fetch(`${API}/knowledge/stats`).then(r => r.json()).then(setStats).catch(() => {})
  useEffect(() => { load() }, [])

  const onDrop = useCallback(async (files) => {
    setUploading(true)
    setUploadCount(files.length)
    const form = new FormData()
    files.forEach(f => form.append('files', f))
    try {
      const res = await fetch(`${API}/knowledge/ingest`, { method: 'POST', body: form })
      const data = await res.json()
      toast.success(`入库完成: ${data.processed_files} 个文件, ${data.new_chunks} 个知识片段`)
    } catch {
      toast.error('入库失败，请检查后端服务')
    }
    setUploading(false)
    load()
  }, [toast])

  const { getRootProps, getInputProps, isDragActive } = useDropzone({ onDrop })

  const search = async () => {
    if (!searchQuery.trim()) return
    setSearching(true)
    try {
      const res = await fetch(`${API}/knowledge/search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: searchQuery, top_k: 5 })
      })
      const data = await res.json()
      setResults(data.results || [])
    } catch {
      toast.error('检索失败')
    }
    setSearching(false)
  }

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <AnimatePresence>
        {uploading && <IngestOverlay fileCount={uploadCount} />}
      </AnimatePresence>

      <div className="page-header">
        <h1 className="page-title">知识库</h1>
        <p className="page-subtitle">管理历史标书内容碎片，为标书生成提供参考素材</p>
      </div>

      <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)', marginBottom: 24 }}>
        <motion.div className="stat-card" whileHover={{ y: -2 }}>
          <div className="stat-label">文件数</div>
          <div className="stat-value" style={{ color: '#3b82f6' }}>{stats.total_files}</div>
        </motion.div>
        <motion.div className="stat-card" whileHover={{ y: -2 }}>
          <div className="stat-label">知识片段</div>
          <div className="stat-value" style={{ color: '#06b6d4' }}>{stats.total_chunks}</div>
        </motion.div>
        <motion.div className="stat-card" whileHover={{ y: -2 }}>
          <div className="stat-label">项目类型</div>
          <div className="stat-value" style={{ color: '#22c55e' }}>{Object.keys(stats.project_types || {}).length}</div>
        </motion.div>
      </div>

      <div {...getRootProps()} className={`dropzone ${isDragActive ? 'active' : ''}`} style={{ marginBottom: 24 }}>
        <input {...getInputProps()} />
        <div className="dropzone-icon"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" style={{opacity:0.5}}><path d="M2 3h6a4 4 0 014 4v14a3 3 0 00-3-3H2z M22 3h-6a4 4 0 00-4 4v14a3 3 0 013-3h7z" /></svg></div>
        <div className="dropzone-text">拖拽历史标书文件到此处入库</div>
        <div className="dropzone-hint">支持 .docx .pdf .txt .md 格式</div>
      </div>

      {/* 检索 */}
      <div className="card mb-24">
        <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>语义检索</h3>
        <div style={{ display: 'flex', gap: 12 }}>
          <input
            className="input"
            placeholder="输入检索关键词，如：安全方案、运维保障..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && search()}
          />
          <button className="btn btn-primary" onClick={search} disabled={searching} style={{ whiteSpace: 'nowrap' }}>
            {searching ? '检索中...' : '检索'}
          </button>
        </div>
        <AnimatePresence>
        {results.length > 0 && (
          <motion.div style={{ marginTop: 16 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            {results.map((r, i) => (
              <motion.div key={i} className="card" style={{ marginBottom: 8, padding: 16 }}
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.08, duration: 0.35 }}
              >
                <div className="flex-between mb-16">
                  <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{r.source_file}</span>
                  <span className="tag tag-blue">{r.similarity}% 匹配</span>
                </div>
                <p style={{ fontSize: 13, lineHeight: 1.7, color: 'var(--text-secondary)' }}>{r.text?.slice(0, 300)}...</p>
              </motion.div>
            ))}
          </motion.div>
        )}
        </AnimatePresence>
      </div>

      {/* 文件列表 */}
      {stats.files?.length > 0 && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <table className="data-table">
            <thead><tr><th>文件名</th><th>片段数</th><th>类型</th></tr></thead>
            <tbody>
              {stats.files.map((f, i) => (
                <motion.tr key={i}
                  initial={{ opacity: 0, x: -15 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.05 }}
                >
                  <td style={{ fontWeight: 500 }}>{f.filename}</td>
                  <td>{f.chunks} 条</td>
                  <td><span className="tag tag-green">{f.project_type}</span></td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </motion.div>
  )
}
