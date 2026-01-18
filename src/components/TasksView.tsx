import { useState, useEffect } from 'react'
import { Plus, CheckCircle2, Circle, Clock, Trash2, Edit2, X, Check, ListTodo } from 'lucide-react'
import { Task, TaskStatus } from '../shared/types'
import { cn } from '../lib/cn'

interface TasksViewProps {
  projectId?: string | null
}

export function TasksView({ projectId }: TasksViewProps) {
  const [tasks, setTasks] = useState<Task[]>([])
  const [newTaskContent, setNewTaskContent] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editContent, setEditContent] = useState('')

  useEffect(() => {
    loadTasks()
  }, [projectId])

  const loadTasks = async () => {
    const list = await window.api.tasks.list(projectId || undefined)
    const sorted = list.sort((a, b) => {
      const statusOrder = { todo: 0, in_progress: 1, done: 2 }
      if (statusOrder[a.status] !== statusOrder[b.status]) {
        return statusOrder[a.status] - statusOrder[b.status]
      }
      return b.createdAt - a.createdAt
    })
    setTasks(sorted)
  }

  const handleAdd = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!newTaskContent.trim()) return
    await window.api.tasks.add(newTaskContent, projectId || undefined)
    setNewTaskContent('')
    loadTasks()
  }

  const handleStatusClick = async (id: string, currentStatus: TaskStatus) => {
    const nextStatus: TaskStatus = 
      currentStatus === 'todo' ? 'in_progress' :
      currentStatus === 'in_progress' ? 'done' : 'todo'
    
    await window.api.tasks.update(id, { status: nextStatus })
    loadTasks()
  }

  const handleDelete = async (id: string) => {
    if (confirm('确定要删除这个任务吗？')) {
      await window.api.tasks.delete(id)
      loadTasks()
    }
  }

  const startEdit = (task: Task) => {
    setEditingId(task.id)
    setEditContent(task.content)
  }

  const saveEdit = async () => {
    if (editingId && editContent.trim()) {
      await window.api.tasks.update(editingId, { content: editContent })
      setEditingId(null)
      loadTasks()
    }
  }

  const cancelEdit = () => {
    setEditingId(null)
    setEditContent('')
  }

  const getStatusIcon = (status: TaskStatus) => {
    switch (status) {
      case 'todo': return <Circle className="h-4 w-4 text-slate-400" />
      case 'in_progress': return <Clock className="h-4 w-4 text-blue-500" />
      case 'done': return <CheckCircle2 className="h-4 w-4 text-green-500" />
    }
  }

  return (
    <div className="flex flex-col h-full bg-slate-50/50 dark:bg-slate-900/30">
      <div className="flex h-12 items-center px-4 border-b border-slate-200/50 dark:border-slate-800/50">
        <span className="text-xs font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">TASKS</span>
        <span className="ml-auto text-xs text-slate-400 bg-slate-200/50 dark:bg-slate-800/50 px-2 py-0.5 rounded-full">
          {tasks.filter(t => t.status !== 'done').length}
        </span>
      </div>

      <div className="p-3 border-b border-slate-200/50 dark:border-slate-800/50">
        <form onSubmit={handleAdd} className="relative">
          <input
            className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-3 pr-9 text-sm text-slate-700 shadow-sm outline-none transition-all placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-600 dark:focus:border-blue-500"
            placeholder="添加新任务..."
            value={newTaskContent}
            onChange={(e) => setNewTaskContent(e.target.value)}
          />
          <button
            type="submit"
            disabled={!newTaskContent.trim()}
            className="absolute right-1 top-1 h-7 w-7 flex items-center justify-center rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
          </button>
        </form>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-2">
        {tasks.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 gap-3 text-slate-400">
            <ListTodo className="h-8 w-8 opacity-20" />
            <p className="text-xs">暂无任务</p>
          </div>
        ) : (
          tasks.map(task => (
            <div 
              key={task.id}
              className={cn(
                "group relative flex flex-col gap-2 rounded-lg border border-slate-200 bg-white p-3 shadow-sm transition-all hover:border-blue-300 dark:border-slate-800 dark:bg-slate-800/50 dark:hover:border-slate-700",
                task.status === 'done' && "opacity-60 bg-slate-50 dark:bg-slate-900/50"
              )}
            >
              {editingId === task.id ? (
                <div className="flex flex-col gap-2">
                  <textarea
                    className="w-full rounded border border-slate-200 bg-slate-50 p-2 text-sm outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900"
                    rows={2}
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    autoFocus
                  />
                  <div className="flex justify-end gap-2">
                    <button onClick={cancelEdit} className="p-1 hover:bg-slate-100 rounded text-slate-500"><X className="h-4 w-4"/></button>
                    <button onClick={saveEdit} className="p-1 hover:bg-blue-100 rounded text-blue-500"><Check className="h-4 w-4"/></button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-start gap-3">
                    <button 
                      onClick={() => handleStatusClick(task.id, task.status)}
                      className="mt-0.5 flex-shrink-0 transition-transform active:scale-90"
                      title={`当前状态: ${task.status} (点击切换)`}
                    >
                      {getStatusIcon(task.status)}
                    </button>
                    <div 
                      className={cn(
                        "flex-1 text-sm text-slate-700 dark:text-slate-200 break-words",
                        task.status === 'done' && "line-through text-slate-400"
                      )}
                      onDoubleClick={() => startEdit(task)}
                    >
                      {task.content}
                    </div>
                  </div>
                  
                  <div className="flex items-center justify-between mt-1 pl-7 opacity-0 group-hover:opacity-100 transition-opacity">
                    <span className="text-[10px] text-slate-400">
                      {new Date(task.createdAt).toLocaleDateString()}
                    </span>
                    <div className="flex gap-1">
                      <button 
                        onClick={() => startEdit(task)}
                        className="p-1 text-slate-400 hover:text-blue-500 hover:bg-blue-50 rounded dark:hover:bg-blue-900/20"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button 
                        onClick={() => handleDelete(task.id)}
                        className="p-1 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded dark:hover:bg-red-900/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  )
}
