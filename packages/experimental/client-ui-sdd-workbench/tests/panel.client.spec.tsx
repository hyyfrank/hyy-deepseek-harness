// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { en, type SddWorkbenchKey } from '../src/client/locales.ts'
import { MarkdownView } from '../src/client/MarkdownView.tsx'
import { SddWorkbenchPanel } from '../src/client/SddWorkbenchPanel.tsx'
import type { WorkspaceEntry, WorkspaceFileReader } from '../src/client/types.ts'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const t = (key: SddWorkbenchKey, vars?: Record<string, string>) => {
  let text: string = en[key]
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      text = text.replace(`{${k}}`, v)
    }
  }
  return text
}

function makeUseSessions(cwd?: string) {
  const snapshot = cwd
    ? { ids: ['s1'], byId: { s1: { cwd } } }
    : { ids: [], byId: {} }
  return <S,>(selector: (state: typeof snapshot) => S): S => selector(snapshot)
}

describe('MarkdownView safety and Mermaid rendering', () => {
  it('renders HTML script tags as literal text without creating script elements', () => {
    const { container } = render(<MarkdownView content={'# Title\n\n<script>alert(1)</script>'} />)
    expect(container.querySelector('script')).toBeNull()
    expect(container.textContent).toContain('<script>alert(1)</script>')
  })

  it('renders mermaid code blocks to sanitized SVG and keeps normal code blocks intact', async () => {
    vi.doMock('mermaid', () => ({
      default: {
        initialize: vi.fn(),
        render: vi.fn().mockResolvedValue({
          svg: '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><text>Flow OK</text></svg>',
        }),
      },
    }))

    const { container } = render(
      <MarkdownView content={'```mermaid\nflowchart LR\nA-->B\n```\n\n```ts\nconst x = 1\n```'} />,
    )

    await waitFor(() => {
      const svg = container.querySelector('[data-mermaid-state="ready"] svg')
      expect(svg).toBeTruthy()
      expect(svg?.querySelector('script')).toBeNull()
      expect(svg?.textContent).toContain('Flow OK')
    })
    expect(container.querySelector('pre[data-lang="ts"]')?.textContent).toContain('const x = 1')
    vi.doUnmock('mermaid')
  })

  it('falls back to raw code block when mermaid rendering fails', async () => {
    vi.doMock('mermaid', () => ({
      default: {
        initialize: vi.fn(),
        render: vi.fn().mockRejectedValue(new Error('syntax error')),
      },
    }))

    const { container } = render(<MarkdownView content={'```mermaid\ninvalid syntax\n```'} />)

    await waitFor(() => {
      expect(container.querySelector('[data-mermaid-state="fallback"]')).toBeTruthy()
      expect(container.textContent).toContain('Mermaid preview unavailable')
      expect(container.textContent).toContain('invalid syntax')
    })
    vi.doUnmock('mermaid')
  })
})

