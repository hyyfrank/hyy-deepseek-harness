/** Browser entry for the experimental SDD workbench sidebar panel plugin. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-remotes/client'
import type {} from '@deepseek-ai/dsh-api-session-controller/client'
import type {} from '@deepseek-ai/dsh-api-workspace-files/types'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import type {} from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-workspace/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { en, NS, zh, type SddWorkbenchKey } from './locales.ts'
import { SddWorkbenchIcon, SddWorkbenchPanel, type SddWorkbenchInjected } from './SddWorkbenchPanel.tsx'
import type { WorkspaceFileReader } from './types.ts'

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap { sddWorkbench: SddWorkbenchKey }
}

const PANEL_ID = 'sdd-workbench'

export const inject = ['slots', 'locale', 'remote', 'remote:workspaceFiles']

function isNotFoundError(error: unknown): boolean {
  if (typeof error === 'object' && error !== null) {
    const code = 'code' in error ? String(error.code) : ''
    if (code === 'workspace-file/not-found') return true
  }
  const message = error instanceof Error ? error.message : String(error)
  return /not-found|no entry at/i.test(message)
}

function createWorkspaceReader(ctx: Context, sessionId: string): WorkspaceFileReader {
  const sid = sessionId as SessionId
  return {
    async listDirectory(path, signal) {
      const result = await ctx.remote.workspaceFiles.list(sid, { path }, signal)
      if (!result.ok) {
        if (isNotFoundError(result.error)) return null
        throw new Error(result.error.message)
      }
      return result.value.entries.map(entry => ({ name: entry.name, type: entry.type }))
    },
    async readText(path, signal) {
      const chunks: string[] = []
      let offset = 1
      while (!signal.aborted) {
        const result = await ctx.remote.workspaceFiles.read(sid, { path }, { offset }, signal)
        if (!result.ok) {
          if (isNotFoundError(result.error)) return null
          throw new Error(result.error.message)
        }
        const page = result.value
        chunks.push(page.text)
        if (page.eof || page.lines === 0) break
        offset += page.lines
      }
      return chunks.join('\n')
    },
  }
}

/**
 * Register the SDD workbench locale dictionaries, main panel, and left-sidebar entry.
 * @param ctx - browser plugin lifetime.
 */
export function apply(ctx: Context): void {
  ctx.effect(() => ctx.locale.register(NS, { en, zh }), 'sdd-workbench: dictionaries')
  const t = ctx.locale.bind(NS)
  const injected: SddWorkbenchInjected = {
    createReader: sessionId => createWorkspaceReader(ctx, sessionId),
    getLanguage: () => (ctx.locale.getLocale().active.startsWith('zh') ? 'zh' : 'en'),
  }

  ctx.slots.inject('main', () => ctx.slots.register({
    name: 'main',
    key: PANEL_ID,
    locale: NS,
    inject: () => injected,
  }, SddWorkbenchPanel))

  ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name: 'sidebar.panellist',
    id: PANEL_ID,
    order: 30,
    locale: NS,
    label: () => t('panel.label'),
  }, SddWorkbenchIcon))
}
