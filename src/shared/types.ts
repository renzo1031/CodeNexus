
export type DirEntry = {
  name: string
  isDir: boolean
  size: number
  mtimeMs: number
}

export type ReadTextResult = {
  content: string
  truncated: boolean
  isBinary: boolean
}

export type RgMatch = {
  filePath: string
  line: number
  column: number
  text: string
}

export type EditorConfig = {
  id: string
  name: string
  path: string
  icon?: string
  isDefault?: boolean
}

export type GitStatus = {
  branch: string
  modified: number
  added: number
  deleted: number
  ahead: number
  behind: number
  isClean: boolean
  files?: GitFileStatus[]
}

export type GitFileStatus = {
  path: string
  status: 'modified' | 'new' | 'deleted' | 'renamed' | 'conflicted' | 'ignored'
  staged: boolean
}

export type GitCommit = {
  hash: string
  date: string
  message: string
  author_name: string
  author_email: string
}

export type LocalBranch = {
  name: string
  current: boolean
  commit: string
  label: string
}

export type Project = {
  id: string
  name: string
  rootPath: string
  createdAt: number
  lastOpenedAt: number
  gitStatus?: GitStatus
}

export type RemoteRepo = {
  id: number
  name: string
  full_name: string
  description: string | null
  html_url: string
  clone_url: string
  language: string | null
  stargazers_count: number
  updated_at: string
  private: boolean
  default_branch: string
  owner: {
    login: string
    avatar_url: string
  }
}

export type RemoteBranch = {
  name: string
  commit: {
    sha: string
  }
}

export type RemoteTag = {
  name: string
  commit: {
    sha: string
  }
}

export type Account = {
  id: string
  provider: 'github' | 'gitee'
  token: string
  user: {
    name: string
    avatar_url: string
  }
}

export type DownloadItem = {
  id: string
  name: string
  url: string
  status: 'pending' | 'downloading' | 'completed' | 'failed'
  progress: number
  total?: number
  transferred?: number
  error?: string
  path: string
  createdAt: number
}

export type TaskStatus = 'todo' | 'in_progress' | 'done'

export type Task = {
  id: string
  content: string
  status: TaskStatus
  projectId?: string
  createdAt: number
  updatedAt: number
}

