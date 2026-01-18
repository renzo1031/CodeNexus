import { Minus, Square, X } from 'lucide-react'

export function TitleBar() {
  return (
    <div className="flex h-8 w-full select-none items-center justify-between bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 app-drag-region">
      {/* Left: App Title / Icon */}
      <div className="flex items-center gap-3 px-4">
        <div className="flex h-5 w-5 items-center justify-center rounded bg-blue-600 text-[10px] font-bold text-white shadow-sm">
          CN
        </div>
        <span className="text-xs font-medium text-slate-600 dark:text-slate-400">CodeNexus</span>
      </div>

      {/* Center: Draggable Area */}
      <div className="flex-1 h-full" />

      {/* Right: Window Controls */}
      <div className="flex h-full app-no-drag">
        <button
          onClick={() => window.api.windowControls.minimize()}
          className="flex h-full w-12 items-center justify-center hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors text-slate-500 dark:text-slate-400"
          title="最小化"
        >
          <Minus className="h-4 w-4" />
        </button>
        <button
          onClick={() => window.api.windowControls.maximize()}
          className="flex h-full w-12 items-center justify-center hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors text-slate-500 dark:text-slate-400"
          title="最大化"
        >
          <Square className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={() => window.api.windowControls.close()}
          className="flex h-full w-12 items-center justify-center hover:bg-red-500 hover:text-white dark:hover:bg-red-600 transition-colors text-slate-500 dark:text-slate-400"
          title="关闭"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
