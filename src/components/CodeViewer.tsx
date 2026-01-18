import { FileText, Copy, Check, Eye, Code } from 'lucide-react'
import { memo, useMemo, useState, useEffect } from 'react'
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { vscDarkPlus, vs } from 'react-syntax-highlighter/dist/esm/styles/prism'
import { MarkdownViewer } from './MarkdownViewer'
import type { RemoteRepo } from '../shared/types'

type Props = {
  content: string
  fileName?: string
  isBinary?: boolean
  wordWrap?: boolean
  theme?: 'light' | 'dark'
  repo?: RemoteRepo
  branch?: string
}

function getLanguage(fileName: string) {
  const ext = fileName.split('.').pop()?.toLowerCase()
  switch (ext) {
    case 'ts': case 'tsx': return 'typescript'
    case 'js': case 'jsx': case 'mjs': case 'cjs': return 'javascript'
    case 'html': return 'html'
    case 'css': return 'css'
    case 'scss': return 'scss'
    case 'less': return 'less'
    case 'json': return 'json'
    case 'md': return 'markdown'
    case 'py': return 'python'
    case 'rs': return 'rust'
    case 'go': return 'go'
    case 'c': case 'h': return 'c'
    case 'cpp': case 'hpp': case 'cc': return 'cpp'
    case 'java': return 'java'
    case 'sh': case 'bash': return 'bash'
    case 'yaml': case 'yml': return 'yaml'
    case 'xml': return 'xml'
    case 'sql': return 'sql'
    case 'toml': return 'toml'
    case 'ini': return 'ini'
    case 'dockerfile': return 'dockerfile'
    default: return 'text'
  }
}

export const CodeViewer = memo(function CodeViewer({ content, fileName = '', isBinary, wordWrap = false, theme = 'light', repo, branch }: Props) {
  const language = useMemo(() => getLanguage(fileName), [fileName])
  const isMarkdown = language === 'markdown'
  const [copied, setCopied] = useState(false)
  const [viewMode, setViewMode] = useState<'preview' | 'code'>('code')

  useEffect(() => {
    if (isMarkdown) {
      setViewMode('preview')
    } else {
      setViewMode('code')
    }
  }, [fileName, isMarkdown])

  if (isBinary) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 text-slate-400 bg-slate-50/50 dark:bg-slate-900/50">
        <div className="rounded-full bg-slate-100 p-6 dark:bg-slate-800">
          <FileText className="h-10 w-10 opacity-20" />
        </div>
        <p className="text-sm">二进制文件不支持预览</p>
      </div>
    )
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (err) {
      console.error('Failed to copy text: ', err)
    }
  }

  const style = theme === 'dark' ? vscDarkPlus : vs

  return (
    <div className="relative h-full w-full">
      <div className="absolute right-4 top-4 z-10 flex gap-2">
        {isMarkdown && (
          <button
            onClick={() => setViewMode(prev => prev === 'preview' ? 'code' : 'preview')}
            className="rounded-md border border-slate-200 bg-white/80 p-2 text-slate-500 backdrop-blur-sm transition-all hover:bg-slate-100 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            title={viewMode === 'preview' ? "View Source" : "View Preview"}
          >
            {viewMode === 'preview' ? <Code className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        )}
        <button
          onClick={handleCopy}
          className="rounded-md border border-slate-200 bg-white/80 p-2 text-slate-500 backdrop-blur-sm transition-all hover:bg-slate-100 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          title="Copy content"
        >
          {copied ? <Check className="h-4 w-4 text-green-500" /> : <Copy className="h-4 w-4" />}
        </button>
      </div>
      <div className="h-full w-full bg-white dark:bg-slate-950 text-[13px] font-mono overflow-auto custom-scrollbar">
        {viewMode === 'preview' && isMarkdown ? (
          <div className="p-8">
            <MarkdownViewer content={content} theme={theme} repo={repo} branch={branch} />
          </div>
        ) : (
          <SyntaxHighlighter
            language={language}
            style={style}
            showLineNumbers={true}
            wrapLines={true}
            wrapLongLines={wordWrap}
            customStyle={{
              margin: 0,
              padding: '1rem',
              backgroundColor: 'transparent',
              fontSize: '13px',
              lineHeight: '1.5',
              height: '100%',
            }}
            lineNumberStyle={{
              minWidth: '3em',
              paddingRight: '1em',
              color: theme === 'dark' ? '#475569' : '#94a3b8',
              textAlign: 'right',
              userSelect: 'none',
            }}
          >
            {content}
          </SyntaxHighlighter>
        )}
      </div>
    </div>
  )
})
