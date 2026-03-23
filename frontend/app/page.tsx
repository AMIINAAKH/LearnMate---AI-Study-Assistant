'use client'

import { useState, useRef, useEffect } from 'react'
import { useDropzone } from 'react-dropzone'
import ReactMarkdown from 'react-markdown'
import { Upload, Send, BookOpen, FileQuestion, AlignLeft, Trash2, Settings, CheckCircle, Loader2, FileText } from 'lucide-react'
import { uploadPDFs, sendChat, generateQuiz, generateSummary, resetVectorstore } from '@/lib/api'
import clsx from 'clsx'

type Message = { role: 'user' | 'assistant'; content: string; sources?: string[] }
type Tab = 'chat' | 'quiz' | 'summary'
type Lang = 'fr' | 'ar' | 'en'
type QuizQuestion = {
  question: string
  options: { label: string; text: string }[]
  answer: string
}

function parseQuiz(raw: string): QuizQuestion[] {
  const questions: QuizQuestion[] = []
  const blocks = raw.split(/---|\n(?=Q\d+\.)/).filter(b => b.trim())
  for (const block of blocks) {
    const qMatch = block.match(/Q\d+\.\s*(.+?)(?=\n[A-D]\))/s)
    if (!qMatch) continue
    const question = qMatch[1].trim()
    const options: { label: string; text: string }[] = []
    const optMatches = block.matchAll(/([A-D])\)\s*(.+?)(?=\n[A-D]\)|\nRéponse|$)/gs)
    for (const m of optMatches) {
      options.push({ label: m[1], text: m[2].trim() })
    }
    const answerMatch = block.match(/Réponse\s*:\s*([A-D])/)
    if (question && options.length >= 2 && answerMatch) {
      questions.push({ question, options, answer: answerMatch[1] })
    }
  }
  return questions
}

