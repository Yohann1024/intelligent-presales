import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'

export default function Settings() {
  const [apiKey, setApiKey] = useState('')
  const [apiUrl, setApiUrl] = useState('https://api.deepseek.com/v1')
  const [model, setModel] = useState('deepseek-chat')
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    setApiKey(localStorage.getItem('ai_api_key') || '')
    setApiUrl(localStorage.getItem('ai_api_url') || 'https://api.deepseek.com/v1')
    setModel(localStorage.getItem('ai_model') || 'deepseek-chat')
  }, [])

  const save = () => {
    localStorage.setItem('ai_api_key', apiKey)
    localStorage.setItem('ai_api_url', apiUrl)
    localStorage.setItem('ai_model', model)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  const presets = [
    { name: 'DeepSeek', url: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
    { name: '通义千问', url: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus' },
    { name: 'Moonshot', url: 'https://api.moonshot.cn/v1', model: 'moonshot-v1-auto' },
    { name: 'GLM', url: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4-flash' },
  ]

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="page-header">
        <h1 className="page-title">设置</h1>
        <p className="page-subtitle">配置 AI 模型参数</p>
      </div>

      <div className="card" style={{ maxWidth: 600 }}>
        <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 24 }}>AI 模型配置</h3>

        <div style={{ marginBottom: 20 }}>
          <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 8 }}>快速选择</div>
          <div className="flex-gap" style={{ flexWrap: 'wrap' }}>
            {presets.map(p => (
              <button
                key={p.name}
                className={`btn ${apiUrl === p.url ? 'btn-primary' : 'btn-secondary'}`}
                style={{ padding: '6px 14px', fontSize: 13 }}
                onClick={() => { setApiUrl(p.url); setModel(p.model) }}
              >
                {p.name}
              </button>
            ))}
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">API URL</label>
          <input className="input" value={apiUrl} onChange={e => setApiUrl(e.target.value)} placeholder="https://api.deepseek.com/v1" />
        </div>

        <div className="form-group">
          <label className="form-label">API Key</label>
          <input className="input" type="password" value={apiKey} onChange={e => setApiKey(e.target.value)} placeholder="sk-..." />
        </div>

        <div className="form-group">
          <label className="form-label">Model</label>
          <input className="input" value={model} onChange={e => setModel(e.target.value)} placeholder="deepseek-chat" />
        </div>

        <div className="flex-gap" style={{ marginTop: 24 }}>
          <button className="btn btn-primary" onClick={save}>
            {saved ? '已保存' : '保存设置'}
          </button>
        </div>
      </div>
    </motion.div>
  )
}
