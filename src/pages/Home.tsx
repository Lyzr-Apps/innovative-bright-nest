import { useState, useRef, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Progress } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
import { callAIAgent } from '@/utils/aiAgent'
import type { NormalizedAgentResponse } from '@/utils/aiAgent'
import { cn } from '@/lib/utils'
import {
  Upload,
  Send,
  FileText,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  RotateCw,
  MessageSquare,
  Loader2,
  Search,
  X,
  FileCheck,
  Clock,
  CheckCircle,
  AlertCircle,
  BookOpen,
  Sparkles
} from 'lucide-react'

// Agent Configuration
const AGENT_ID = '6960ce47c57d451439d4a2f7'
const RAG_ID = '6960ce38ee18986913060c3f'
const RAG_API_URL = 'https://rag-prod.studio.lyzr.ai/v2/upload'
const LYZR_API_KEY = import.meta.env.VITE_LYZR_API_KEY || ''

// Types
interface UploadedDocument {
  id: string
  name: string
  size: number
  pageCount: number
  status: 'uploading' | 'indexing' | 'ready' | 'error'
  uploadProgress: number
  file?: File
}

interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
  response?: NormalizedAgentResponse
  isStreaming?: boolean
}

interface Citation {
  documentName: string
  page: number
  excerpt: string
}

// Utility Functions
function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes'
  const k = 1024
  const sizes = ['Bytes', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i]
}

function generateUserId(): string {
  let userId = localStorage.getItem('knowledge_search_user_id')
  if (!userId) {
    userId = `user-${Date.now()}-${Math.random().toString(36).substring(7)}`
    localStorage.setItem('knowledge_search_user_id', userId)
  }
  return userId
}

function generateSessionId(): string {
  return `session-${Date.now()}-${Math.random().toString(36).substring(7)}`
}