function QuizPlayer({ questions, onReset }: { questions: QuizQuestion[]; onReset: () => void }) {
  const [current, setCurrent] = useState(0)
  const [selected, setSelected] = useState<string | null>(null)
  const [score, setScore] = useState(0)
  const [finished, setFinished] = useState(false)
  const [answers, setAnswers] = useState<(string | null)[]>(Array(questions.length).fill(null))

  const q = questions[current]

  const handleSelect = (label: string) => {
    if (selected) return
    setSelected(label)
    const newAnswers = [...answers]
    newAnswers[current] = label
    setAnswers(newAnswers)
    if (label === q.answer) setScore(s => s + 1)
  }

  const next = () => {
    if (current + 1 >= questions.length) {
      setFinished(true)
    } else {
      setCurrent(c => c + 1)
      setSelected(null)
    }
  }

  if (finished) {
    return (
      <div className="bg-gray-800 rounded-2xl p-6 text-center space-y-4">
        <div className="text-4xl">{score === questions.length ? '🏆' : score >= questions.length / 2 ? '👍' : '📚'}</div>
        <div className="text-2xl font-bold">{score} / {questions.length}</div>
        <p className="text-gray-400 text-sm">
          {score === questions.length ? 'Parfait !' : score >= questions.length / 2 ? 'Bon travail !' : 'Continue à réviser !'}
        </p>
        <div className="space-y-3 text-left mt-4">
          {questions.map((q, i) => (
            <div key={i} className={`rounded-xl p-3 text-sm ${answers[i] === q.answer ? 'bg-green-900/30 border border-green-700' : 'bg-red-900/30 border border-red-700'}`}>
              <p className="font-medium mb-1">{q.question}</p>
              <p className="text-xs">Ta réponse : <span className={answers[i] === q.answer ? 'text-green-400' : 'text-red-400'}>{answers[i]})</span> · Bonne réponse : <span className="text-green-400">{q.answer})</span></p>
            </div>
          ))}
        </div>
        <button onClick={onReset} className="bg-indigo-600 hover:bg-indigo-500 rounded-xl px-6 py-2 text-sm font-medium transition-all">
          Nouveau QCM
        </button>
      </div>
    )
  }

  return (
    <div className="bg-gray-800 rounded-2xl p-6 space-y-4">
      <div className="flex justify-between items-center text-xs text-gray-500">
        <span>Question {current + 1} / {questions.length}</span>
        <span>Score : {score}</span>
      </div>
      <div className="w-full bg-gray-700 rounded-full h-1">
        <div className="bg-indigo-500 h-1 rounded-full transition-all" style={{ width: `${((current + 1) / questions.length) * 100}%` }}/>
      </div>
      <p className="text-base font-medium">{q.question}</p>
      <div className="space-y-2">
        {q.options.map(opt => {
          let style = 'bg-gray-700 hover:bg-gray-600 border-gray-600'
          if (selected) {
            if (opt.label === q.answer) style = 'bg-green-900/50 border-green-500 text-green-300'
            else if (opt.label === selected) style = 'bg-red-900/50 border-red-500 text-red-300'
            else style = 'bg-gray-700 border-gray-600 opacity-50'
          }
          return (
            <button key={opt.label} onClick={() => handleSelect(opt.label)}
              className={`w-full text-left px-4 py-3 rounded-xl border text-sm transition-all ${style}`}>
              <span className="font-bold mr-2">{opt.label})</span>{opt.text}
            </button>
          )
        })}
      </div>
      {selected && (
        <div className={`text-sm font-medium ${selected === q.answer ? 'text-green-400' : 'text-red-400'}`}>
          {selected === q.answer ? '✅ Bonne réponse !' : `❌ La bonne réponse était ${q.answer}) ${q.options.find(o => o.label === q.answer)?.text}`}
        </div>
      )}
      {selected && (
        <button onClick={next} className="w-full bg-indigo-600 hover:bg-indigo-500 rounded-xl py-3 text-sm font-medium transition-all">
          {current + 1 >= questions.length ? 'Voir les résultats' : 'Question suivante →'}
        </button>
      )}
    </div>
  )
}
export default function Home() {
  const [tab, setTab] = useState<Tab>('chat')
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [apiKey, setApiKey] = useState('')
  const [language, setLanguage] = useState<Lang>('fr')
  const [uploadedFiles, setUploadedFiles] = useState<string[]>([])
  const [uploading, setUploading] = useState(false)
  const [quizTopic, setQuizTopic] = useState('')
  const [quizResult, setQuizResult] = useState('')
  const [summaryTopic, setSummaryTopic] = useState('')
  const [summaryResult, setSummaryResult] = useState('')
  const [nQuestions, setNQuestions] = useState(5)
  const bottomRef = useRef<HTMLDivElement>(null)
  const [parsedQuiz, setParsedQuiz] = useState<QuizQuestion[]>([])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: { 'application/pdf': ['.pdf'] },
    onDrop: async (files) => {
      if (!files.length) return
      setUploading(true)
      try {
        const res = await uploadPDFs(files)
        setUploadedFiles(prev => [...prev, ...res.files])
      } catch (e: any) {
        alert('Erreur upload : ' + (e.response?.data?.detail || e.message))
      } finally {
        setUploading(false)
      }
    }
  })

  const sendMessage = async () => {
    if (!input.trim() || loading) return
    if (!apiKey) { alert('Entre ta clé API Groq dans la configuration'); return }
    if (!uploadedFiles.length) { alert('Upload des cours PDF d\'abord'); return }

    const question = input.trim()
    setInput('')
    setMessages(prev => [...prev, { role: 'user', content: question }])
    setLoading(true)

    try {
      const res = await sendChat(question, apiKey, language)
      setMessages(prev => [...prev, { role: 'assistant', content: res.answer, sources: res.sources }])
    } catch (e: any) {
      setMessages(prev => [...prev, { role: 'assistant', content: '❌ Erreur : ' + (e.response?.data?.detail || e.message) }])
    } finally {
      setLoading(false)
    }
  }

