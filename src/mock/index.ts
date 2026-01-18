import { Project, DirEntry, EditorConfig, ReadTextResult, RgMatch } from '../shared/types'

/* eslint-disable @typescript-eslint/no-unused-vars */
export function setupMockApi() {
  let projects: Project[] = [
    {
      id: '1',
      name: 'code-nexus',
      rootPath: '/home/user/code-nexus',
      createdAt: Date.now(),
      lastOpenedAt: Date.now(),
    },
    {
      id: '2',
      name: 'react-app',
      rootPath: '/home/user/projects/react-app',
      createdAt: Date.now() - 100000,
      lastOpenedAt: Date.now() - 50000,
    }
  ]

  let editors: EditorConfig[] = [
    { id: '1', name: 'VS Code', path: '/usr/bin/code', isDefault: true },
    { id: '2', name: 'Sublime Text', path: '/usr/bin/subl' }
  ]

  window.api = {
    projects: {
      list: async () => projects,
      add: async () => {
        const newProject: Project = {
          id: crypto.randomUUID(),
          name: 'new-project',
          rootPath: `/home/user/projects/new-project-${Date.now()}`,
          createdAt: Date.now(),
          lastOpenedAt: Date.now(),
        }
        projects = [newProject, ...projects]
        return newProject
      },
      remove: async (id) => {
        projects = projects.filter(p => p.id !== id)
        return true
      },
      openInExplorer: async () => true,
      openInTerminal: async () => true,
      openInVSCode: async () => true,
      openInEditor: async () => true,
      clone: async () => null,
      getGitStatus: async () => null,
    },
    git: {
      init: async () => true,
      getStatus: async () => null,
      add: async () => true,
      unstage: async () => true,
      commit: async () => true,
      getLog: async () => [],
      getBranches: async () => [],
      checkout: async () => true,
      createBranch: async () => true,
      deleteBranch: async () => true,
      push: async () => true,
      pull: async () => true,
    },
    downloads: {
      list: async () => [],
      clear: async () => {},
      onProgress: () => () => {},
    },
    tasks: {
      list: async () => [],
      add: async (content) => ({ 
        id: '1', 
        content, 
        status: 'todo', 
        createdAt: Date.now(), 
        updatedAt: Date.now() 
      }),
      update: async () => null,
      delete: async () => true,
    },
    settings: {
      getEditors: async () => editors,
      saveEditors: async (newEditors) => {
        editors = newEditors
        return true
      },
      autoDetectEditors: async () => [
        { id: '3', name: 'Detected Editor', path: '/usr/bin/detected', isDefault: false }
      ],
      getAppIcon: async () => undefined,
      getAccounts: async () => [],
      saveAccounts: async () => true,
    },
    remote: {
      listRepos: async () => [],
      verifyToken: async () => ({ name: 'Mock User', avatar_url: '' }),
      getBranches: async () => [],
      getTags: async () => [],
      getDir: async () => [],
      getFile: async () => ({ content: '', truncated: false, isBinary: false }),
      getReadme: async () => null,
      search: async () => [],
    },
    dialog: {
      selectFile: async () => '/usr/bin/fake-editor'
    },
    shell: {
      openExternal: async () => true,
    },
    fs: {
      listDir: async (_projectId, _relPath) => {
        return [
          { name: 'src', isDir: true, size: 0, mtimeMs: Date.now() },
          { name: 'package.json', isDir: false, size: 1024, mtimeMs: Date.now() },
          { name: 'README.md', isDir: false, size: 2048, mtimeMs: Date.now() },
        ] as DirEntry[]
      },
      readText: async (_projectId, _relPath, _maxBytes) => {
        return {
          content: '// Mock file content\nconsole.log("Hello World");',
          truncated: false,
          isBinary: false
        } as ReadTextResult
      }
    },
    search: {
      rg: async (_projectId, query, _maxResults) => {
        return [
          { filePath: 'src/App.tsx', line: 10, column: 5, text: `const ${query} = "test"` },
          { filePath: 'src/utils.ts', line: 20, column: 10, text: `function ${query}() {}` },
        ] as RgMatch[]
      }
    },
    windowControls: {
      minimize: () => console.log('minimize'),
      maximize: () => console.log('maximize'),
      close: () => console.log('close'),
    }
  }
}
