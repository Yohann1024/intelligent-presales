import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useDropzone } from 'react-dropzone'
import { useToast } from '../Toast'

const API = 'http://localhost:8000/api'

function UploadOverlay({ file }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      style={{
        position: 'fixed', inset: 0, zIndex: 100,
        background: 'rgba(0,0,0,0.7)',
        backdropFilter: 'blur(8px)',
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
        gap: 24,
      }}
    >
      <motion.div
        animate={{ rotate: 360 }}
        transition={{ repeat: Infinity, duration: 2, ease: 'linear' }}
        style={{
          width: 64, height: 64, borderRadius: '50%',
          border: '3px solid var(--border)',
          borderTopColor: 'var(--accent)',
        }}
      />
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        style={{ textAlign: 'center' }}
      >
        <div style={{ fontSize: 18, fontWeight: 600, marginBottom: 8 }}>
          正在解析模板
        </div>
        <div style={{ fontSize: 14, color: 'var(--text-secondary)' }}>{file}</div>
        <motion.div
          style={{ marginTop: 16, height: 2, background: 'var(--bg-elevated)', borderRadius: 1, width: 200 }}
        >
          <motion.div
            initial={{ width: '0%' }}
            animate={{ width: '100%' }}
            transition={{ duration: 8, ease: 'linear' }}
            style={{ height: '100%', background: 'var(--gradient-brand)', borderRadius: 1 }}
          />
        </motion.div>
      </motion.div>
    </motion.div>
  )
}

export default function Templates() {
  const [templates, setTemplates] = useState([])
  const [uploading, setUploading] = useState(false)
  const [uploadingFile, setUploadingFile] = useState('')
  const toast = useToast()

  const load = () => fetch(`${API}/templates/`).then(r => r.json()).then(setTemplates).catch(() => {})
  useEffect(() => { load() }, [])

  const onDrop = useCallback(async (files) => {
    for (const file of files) {
      setUploading(true)
      setUploadingFile(file.name)
      const form = new FormData()
      form.append('file', file)
      try {
        await fetch(`${API}/upload/template`, { method: 'POST', body: form })
        toast.success(`${file.name} 已成功入库`)
      } catch {
        toast.error(`${file.name} 上传失败`)
      }
    }
    setUploading(false)
    setUploadingFile('')
    load()
  }, [toast])

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'application/pdf': ['.pdf'], 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'] }
  })

  const deleteTemplate = async (id, name) => {
    await fetch(`${API}/templates/${id}`, { method: 'DELETE' })
    toast.info(`${name} 已删除`)
    load()
  }

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <AnimatePresence>
        {uploading && <UploadOverlay file={uploadingFile} />}
      </AnimatePresence>

      <div className="page-header">
        <h1 className="page-title">模板库</h1>
        <p className="page-subtitle">上传历史中标书作为模板，AI 基于模板改写生成新标书</p>
      </div>

      <div {...getRootProps()} className={`dropzone ${isDragActive ? 'active' : ''}`} style={{ marginBottom: 32 }}>
        <input {...getInputProps()} />
        <div className="dropzone-icon"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" style={{opacity:0.5}}><path d="M4 4h16v16H4z M4 9h16 M9 4v16" /></svg></div>
        <div className="dropzone-text">拖拽历史中标书到此处，或点击上传</div>
        <div className="dropzone-hint">支持 .docx .pdf 格式</div>
      </div>

      {templates.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon"><svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" style={{opacity:0.3}}><path d="M4 4h16v16H4z M4 9h16 M9 4v16" /></svg></div>
          <div className="empty-text">暂无模板，上传历史中标书开始使用</div>
        </div>
      ) : (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>文件名</th>
                <th>预估页数</th>
                <th>字数</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <AnimatePresence>
              {templates.map((t, i) => (
                <motion.tr key={t.id}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 20 }}
                  transition={{ delay: i * 0.06, duration: 0.3 }}
                >
                  <td style={{ fontWeight: 500 }}>{t.filename}</td>
                  <td><span className="tag tag-blue">~{t.page_estimate} 页</span></td>
                  <td style={{ color: 'var(--text-secondary)' }}>{t.content_length?.toLocaleString()} 字</td>
                  <td>
                    <button className="btn btn-danger" style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => deleteTemplate(t.id, t.filename)}>删除</button>
                  </td>
                </motion.tr>
              ))}
              </AnimatePresence>
            </tbody>
          </table>
        </div>
      )}
    </motion.div>
  )
}
