import { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useToast } from '../Toast'

const API = 'http://localhost:8000/api'

function GeneratingOverlay({ round }) {
  const words = ['解析招标要求', '匹配模板结构', '检索知识库', '生成投标方案', '撰写技术章节', '完善商务报价']
  const [idx, setIdx] = useState(0)

  useEffect(() => {
    const t = setInterval(() => setIdx(i => (i + 1) % words.length), 3000)
    return () => clearInterval(t)
  }, [])

  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 16,
      padding: '16px 24px', marginBottom: 16,
      background: 'rgba(59, 130, 246, 0.06)',
      border: '1px solid rgba(59, 130, 246, 0.15)',
      borderRadius: 12,
    }}>
      <div style={{ position: 'relative', width: 24, height: 24, flexShrink: 0 }}>
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 1.5, ease: 'linear' }}
          style={{
            width: 24, height: 24, borderRadius: '50%',
            border: '2px solid rgba(59,130,246,0.2)',
            borderTopColor: '#3b82f6',
          }}
        />
      </div>
      <div>
        <div style={{ fontSize: 14, fontWeight: 500, color: 'var(--accent)' }}>
          AI 正在生成标书{round > 1 ? ` (第${round}轮续写)` : ''}
        </div>
        <AnimatePresence mode="wait">
          <motion.div
            key={idx}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.3 }}
            style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}
          >
            {words[idx]}...
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  )
}