describe('SddWorkbenchPanel', () => {
  it('shows empty state when no active workspace session exists', () => {
    const reader: WorkspaceFileReader = {
      listDirectory: vi.fn().mockResolvedValue(null),
      readText: vi.fn().mockResolvedValue(null),
    }

    render(
      <SddWorkbenchPanel
        createReader={() => reader}
        getLanguage={() => 'en'}
        t={t as never}
        useSessions={makeUseSessions(undefined) as never}
      />,
    )

    expect(screen.getByText('No active workspace session')).toBeTruthy()
  })

  it('shows missing-specs empty state when mai-specs directory is absent', async () => {
    const reader: WorkspaceFileReader = {
      listDirectory: vi.fn().mockResolvedValue(null),
      readText: vi.fn().mockResolvedValue(null),
    }

    render(
      <SddWorkbenchPanel
        createReader={() => reader}
        getLanguage={() => 'en'}
        t={t as never}
        useSessions={makeUseSessions('/repo') as never}
      />,
    )

    await waitFor(() => {
      expect(screen.getByText('No mai-specs/ found')).toBeTruthy()
    })
  })

  it('renders features, filters, switches docs, and copies next-stage prompt', async () => {
    const dirs: Record<string, readonly WorkspaceEntry[]> = {
      '/repo/mai-specs': [
        { name: 'ROADMAP.md', type: 'file' },
        { name: '999-sdd-workbench', type: 'directory' },
        { name: '998-search', type: 'directory' },
      ],
      '/repo/mai-specs/999-sdd-workbench': [
        { name: 'BRIEF.md', type: 'file' },
        { name: 'spec', type: 'directory' },
      ],
      '/repo/mai-specs/999-sdd-workbench/spec': [{ name: 'PRD.md', type: 'file' }],
      '/repo/mai-specs/998-search': [{ name: 'BRIEF.md', type: 'file' }],
    }

    const files: Record<string, string> = {
      '/repo/mai-specs/ROADMAP.md': [
        '## 规划中',
        '| 需求 | 标题 | 规格 | 优先级 | 说明 |',
        '|---|---|---|---|---|',
        '| 999 | SDD Workbench | standard | P1 | Plugin |',
        '## 进行中',
        '| 需求 | 标题 | 规格 | 优先级 | 说明 |',
        '|---|---|---|---|---|',
        '| 998 | Quick Search | simple | P2 | Search |',
      ].join('\n'),
      '/repo/mai-specs/999-sdd-workbench/BRIEF.md': '# Brief 999',
      '/repo/mai-specs/999-sdd-workbench/spec/PRD.md': '# PRD 999 content',
      '/repo/mai-specs/998-search/BRIEF.md': '# Brief 998',
    }

    const reader: WorkspaceFileReader = {
      listDirectory: vi.fn(async path => dirs[path] ?? null),
      readText: vi.fn(async path => files[path] ?? null),
    }

    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })

    render(
      <SddWorkbenchPanel
        createReader={() => reader}
        getLanguage={() => 'en'}
        t={t as never}
        useSessions={makeUseSessions('/repo') as never}
      />,
    )

    await waitFor(() => {
      expect(screen.getByText('Brief 999')).toBeTruthy()
    })

    // Switch doc tab to PRD.md
    fireEvent.click(screen.getByRole('tab', { name: 'PRD.md' }))
    await waitFor(() => {
      expect(screen.getByText('PRD 999 content')).toBeTruthy()
    })

    // Copy next-stage prompt
    fireEvent.click(screen.getByRole('button', { name: 'Copy next-stage prompt' }))
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1)
      expect(writeText.mock.calls[0]?.[0]).toContain('my-create-design')
    })

    // Search filter
    const search = screen.getByRole('searchbox')
    fireEvent.change(search, { target: { value: 'Quick' } })
    expect(screen.queryByText('999')).toBeNull()
    expect(screen.getByText('Quick Search')).toBeTruthy()
  })

  it('shows error state and retry button when scanning fails', async () => {
    const reader: WorkspaceFileReader = {
      listDirectory: vi.fn().mockRejectedValue(new Error('permission denied')),
      readText: vi.fn().mockResolvedValue(null),
    }

    render(
      <SddWorkbenchPanel
        createReader={() => reader}
        getLanguage={() => 'en'}
        t={t as never}
        useSessions={makeUseSessions('/repo') as never}
      />,
    )

    await waitFor(() => {
      expect(screen.getByText(/permission denied/)).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy()
    })
  })

  it('collapses left list to ID rail, shows title on hover/focus, and switches detail pane on click', async () => {
    const dirs: Record<string, readonly WorkspaceEntry[]> = {
      '/repo/mai-specs': [
        { name: 'ROADMAP.md', type: 'file' },
        { name: '999-sdd-workbench', type: 'directory' },
        { name: '998-sidebar-collapse', type: 'directory' },
      ],
      '/repo/mai-specs/999-sdd-workbench': [{ name: 'BRIEF.md', type: 'file' }],
      '/repo/mai-specs/998-sidebar-collapse': [{ name: 'BRIEF.md', type: 'file' }],
    }

    const files: Record<string, string> = {
      '/repo/mai-specs/ROADMAP.md': [
        '## 规划中',
        '| 需求 | 标题 | 规格 | 优先级 | 说明 |',
        '|---|---|---|---|---|',
        '| 999 | SDD Workbench | standard | P1 | Plugin |',
        '## 进行中',
        '| 需求 | 标题 | 规格 | 优先级 | 说明 |',
        '|---|---|---|---|---|',
        '| 998 | Collapsible Sidebar | simple | P1 | Collapse |',
      ].join('\n'),
      '/repo/mai-specs/999-sdd-workbench/BRIEF.md': '# Brief 999 content',
      '/repo/mai-specs/998-sidebar-collapse/BRIEF.md': '# Brief 998 content',
    }

    const reader: WorkspaceFileReader = {
      listDirectory: vi.fn(async path => dirs[path] ?? null),
      readText: vi.fn(async path => files[path] ?? null),
    }

    const originalResizeObserver = globalThis.ResizeObserver
    if (typeof globalThis.ResizeObserver === 'undefined') {
      class ResizeObserverStub implements ResizeObserver {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      }
      globalThis.ResizeObserver = ResizeObserverStub
    }

    try {
      const { container } = render(
        <SddWorkbenchPanel
          createReader={() => reader}
          getLanguage={() => 'en'}
          t={t as never}
          useSessions={makeUseSessions('/repo') as never}
        />,
      )

      await waitFor(() => {
        expect(screen.getByText('Brief 999 content')).toBeTruthy()
      })

      // Enter a search filter before collapsing; collapsed rail must still show all feature IDs.
      fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'SDD' } })
      expect(screen.queryByText('Collapsible Sidebar')).toBeNull()

      const collapseBtn = screen.getByRole('button', { name: 'Collapse feature list' })
      expect(collapseBtn.getAttribute('aria-expanded')).toBe('true')
      fireEvent.click(collapseBtn)

      const aside = container.querySelector('aside[data-collapsed="true"]')
      expect(aside).toBeTruthy()
      expect(screen.queryByRole('searchbox')).toBeNull()

      const expandBtn = screen.getByRole('button', { name: 'Expand feature list' })
      expect(expandBtn.getAttribute('aria-expanded')).toBe('false')

      // Collapsed rail shows only IDs as button text, with full title in aria-label and Tooltip.
      const id999Btn = screen.getByRole('button', { name: '999 SDD Workbench' })
      const id998Btn = screen.getByRole('button', { name: '998 Collapsible Sidebar' })
      expect(id999Btn.textContent).toBe('999')
      expect(id998Btn.textContent).toBe('998')
      expect(id999Btn.getAttribute('aria-pressed')).toBe('true')
      expect(id998Btn.getAttribute('aria-pressed')).toBe('false')

      // Keyboard focus opens the Tooltip with the full title.
      fireEvent.focus(id998Btn)
      await waitFor(() => {
        expect(screen.getByRole('tooltip').textContent).toBe('Collapsible Sidebar')
      })

      // Clicking 998 switches active state and loads 998 document in the right pane.
      fireEvent.click(id998Btn)
      await waitFor(() => {
        expect(screen.getByText('Brief 998 content')).toBeTruthy()
      })
      expect(id998Btn.getAttribute('aria-pressed')).toBe('true')
      expect(id999Btn.getAttribute('aria-pressed')).toBe('false')

      // Collapsed filter icon opens status menu on the right and filters the ID rail.
      const filterBtn = screen.getByRole('button', { name: 'Filter by status' })
      expect(filterBtn.getAttribute('aria-expanded')).toBe('false')
      fireEvent.click(filterBtn)
      expect(filterBtn.getAttribute('aria-expanded')).toBe('true')

      fireEvent.click(screen.getByRole('menuitem', { name: 'In progress' }))
      expect(screen.queryByRole('button', { name: '999 SDD Workbench' })).toBeNull()
      expect(screen.getByRole('button', { name: '998 Collapsible Sidebar' })).toBeTruthy()

      // Selecting a status with no features shows an empty rail while keeping the filter button usable.
      fireEvent.click(filterBtn)
      fireEvent.click(screen.getByRole('menuitem', { name: 'Done' }))
      expect(screen.queryByRole('button', { name: '999 SDD Workbench' })).toBeNull()
      expect(screen.queryByRole('button', { name: '998 Collapsible Sidebar' })).toBeNull()

      // Expanding syncs the selected filter chip and closes any open filter menu.
      fireEvent.click(filterBtn)
      expect(filterBtn.getAttribute('aria-expanded')).toBe('true')
      fireEvent.click(expandBtn)
      expect(container.querySelector('aside[data-collapsed="false"]')).toBeTruthy()
      expect(screen.queryByRole('menuitem', { name: 'Done' })).toBeNull()
      expect(screen.getByRole('button', { name: 'Done' }).getAttribute('aria-pressed')).toBe('true')
      expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('SDD')

      // Switching filter in expanded mode syncs back to the collapsed rail.
      fireEvent.click(screen.getByRole('button', { name: 'All' }))
      fireEvent.click(screen.getByRole('button', { name: 'Collapse feature list' }))
      expect(screen.getByRole('button', { name: '999 SDD Workbench' })).toBeTruthy()
      expect(screen.getByRole('button', { name: '998 Collapsible Sidebar' })).toBeTruthy()
    } finally {
      globalThis.ResizeObserver = originalResizeObserver
    }
  })
})
