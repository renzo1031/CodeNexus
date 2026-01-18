import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeRaw from 'rehype-raw'
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { vscDarkPlus, vs } from 'react-syntax-highlighter/dist/esm/styles/prism'
import { RemoteRepo } from '../shared/types'
import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import 'github-markdown-css/github-markdown.css'
import '../lib/github-markdown-dark.css'

interface MarkdownViewerProps {
  content: string
  theme?: 'light' | 'dark'
  repo?: RemoteRepo
  branch?: string
}

function CodeBlock({ language, children, theme }: { language: string, children: string, theme: 'light' | 'dark' }) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(children)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (err) {
      console.error('Failed to copy text: ', err)
    }
  }

  return (
    <div className="relative group">
      <button
        onClick={handleCopy}
        className="absolute right-2 top-2 z-10 rounded-md p-1.5 text-slate-400 opacity-0 transition-colors hover:text-slate-600 group-hover:opacity-100 dark:hover:text-slate-300"
        title="Copy code"
      >
        {copied ? <Check className="h-3.5 w-3.5 text-green-400" /> : <Copy className="h-3.5 w-3.5" />}
      </button>
      <SyntaxHighlighter
        PreTag="div"
        children={children}
        language={language}
        style={theme === 'dark' ? vscDarkPlus : vs}
        customStyle={{ margin: 0, borderRadius: '0.5rem', fontSize: '0.875rem' }}
      />
    </div>
  )
}

export function MarkdownViewer({ content, theme = 'light', repo, branch }: MarkdownViewerProps) {
  const transformImageUri = (src: string) => {
    if (!repo || /^https?:\/\//i.test(src)) {
      return src
    }

    // Handle relative paths
    const cleanPath = src.replace(/^\.\//, '').replace(/^\//, '')
    const targetBranch = branch || repo.default_branch
    
    if (repo.html_url.includes('github.com')) {
      return `https://raw.githubusercontent.com/${repo.full_name}/${targetBranch}/${cleanPath}`
    } else if (repo.html_url.includes('gitee.com')) {
      return `https://gitee.com/${repo.full_name}/raw/${targetBranch}/${cleanPath}`
    }

    return src
  }

  return (
    <div className={`markdown-body ${theme === 'dark' ? 'markdown-body-dark' : ''}`} style={{ backgroundColor: 'transparent' }}>
      <Markdown 
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeRaw]}
        urlTransform={transformImageUri}
        components={{
          code(props) {
            const { children, className, node, ...rest } = props
            const match = /language-(\w+)/.exec(className || '')
            return match ? (
              <CodeBlock language={match[1]} theme={theme}>
                {String(children).replace(/\n$/, '')}
              </CodeBlock>
            ) : (
              <code {...rest} className={className}>
                {children}
              </code>
            )
          },
          a(props) {
            const { href, children, ...rest } = props
            return (
              <a
                {...rest}
                href={href}
                onClick={(e) => {
                  if (href) {
                    e.preventDefault()
                    window.api.shell.openExternal(href)
                  }
                }}
              >
                {children}
              </a>
            )
          }
        }}
      >
        {content}
      </Markdown>
    </div>
  )
}