export default function Generate() {
  const [step, setStep] = useState(1)
  const [templates, setTemplates] = useState([])
  const [selectedTemplate, setSelectedTemplate] = useState('')
  const [tenderId, setTenderId] = useState('')
  const [tenderName, setTenderName] = useState('')
  const [uploading, setUploading] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [genRound, setGenRound] = useState(1)
  const [output, setOutput] = useState('')
  const [customInstructions, setCustomInstructions] = useState('')
  const [charCount, setCharCount] = useState(0)
  const [history, setHistory] = useState([])
  const [showHistory, setShowHistory] = useState(false)
  const outputRef = useRef(null)
  const toast = useToast()

  const apiKey = localStorage.getItem('ai_api_key') || ''
  const apiUrl = localStorage.getItem('ai_api_url') || 'https://api.deepseek.com/v1'
  const model = localStorage.getItem('ai_model') || 'deepseek-chat'

  useEffect(() => {
    fetch(`${API}/templates/`).then(r => r.json()).then(setTemplates).catch(() => {})
    fetch(`${API}/generate/history`).then(r => r.json()).then(setHistory).catch(() => {})
  }, [])

  const uploadTender = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    setUploading(true)
    const form = new FormData()
    form.append('file', file)
    try {
      const res = await fetch(`${API}/upload/tender`, { method: 'POST', body: form })
      const data = await res.json()
      setTenderId(data.id)
      setTenderName(file.name)
      toast.success(`${file.name} 解析完成`)
      setStep(2)
    } catch {
      toast.error('文件解析失败')
    }
    setUploading(false)
  }

  const saveHistory = async (content) => {
    try {
      await fetch(`${API}/generate/save`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tender_name: tenderName,
          template_id: selectedTemplate,
          content: content,
          char_count: content.length,
        })
      })
      // Reload history
      const res = await fetch(`${API}/generate/history`)
      setHistory(await res.json())
    } catch {}
  }

  const loadHistory = async (id) => {
    try {
      const res = await fetch(`${API}/generate/history/${id}`)
      const data = await res.json()
      setOutput(data.content)
      setCharCount(data.char_count)
      setTenderName(data.tender_name)
      setStep(4)
      setShowHistory(false)
      setGenerating(false)
      toast.info('已加载历史记录')
    } catch {
      toast.error('加载失败')
    }
  }

  const startGenerate = async () => {
    if (!apiKey) {
      toast.error('请先在设置页面填写 AI API Key')
      return
    }
    setGenerating(true)
    setOutput('')
    setCharCount(0)
    setGenRound(1)
    setStep(4)

    try {
      const res = await fetch(`${API}/generate/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tender_id: tenderId,
          template_id: selectedTemplate,
          api_key: apiKey,
          api_url: apiUrl,
          model: model,
          custom_instructions: customInstructions,
        })
      })

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let fullText = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        const chunk = decoder.decode(value)
        const lines = chunk.split('\n')
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6)
            if (data === '[DONE]') break
            try {
              const parsed = JSON.parse(data)
              if (parsed.content) {
                fullText += parsed.content
                setOutput(fullText)
                setCharCount(fullText.length)
                if (outputRef.current) {
                  outputRef.current.scrollTop = outputRef.current.scrollHeight
                }
              }
              if (parsed.status) {
                // Multi-round continuation status
                const match = parsed.status.match(/第(\d+)轮/)
                if (match) setGenRound(parseInt(match[1]))
                toast.info(parsed.status)
              }
              if (parsed.error) {
                toast.error(parsed.error)
              }
            } catch {}
          }
        }
      }

      // Auto-save history
      if (fullText.length > 100) {
        await saveHistory(fullText)
      }

      toast.success(`标书生成完成: ${fullText.length.toLocaleString()} 字, 约 ${Math.ceil(fullText.length / 500)} 页`)
    } catch (err) {
      toast.error('生成失败: ' + err.message)
    }
    setGenerating(false)
  }

  const exportWord = async () => {
    try {
      const res = await fetch(`${API}/generate/export`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: output, filename: tenderName.replace(/\.[^.]+$/, '') + '_投标文件' })
      })
      if (!res.ok) {
        const err = await res.json()
        toast.error('导出失败: ' + (err.detail || '未知错误'))
        return
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = tenderName.replace(/\.[^.]+$/, '') + '_投标文件.docx'
      a.click()
      URL.revokeObjectURL(url)
      toast.success('Word 文件已下载')
    } catch {
      toast.error('导出失败，请检查后端服务')
    }
  }

  const stepLabels = ['上传招标文件', '选择模板', '配置', '生成']

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h1 className="page-title">生成标书</h1>
          <p className="page-subtitle">上传招标文件 → 选择模板 → AI 改写生成 → 导出 Word</p>
        </div>
        <button className="btn btn-secondary" onClick={() => setShowHistory(!showHistory)} style={{ flexShrink: 0 }}>
          {showHistory ? '返回生成' : `历史记录 (${history.length})`}
        </button>
      </div>

      {/* 历史记录面板 */}
      <AnimatePresence>
      {showHistory && (
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
          {history.length === 0 ? (
            <div className="empty-state">
              <div className="empty-text">暂无生成记录</div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {history.map((h, i) => (
                <motion.div key={h.id} className="card" style={{ cursor: 'pointer', padding: 16 }}
                  initial={{ opacity: 0, x: -15 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.06 }}
                  onClick={() => loadHistory(h.id)}
                  whileHover={{ scale: 1.005 }}
                >
                  <div className="flex-between">
                    <div>
                      <div style={{ fontWeight: 500, marginBottom: 4 }}>{h.tender_name}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{h.created_at}</div>
                    </div>
                    <div className="flex-gap">
                      <span className="tag tag-blue">~{h.page_estimate} 页</span>
                      <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{h.char_count?.toLocaleString()} 字</span>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </motion.div>
      )}
      </AnimatePresence>

      {!showHistory && (
        <>
      {/* 步骤指示器 */}
      <div style={{ display: 'flex', gap: 0, marginBottom: 32 }}>
        {stepLabels.map((label, i) => (
          <div key={i} style={{ flex: 1, display: 'flex', alignItems: 'center' }}>
            <motion.div
              animate={step === i + 1 ? { boxShadow: ['0 0 15px rgba(59,130,246,0.3)', '0 0 25px rgba(59,130,246,0.5)', '0 0 15px rgba(59,130,246,0.3)'] } : {}}
              transition={step === i + 1 ? { repeat: Infinity, duration: 2 } : {}}
              style={{
                width: 32, height: 32, borderRadius: '50%',
                background: step > i + 1 ? 'var(--success)' : step === i + 1 ? 'var(--accent)' : 'var(--bg-elevated)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 13, fontWeight: 600, flexShrink: 0,
                transition: 'background 0.4s',
              }}>
              {step > i + 1 ? <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg> : i + 1}
            </motion.div>
            <span style={{ marginLeft: 8, fontSize: 13, color: step >= i + 1 ? 'var(--text-primary)' : 'var(--text-muted)', fontWeight: step === i + 1 ? 600 : 400, transition: 'all 0.3s' }}>
              {label}
            </span>
            {i < 3 && <motion.div animate={{ background: step > i + 1 ? 'var(--accent)' : 'var(--border-subtle)' }} style={{ flex: 1, height: 1, margin: '0 16px' }} />}
          </div>
        ))}
      </div>

      <AnimatePresence mode="wait">
      {/* Step 1 */}
      {step === 1 && (
        <motion.div key="s1" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}>
          <label className="dropzone" style={{ display: 'block' }}>
            <input type="file" accept=".pdf,.docx" onChange={uploadTender} style={{ display: 'none' }} />
            <div className="dropzone-icon"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" style={{opacity:0.5}}><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z M14 2v6h6 M12 18v-6 M9 15l3-3 3 3" /></svg></div>
            <div className="dropzone-text">{uploading ? '解析中...' : '点击上传招标文件'}</div>
            <div className="dropzone-hint">支持 .pdf .docx 格式</div>
          </label>
        </motion.div>
      )}

      {/* Step 2 */}
      {step === 2 && (
        <motion.div key="s2" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}>
          <div className="card mb-24">
            <div style={{ fontSize: 13, color: 'var(--success)', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>
              已上传
            </div>
            <div style={{ fontWeight: 500 }}>{tenderName}</div>
          </div>
          <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>选择历史中标模板</h3>
          {templates.length === 0 ? (
            <div className="empty-state">
              <div className="empty-text">暂无模板，请先在模板库上传历史中标书</div>
            </div>
          ) : (
            <div className="grid-2">
              {templates.map((t, i) => (
                <motion.div key={t.id}
                  className="card"
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.08 }}
                  style={{
                    cursor: 'pointer',
                    borderColor: selectedTemplate === t.id ? 'var(--accent)' : undefined,
                    background: selectedTemplate === t.id ? 'var(--accent-glow)' : undefined,
                  }}
                  onClick={() => setSelectedTemplate(t.id)}
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.99 }}
                >
                  <div style={{ fontWeight: 500, marginBottom: 8 }}>{t.filename}</div>
                  <div className="flex-gap">
                    <span className="tag tag-blue">~{t.page_estimate} 页</span>
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{t.content_length?.toLocaleString()} 字</span>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
          {selectedTemplate && (
            <motion.div style={{ marginTop: 24 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <button className="btn btn-primary" onClick={() => setStep(3)}>下一步</button>
            </motion.div>
          )}
        </motion.div>
      )}

      {/* Step 3 */}
      {step === 3 && (
        <motion.div key="s3" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}>
          <div className="card mb-24">
            <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>补充说明（可选）</h3>
            <textarea
              className="input"
              placeholder="例如：公司名称为XX科技有限公司，重点突出安全方案..."
              value={customInstructions}
              onChange={e => setCustomInstructions(e.target.value)}
              style={{ minHeight: 120 }}
            />
          </div>
          <div className="flex-gap">
            <button className="btn btn-secondary" onClick={() => setStep(2)}>上一步</button>
            <button className="btn btn-primary" onClick={startGenerate}>开始生成</button>
          </div>
        </motion.div>
      )}

      {/* Step 4 */}
      {step === 4 && (
        <motion.div key="s4" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}>
          {generating && <GeneratingOverlay round={genRound} />}

          {!generating && output && (
            <motion.div className="flex-between mb-16" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <span style={{ fontSize: 14, color: 'var(--success)', fontWeight: 500 }}>生成完成</span>
              <div className="flex-gap">
                <button className="btn btn-primary" onClick={exportWord}>导出 Word</button>
                <button className="btn btn-secondary" onClick={() => { setStep(1); setOutput(''); setTenderId(''); setSelectedTemplate(''); setCharCount(0) }}>新建</button>
              </div>
            </motion.div>
          )}

          <div ref={outputRef} className={`stream-output ${generating ? 'cursor-blink' : ''}`}>
            {output || '等待生成...'}
          </div>

          <motion.div
            style={{ marginTop: 12, display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-muted)' }}
            animate={{ opacity: charCount > 0 ? 1 : 0 }}
          >
            <span>约 {Math.ceil(charCount / 500)} 页</span>
            <span>{charCount.toLocaleString()} 字</span>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
        </>
      )}
    </motion.div>
  )
}