export default function Home() {
  // State
  const [documents, setDocuments] = useState<UploadedDocument[]>([])
  const [messages, setMessages] = useState<Message[]>([])
  const [inputValue, setInputValue] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const [userId] = useState(generateUserId())
  const [sessionId] = useState(generateSessionId())

  // Refs
  const fileInputRef = useRef<HTMLInputElement>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // File Upload Handler
  const handleFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return

    const validFiles = Array.from(files).filter(file => {
      if (file.type !== 'application/pdf') {
        alert(`${file.name} is not a PDF file`)
        return false
      }
      if (file.size > 50 * 1024 * 1024) {
        alert(`${file.name} exceeds 50MB limit`)
        return false
      }
      return true
    })

    if (validFiles.length === 0) return

    // Add files to documents list with uploading status
    const newDocs: UploadedDocument[] = validFiles.map(file => ({
      id: `${Date.now()}-${file.name}`,
      name: file.name,
      size: file.size,
      pageCount: 0,
      status: 'uploading',
      uploadProgress: 0,
      file
    }))

    setDocuments(prev => [...prev, ...newDocs])

    // Upload each file
    for (const doc of newDocs) {
      try {
        const formData = new FormData()
        formData.append('rag_id', RAG_ID)
        if (doc.file) {
          formData.append('files', doc.file)
        }

        // Simulate progress
        const progressInterval = setInterval(() => {
          setDocuments(prev => prev.map(d =>
            d.id === doc.id && d.uploadProgress < 90
              ? { ...d, uploadProgress: d.uploadProgress + 10 }
              : d
          ))
        }, 200)

        const response = await fetch(RAG_API_URL, {
          method: 'POST',
          headers: {
            'x-api-key': LYZR_API_KEY,
          },
          body: formData,
        })

        clearInterval(progressInterval)

        if (response.ok) {
          const result = await response.json()
          setDocuments(prev => prev.map(d =>
            d.id === doc.id
              ? {
                  ...d,
                  status: 'indexing',
                  uploadProgress: 100,
                  pageCount: result.page_count || 0
                }
              : d
          ))

          // Simulate indexing completion
          setTimeout(() => {
            setDocuments(prev => prev.map(d =>
              d.id === doc.id ? { ...d, status: 'ready' } : d
            ))
          }, 2000)
        } else {
          setDocuments(prev => prev.map(d =>
            d.id === doc.id ? { ...d, status: 'error', uploadProgress: 0 } : d
          ))
        }
      } catch (error) {
        setDocuments(prev => prev.map(d =>
          d.id === doc.id ? { ...d, status: 'error', uploadProgress: 0 } : d
        ))
      }
    }
  }

  // Drag and Drop Handlers
  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(true)
  }

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
    handleFileUpload(e.dataTransfer.files)
  }

  // Delete Document
  const handleDeleteDocument = (docId: string) => {
    setDocuments(prev => prev.filter(d => d.id !== docId))
  }

  // Send Query
  const handleSendQuery = async () => {
    if (!inputValue.trim() || isLoading) return

    const userMessage: Message = {
      id: `msg-${Date.now()}`,
      role: 'user',
      content: inputValue.trim(),
      timestamp: new Date()
    }

    setMessages(prev => [...prev, userMessage])
    setInputValue('')
    setIsLoading(true)

    // Add placeholder for assistant message
    const assistantMessageId = `msg-${Date.now()}-assistant`
    setMessages(prev => [...prev, {
      id: assistantMessageId,
      role: 'assistant',
      content: '',
      timestamp: new Date(),
      isStreaming: true
    }])

    try {
      const result = await callAIAgent(
        userMessage.content,
        AGENT_ID,
        { user_id: userId, session_id: sessionId }
      )

      if (result.success) {
        // Extract response text
        const responseText = result.response.result?.response ||
                            result.response.result?.text ||
                            result.response.message ||
                            'I received your query but could not generate a response.'

        setMessages(prev => prev.map(msg =>
          msg.id === assistantMessageId
            ? {
                ...msg,
                content: responseText,
                response: result.response,
                isStreaming: false
              }
            : msg
        ))
      } else {
        setMessages(prev => prev.map(msg =>
          msg.id === assistantMessageId
            ? {
                ...msg,
                content: `Error: ${result.error || 'Failed to get response'}`,
                isStreaming: false
              }
            : msg
        ))
      }
    } catch (error) {
      setMessages(prev => prev.map(msg =>
        msg.id === assistantMessageId
          ? {
              ...msg,
              content: 'Network error. Please try again.',
              isStreaming: false
            }
          : msg
      ))
    } finally {
      setIsLoading(false)
    }
  }

  // Handle Enter key
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSendQuery()
    }
  }

  // Copy message content
  const handleCopyMessage = (content: string) => {
    navigator.clipboard.writeText(content)
  }

  // Export conversation
  const handleExportConversation = () => {
    const exportData = messages.map(msg => ({
      role: msg.role,
      content: msg.content,
      timestamp: msg.timestamp.toISOString()
    }))
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `conversation-${Date.now()}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  // Clear chat
  const handleClearChat = () => {
    if (confirm('Clear all messages?')) {
      setMessages([])
    }
  }

  // New chat (clear and reset session)
  const handleNewChat = () => {
    if (confirm('Start a new chat? Current conversation will be cleared.')) {
      setMessages([])
      window.location.reload()
    }
  }

  return (
    <div className="h-screen flex bg-white">
      {/* Document Sidebar */}
      <div
        className={cn(
          'border-r border-gray-200 bg-gray-50 transition-all duration-300 flex flex-col',
          sidebarCollapsed ? 'w-0' : 'w-80'
        )}
      >
        {!sidebarCollapsed && (
          <div className="flex flex-col h-full">
            {/* Sidebar Header */}
            <div className="p-4 border-b border-gray-200 bg-white">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <BookOpen className="h-5 w-5 text-blue-700" />
                  <h2 className="font-semibold text-gray-900">Documents</h2>
                </div>
                <Badge variant="secondary" className="text-xs">
                  {documents.length}
                </Badge>
              </div>

              {/* Upload Dropzone */}
              <div
                onDragEnter={handleDragEnter}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={cn(
                  'border-2 border-dashed rounded-lg p-4 cursor-pointer transition-all',
                  isDragging
                    ? 'border-blue-700 bg-blue-50'
                    : 'border-gray-300 hover:border-blue-500 hover:bg-blue-50'
                )}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf"
                  multiple
                  className="hidden"
                  onChange={(e) => handleFileUpload(e.target.files)}
                />
                <div className="flex flex-col items-center text-center gap-2">
                  <Upload className="h-8 w-8 text-gray-400" />
                  <div className="text-sm">
                    <span className="text-blue-700 font-medium">Click to upload</span>
                    <span className="text-gray-500"> or drag and drop</span>
                  </div>
                  <p className="text-xs text-gray-500">PDF files, up to 50MB each</p>
                </div>
              </div>
            </div>

            {/* Documents List */}
            <ScrollArea className="flex-1 p-4">
              {documents.length === 0 ? (
                <div className="text-center py-8">
                  <FileText className="h-12 w-12 text-gray-300 mx-auto mb-3" />
                  <p className="text-sm text-gray-500">No documents uploaded</p>
                  <p className="text-xs text-gray-400 mt-1">Upload PDFs to get started</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {documents.map(doc => (
                    <Card key={doc.id} className="border border-gray-200">
                      <CardContent className="p-3">
                        <div className="flex items-start gap-3">
                          <FileText className="h-5 w-5 text-blue-700 flex-shrink-0 mt-1" />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-gray-900 truncate">
                              {doc.name}
                            </p>
                            <div className="flex items-center gap-2 mt-1">
                              <span className="text-xs text-gray-500">
                                {formatFileSize(doc.size)}
                              </span>
                              {doc.pageCount > 0 && (
                                <>
                                  <span className="text-xs text-gray-300">•</span>
                                  <span className="text-xs text-gray-500">
                                    {doc.pageCount} pages
                                  </span>
                                </>
                              )}
                            </div>

                            {/* Status Badge */}
                            <div className="mt-2">
                              {doc.status === 'uploading' && (
                                <>
                                  <Badge variant="secondary" className="text-xs mb-1">
                                    <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                                    Uploading
                                  </Badge>
                                  <Progress value={doc.uploadProgress} className="h-1" />
                                </>
                              )}
                              {doc.status === 'indexing' && (
                                <Badge variant="secondary" className="text-xs">
                                  <Clock className="h-3 w-3 mr-1" />
                                  Indexing
                                </Badge>
                              )}
                              {doc.status === 'ready' && (
                                <Badge className="text-xs bg-green-100 text-green-700 border-green-200">
                                  <CheckCircle className="h-3 w-3 mr-1" />
                                  Ready
                                </Badge>
                              )}
                              {doc.status === 'error' && (
                                <Badge variant="destructive" className="text-xs">
                                  <AlertCircle className="h-3 w-3 mr-1" />
                                  Error
                                </Badge>
                              )}
                            </div>
                          </div>

                          {/* Delete Button */}
                          <button
                            onClick={() => handleDeleteDocument(doc.id)}
                            className="text-gray-400 hover:text-red-600 transition-colors"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </ScrollArea>
          </div>
        )}
      </div>

      {/* Sidebar Toggle */}
      <button
        onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
        className="absolute top-4 left-0 z-10 bg-white border border-gray-200 rounded-r-md p-2 hover:bg-gray-50 transition-colors shadow-sm"
        style={{ left: sidebarCollapsed ? 0 : '320px' }}
      >
        {sidebarCollapsed ? (
          <ChevronRight className="h-4 w-4 text-gray-600" />
        ) : (
          <ChevronLeft className="h-4 w-4 text-gray-600" />
        )}
      </button>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col">
        {/* Header */}
        <div className="bg-white border-b border-gray-200 px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="bg-blue-700 rounded-lg p-2">
                <Sparkles className="h-5 w-5 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-semibold text-gray-900">Knowledge Search</h1>
                <p className="text-sm text-gray-500">Ask anything about your documents</p>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-2">
              {messages.length > 0 && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleExportConversation}
                    className="text-gray-700"
                  >
                    <Download className="h-4 w-4 mr-2" />
                    Export
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleClearChat}
                    className="text-gray-700"
                  >
                    <Trash2 className="h-4 w-4 mr-2" />
                    Clear
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleNewChat}
                    className="text-gray-700"
                  >
                    <MessageSquare className="h-4 w-4 mr-2" />
                    New Chat
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Messages Area */}
        <ScrollArea className="flex-1 p-6">
          {messages.length === 0 ? (
            <div className="h-full flex items-center justify-center">
              <div className="text-center max-w-md">
                <div className="bg-blue-50 rounded-full p-4 inline-block mb-4">
                  <Search className="h-12 w-12 text-blue-700" />
                </div>
                <h2 className="text-2xl font-semibold text-gray-900 mb-2">
                  {documents.length === 0
                    ? 'Upload Documents to Get Started'
                    : 'Ready to Search'}
                </h2>
                <p className="text-gray-500 mb-6">
                  {documents.length === 0
                    ? 'Upload PDF documents using the sidebar, then start asking questions about their content.'
                    : 'Ask questions about your uploaded documents and get accurate, citation-backed answers.'}
                </p>
                {documents.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-sm font-medium text-gray-700">Example queries:</p>
                    <div className="flex flex-wrap gap-2 justify-center">
                      {[
                        'What are the key findings?',
                        'Summarize the methodology section',
                        'What are the main conclusions?'
                      ].map((example, idx) => (
                        <button
                          key={idx}
                          onClick={() => setInputValue(example)}
                          className="text-sm px-3 py-1.5 bg-white border border-gray-200 rounded-full hover:border-blue-500 hover:text-blue-700 transition-colors"
                        >
                          {example}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-6 max-w-4xl mx-auto">
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={cn(
                    'flex gap-4',
                    message.role === 'user' ? 'justify-end' : 'justify-start'
                  )}
                >
                  {message.role === 'assistant' && (
                    <div className="bg-blue-700 rounded-lg p-2 h-8 w-8 flex items-center justify-center flex-shrink-0">
                      <Sparkles className="h-4 w-4 text-white" />
                    </div>
                  )}

                  <div
                    className={cn(
                      'rounded-lg px-4 py-3 max-w-2xl',
                      message.role === 'user'
                        ? 'bg-blue-700 text-white'
                        : 'bg-gray-100 text-gray-900'
                    )}
                  >
                    {message.isStreaming ? (
                      <div className="flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin text-gray-500" />
                        <span className="text-sm text-gray-500">Searching...</span>
                      </div>
                    ) : (
                      <>
                        <div className="prose prose-sm max-w-none">
                          <p className="whitespace-pre-wrap">{message.content}</p>
                        </div>

                        {/* Action Buttons for Assistant Messages */}
                        {message.role === 'assistant' && (
                          <div className="flex items-center gap-2 mt-3 pt-3 border-t border-gray-200">
                            <button
                              onClick={() => handleCopyMessage(message.content)}
                              className="text-xs text-gray-500 hover:text-gray-700 flex items-center gap-1"
                            >
                              <Copy className="h-3 w-3" />
                              Copy
                            </button>
                          </div>
                        )}

                        {/* Show suggestions if available */}
                        {message.response?.result?.suggestions && (
                          <div className="mt-3 pt-3 border-t border-gray-200">
                            <p className="text-xs font-medium text-gray-700 mb-2">
                              Follow-up suggestions:
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {message.response.result.suggestions.map((suggestion: string, idx: number) => (
                                <button
                                  key={idx}
                                  onClick={() => setInputValue(suggestion)}
                                  className="text-xs px-2 py-1 bg-white border border-gray-300 rounded-md hover:border-blue-500 hover:text-blue-700 transition-colors"
                                >
                                  {suggestion}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {message.role === 'user' && (
                    <div className="bg-blue-700 rounded-lg p-2 h-8 w-8 flex items-center justify-center flex-shrink-0">
                      <span className="text-white text-sm font-medium">You</span>
                    </div>
                  )}
                </div>
              ))}
              <div ref={messagesEndRef} />
            </div>
          )}
        </ScrollArea>

        {/* Search Input */}
        <div className="border-t border-gray-200 bg-white p-4">
          <div className="max-w-4xl mx-auto">
            <div className="flex gap-3 items-end">
              <div className="flex-1 relative">
                <Textarea
                  ref={textareaRef}
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Ask anything about your documents..."
                  className="resize-none pr-12 min-h-[56px] max-h-[200px] border-gray-300 focus:border-blue-500 focus:ring-blue-500"
                  rows={1}
                  disabled={isLoading || documents.length === 0}
                />
                {inputValue && (
                  <button
                    onClick={() => setInputValue('')}
                    className="absolute right-3 top-3 text-gray-400 hover:text-gray-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              <Button
                onClick={handleSendQuery}
                disabled={!inputValue.trim() || isLoading || documents.length === 0}
                className="bg-blue-700 hover:bg-blue-800 h-[56px] px-6"
              >
                {isLoading ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <>
                    <Send className="h-5 w-5 mr-2" />
                    Search
                  </>
                )}
              </Button>
            </div>
            <p className="text-xs text-gray-500 mt-2 text-center">
              Press Enter to send, Shift+Enter for new line
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
