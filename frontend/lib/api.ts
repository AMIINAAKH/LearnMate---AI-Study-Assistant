import axios from 'axios'

const API = axios.create({ baseURL: 'http://localhost:8000' })

export async function uploadPDFs(files: File[]) {
  const form = new FormData()
  files.forEach(f => form.append('files', f))
  const { data } = await API.post('/upload', form)
  return data
}

export async function sendChat(question: string, apiKey: string, language: string) {
  const { data } = await API.post('/chat', { question, api_key: apiKey, language })
  return data
}

export async function generateQuiz(topic: string, nQuestions: number, apiKey: string) {
  const { data } = await API.post('/quiz', { topic, n_questions: nQuestions, api_key: apiKey })
  return data
}

export async function generateSummary(topic: string, apiKey: string) {
  const { data } = await API.post('/summary', { topic, api_key: apiKey })
  return data
}

export async function checkHealth() {
  const { data } = await API.get('/health')
  return data
}

export async function resetVectorstore() {
  const { data } = await API.delete('/reset')
  return data
}