const handleQuiz = async () => {
  if (!quizTopic.trim() || !apiKey) return
  setLoading(true)
  setParsedQuiz([])
  try {
    const res = await generateQuiz(quizTopic, nQuestions, apiKey)
    const questions = parseQuiz(res.quiz)
    setParsedQuiz(questions)
  } catch (e: any) {
    alert('Erreur : ' + (e.response?.data?.detail || e.message))
  } finally {
    setLoading(false)
  }
}

  const handleSummary = async () => {
    if (!summaryTopic.trim() || !apiKey) return
    setLoading(true)
    setSummaryResult('')
    try {
      const res = await generateSummary(summaryTopic, apiKey)
      setSummaryResult(res.summary)
    } catch (e: any) {
      setSummaryResult('❌ Erreur : ' + (e.response?.data?.detail || e.message))
    } finally {
      setLoading(false)
    }
  }

  const handleReset = async () => {
    if (!confirm('Supprimer tous les cours indexés ?')) return
    await resetVectorstore()
    setUploadedFiles([])
    setMessages([])
  }

  const langLabels = { fr: '🇫🇷 FR', ar: '🇹🇳 AR', en: '🇬🇧 EN' }
  const placeholder = { fr: 'Pose ta question sur tes cours...', ar: 'اطرح سؤالك...', en: 'Ask about your courses...' }

  return (
    <div className="flex h-screen bg-gray-950 text-gray-100 overflow-hidden">

      {/* Sidebar */}
      <aside className="w-72 bg-gray-900 border-r border-gray-800 flex flex-col p-4 gap-4 shrink-0">
        <div>
            <h1 className="text-lg font-bold bg-gradient-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent">
              📚 LearnMate
            </h1>
            <p className="text-xs text-gray-500 mt-0.5">AI Study Assistant</p>
        </div>

        {/* API Key */}
        <div className="space-y-1">
          <label className="text-xs text-gray-400 flex items-center gap-1"><Settings size={12}/> Clé API Groq</label>
          <input
            type="password"
            value={apiKey}
            onChange={e => setApiKey(e.target.value)}
            placeholder="gsk_..."
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-indigo-500 placeholder-gray-600"
          />
        </div>

        {/* Language */}
        <div className="space-y-1">
          <label className="text-xs text-gray-400">Langue de réponse</label>
          <div className="flex gap-1">
            {(['fr', 'ar', 'en'] as Lang[]).map(l => (
              <button key={l} onClick={() => setLanguage(l)}
                className={clsx('flex-1 py-1.5 rounded-lg text-xs font-medium transition-all',
                  language === l ? 'bg-indigo-600 text-white' : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
                )}>
                {langLabels[l]}
              </button>
            ))}
          </div>
        </div>

        {/* Upload */}
        <div className="space-y-2">
          <label className="text-xs text-gray-400 flex items-center gap-1"><Upload size={12}/> Cours PDF</label>
          <div {...getRootProps()} className={clsx(
            'border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition-all',
            isDragActive ? 'border-indigo-500 bg-indigo-500/10' : 'border-gray-700 hover:border-gray-500'
          )}>
            <input {...getInputProps()} />
            {uploading ? (
              <div className="flex items-center justify-center gap-2 text-indigo-400">
                <Loader2 size={16} className="animate-spin"/> Indexation...
              </div>
            ) : (
              <p className="text-xs text-gray-500">
                {isDragActive ? 'Dépose ici...' : 'Glisse des PDFs ou clique'}
              </p>
            )}
          </div>

          {uploadedFiles.length > 0 && (
            <div className="space-y-1 max-h-40 overflow-y-auto scrollbar-thin">
              {uploadedFiles.map((f, i) => (
                <div key={i} className="flex items-center gap-2 bg-gray-800 rounded-lg px-2 py-1.5">
                  <CheckCircle size={12} className="text-green-400 shrink-0"/>
                  <span className="text-xs text-gray-300 truncate">{f}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex-1"/>

        <button onClick={handleReset}
          className="flex items-center gap-2 text-xs text-red-400 hover:text-red-300 transition-colors">
          <Trash2 size={14}/> Réinitialiser la base
        </button>
      </aside>

      {/* Main */}
      <main className="flex-1 flex flex-col overflow-hidden">

        {/* Tabs */}
        <div className="border-b border-gray-800 px-6 pt-4">
          <div className="flex gap-1">
            {[
              { id: 'chat', icon: <BookOpen size={15}/>, label: 'Chat' },
              { id: 'quiz', icon: <FileQuestion size={15}/>, label: 'QCM' },
              { id: 'summary', icon: <AlignLeft size={15}/>, label: 'Résumé' },
            ].map(t => (
              <button key={t.id} onClick={() => setTab(t.id as Tab)}
                className={clsx(
                  'flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-t-lg transition-all border-b-2',
                  tab === t.id
                    ? 'border-indigo-500 text-indigo-400 bg-indigo-500/5'
                    : 'border-transparent text-gray-500 hover:text-gray-300'
                )}>
                {t.icon}{t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Chat Tab */}
        {tab === 'chat' && (
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="flex-1 overflow-y-auto scrollbar-thin p-6 space-y-4">
              {messages.length === 0 && (
                <div className="flex items-center justify-center h-full">
                  <div className="text-center space-y-3">
                    <div className="text-5xl">📚</div>
                    <p className="text-gray-400 text-sm">Upload des cours PDF et commence à poser des questions</p>
                  </div>
                </div>
              )}
              {messages.map((msg, i) => (
                <div key={i} className={clsx('flex', msg.role === 'user' ? 'justify-end' : 'justify-start')}>
                  <div className={clsx('max-w-2xl rounded-2xl px-4 py-3 text-sm',
                    msg.role === 'user'
                      ? 'bg-indigo-600 text-white rounded-br-sm'
                      : 'bg-gray-800 text-gray-100 rounded-bl-sm'
                  )}>
                    <ReactMarkdown>{msg.content}</ReactMarkdown>
                    {msg.sources && msg.sources.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-gray-700 flex flex-wrap gap-1">
                        {msg.sources.map((s, j) => (
                          <span key={j} className="flex items-center gap-1 bg-gray-700 rounded-md px-2 py-0.5 text-xs text-gray-300">
                            <FileText size={10}/>{s}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {loading && (
                <div className="flex justify-start">
                  <div className="bg-gray-800 rounded-2xl rounded-bl-sm px-4 py-3">
                    <Loader2 size={16} className="animate-spin text-indigo-400"/>
                  </div>
                </div>
              )}
              <div ref={bottomRef}/>
            </div>

            <div className="border-t border-gray-800 p-4">
              <div className="flex gap-3 max-w-4xl mx-auto">
                <input
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && !e.shiftKey && sendMessage()}
                  placeholder={placeholder[language]}
                  className="flex-1 bg-gray-800 border border-gray-700 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-indigo-500 placeholder-gray-600"
                />
                <button onClick={sendMessage} disabled={loading || !input.trim()}
                  className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed rounded-xl px-4 transition-all">
                  <Send size={18}/>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Quiz Tab */}
        {tab === 'quiz' && (
          <div className="flex-1 overflow-y-auto scrollbar-thin p-6 max-w-3xl mx-auto w-full space-y-4">
            <h2 className="text-lg font-semibold">Générer un QCM interactif</h2>
            <div className="flex gap-3">
              <input value={quizTopic} onChange={e => setQuizTopic(e.target.value)}
                placeholder="ex: thermodynamique, filtrage d'image..."
                className="flex-1 bg-gray-800 border border-gray-700 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-indigo-500 placeholder-gray-600"
              />
              <select value={nQuestions} onChange={e => setNQuestions(+e.target.value)}
                className="bg-gray-800 border border-gray-700 rounded-xl px-3 py-3 text-sm focus:outline-none focus:border-indigo-500">
                {[3, 5, 10].map(n => <option key={n} value={n}>{n} questions</option>)}
              </select>
              <button onClick={handleQuiz} disabled={loading || !quizTopic.trim()}
                className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 rounded-xl px-5 py-3 text-sm font-medium transition-all">
                {loading ? <Loader2 size={16} className="animate-spin"/> : 'Générer'}
              </button>
            </div>
            {parsedQuiz.length > 0 && (
              <QuizPlayer questions={parsedQuiz} onReset={() => setParsedQuiz([])} />
            )}
          </div>
        )}

        {/* Summary Tab */}
        {tab === 'summary' && (
          <div className="flex-1 overflow-y-auto scrollbar-thin p-6 max-w-3xl mx-auto w-full space-y-4">
            <h2 className="text-lg font-semibold">Résumé en 5 points clés</h2>
            <div className="flex gap-3">
              <input value={summaryTopic} onChange={e => setSummaryTopic(e.target.value)}
                placeholder="ex: loi de Faraday, programmation orientée objet..."
                className="flex-1 bg-gray-800 border border-gray-700 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-indigo-500 placeholder-gray-600"
              />
              <button onClick={handleSummary} disabled={loading || !summaryTopic.trim()}
                className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 rounded-xl px-5 py-3 text-sm font-medium transition-all">
                {loading ? <Loader2 size={16} className="animate-spin"/> : 'Résumer'}
              </button>
            </div>
            {summaryResult && (
              <div className="bg-gray-800 rounded-2xl p-5 text-sm">
                <ReactMarkdown>{summaryResult}</ReactMarkdown>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  )
}
