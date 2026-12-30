/** Main left-sidebar panel for browsing `mai-specs/` Features and specifications. */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import clsx from 'clsx'
import {
  IconPanelLeftOutlineRegular,
  IconSlidersTwoOutlineRegular,
  Menu,
  Tooltip,
  type MenuItem,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type {} from '@deepseek-ai/dsh-client-ui-workspace/client'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from './locales.ts'
import { MarkdownView } from './MarkdownView.tsx'
import { buildNextStagePrompt } from './nextStage.ts'
import { readFeatureDocument, scanMaiSpecs } from './scanner.ts'
import type {
  RoadmapGroup,
  ScanResult,
  SddFeatureItem,
  StageKey,
  WorkspaceFileReader,
} from './types.ts'
import css from './SddWorkbenchPanel.module.css'

export interface SddWorkbenchInjected {
  /** Build a read-only workspace reader bound to a Session id. */
  readonly createReader: (sessionId: string) => WorkspaceFileReader
  /** Current UI language (`zh` or `en`). */
  readonly getLanguage: () => 'zh' | 'en'
}

export type SddWorkbenchPanelProps =
  & SddWorkbenchInjected
  & PropsLocale<'sddWorkbench'>
  & Pick<PropsRuntime<'main'>, 'useSessions'>

type GroupFilter = 'all' | RoadmapGroup

const STAGE_LABEL_KEY: Record<StageKey, 'stage.brief' | 'stage.prd' | 'stage.design' | 'stage.review' | 'stage.testPlan' | 'stage.acceptance'> = {
  brief: 'stage.brief',
  prd: 'stage.prd',
  design: 'stage.design',
  review: 'stage.review',
  testPlan: 'stage.testPlan',
  acceptance: 'stage.acceptance',
}

const GROUP_LABEL_KEY: Record<RoadmapGroup, 'filter.planned' | 'filter.inProgress' | 'filter.done'> = {
  planned: 'filter.planned',
  inProgress: 'filter.inProgress',
  done: 'filter.done',
}

function resolveWorkspaceTarget(state: {
  ids: readonly string[]
  byId: Readonly<Record<string, { cwd?: string } | undefined>>
}): { sessionId: string; workspaceRoot: string } | null {
  for (const id of state.ids) {
    const cwd = state.byId[id]?.cwd
    if (cwd) return { sessionId: id, workspaceRoot: cwd }
  }
  return null
}

/**
 * Icon rendered inside the left navigation rail for the SDD workbench.
 */
export function SddWorkbenchIcon({ size = 16 }: PropsRuntime<'sidebar.panellist'>): ReactNode {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
      <rect x="9" y="3" width="6" height="4" rx="1" />
      <path d="M9 12h6" />
      <path d="M9 16h4" />
    </svg>
  )
}

/**
 * Render the two-pane SDD workbench panel.
 */
export function SddWorkbenchPanel({
  createReader,
  getLanguage,
  t,
  useSessions,
}: SddWorkbenchPanelProps): ReactNode {
  const target = useSessions(resolveWorkspaceTarget)
  const [scanState, setScanState] = useState<
    | { readonly kind: 'idle' }
    | { readonly kind: 'loading' }
    | { readonly kind: 'error'; readonly message: string }
    | { readonly kind: 'done'; readonly result: ScanResult }
  >({ kind: 'idle' })

  const [query, setQuery] = useState('')
  const [groupFilter, setGroupFilter] = useState<GroupFilter>('all')
  const [isListCollapsed, setIsListCollapsed] = useState(false)
  const [filterMenuOpen, setFilterMenuOpen] = useState(false)
  const [selectedDir, setSelectedDir] = useState<string | null>(null)
  const [selectedDoc, setSelectedDoc] = useState<string | null>(null)
  const [docState, setDocState] = useState<
    | { readonly kind: 'idle' }
    | { readonly kind: 'loading' }
    | { readonly kind: 'error'; readonly message: string }
    | { readonly kind: 'ready'; readonly content: string }
  >({ kind: 'idle' })
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle')
  const [refreshTick, setRefreshTick] = useState(0)

  const scanSeqRef = useRef(0)
  const docSeqRef = useRef(0)

  const sessionId = target?.sessionId
  const workspaceRoot = target?.workspaceRoot

  const reader = useMemo(
    () => (sessionId ? createReader(sessionId) : null),
    [createReader, sessionId],
  )

  useEffect(() => {
    if (!reader || !workspaceRoot) {
      setScanState({ kind: 'idle' })
      return
    }
    const seq = ++scanSeqRef.current
    const controller = new AbortController()
    setScanState({ kind: 'loading' })

    scanMaiSpecs(reader, workspaceRoot, controller.signal)
      .then((result) => {
        if (controller.signal.aborted || scanSeqRef.current !== seq) return
        setScanState({ kind: 'done', result })
        setSelectedDir((prev) => {
          if (prev && result.features.some(f => f.dirName === prev)) return prev
          return result.features[0]?.dirName ?? null
        })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || scanSeqRef.current !== seq) return
        setScanState({
          kind: 'error',
          message: error instanceof Error ? error.message : String(error),
        })
      })

    return () => { controller.abort() }
  }, [reader, workspaceRoot, refreshTick])

  const allFeatures: readonly SddFeatureItem[] = scanState.kind === 'done' ? scanState.result.features : []

  const filteredFeatures = useMemo(() => {
    const q = query.trim().toLowerCase()
    return allFeatures.filter((item) => {
      if (groupFilter !== 'all' && item.group !== groupFilter) return false
      if (!q) return true
      return (
        item.id.toLowerCase().includes(q)
        || item.title.toLowerCase().includes(q)
        || item.slug.toLowerCase().includes(q)
      )
    })
  }, [allFeatures, groupFilter, query])

  const compactFeatures = useMemo(
    () => (groupFilter === 'all' ? allFeatures : allFeatures.filter(item => item.group === groupFilter)),
    [allFeatures, groupFilter],
  )

  const filterMenuItems = useMemo<readonly MenuItem[]>(
    () => (['all', 'planned', 'inProgress', 'done'] as const).map(filter => ({
      id: filter,
      label: t(`filter.${filter}`),
    })),
    [t],
  )

  const activeFeature = useMemo(
    () => allFeatures.find(item => item.dirName === selectedDir) ?? filteredFeatures[0] ?? null,
    [allFeatures, filteredFeatures, selectedDir],
  )

  useEffect(() => {
    if (!activeFeature) {
      setSelectedDoc(null)
      return
    }
    setSelectedDoc((prev) => {
      if (prev && activeFeature.documents.some(doc => doc.relativePath === prev)) return prev
      return activeFeature.documents[0]?.relativePath ?? null
    })
  }, [activeFeature])

  useEffect(() => {
    if (!reader || !workspaceRoot || !activeFeature || !selectedDoc) {
      setDocState({ kind: 'idle' })
      return
    }
    const seq = ++docSeqRef.current
    const controller = new AbortController()
    setDocState({ kind: 'loading' })

    readFeatureDocument(reader, workspaceRoot, activeFeature.dirName, selectedDoc, controller.signal)
      .then((content) => {
        if (controller.signal.aborted || docSeqRef.current !== seq) return
        setDocState({ kind: 'ready', content: content ?? '' })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || docSeqRef.current !== seq) return
        setDocState({
          kind: 'error',
          message: error instanceof Error ? error.message : String(error),
        })
      })

    return () => { controller.abort() }
  }, [reader, workspaceRoot, activeFeature, selectedDoc, refreshTick])

  const handleRefresh = useCallback(() => {
    setRefreshTick(n => n + 1)
  }, [])

  const handleCopyPrompt = useCallback(async () => {
    if (!activeFeature) return
    const prompt = buildNextStagePrompt(activeFeature, getLanguage())
    try {
      await navigator.clipboard.writeText(prompt)
      setCopyStatus('copied')
    } catch {
      setCopyStatus('failed')
    }
    window.setTimeout(() => { setCopyStatus('idle') }, 1800)
  }, [activeFeature, getLanguage])

  const renderMainBody = (): ReactNode => {
    if (!target) {
      return (
        <div className={css.emptyState}>
          <p className={css.emptyTitle}>{t('empty.noSession.title')}</p>
          <p>{t('empty.noSession.description')}</p>
        </div>
      )
    }
    if (scanState.kind === 'loading' || scanState.kind === 'idle') {
      return (
        <div className={css.emptyState}>
          <p>{t('loading.scanning')}</p>
        </div>
      )
    }
    if (scanState.kind === 'error') {
      return (
        <div className={css.emptyState}>
          <p className={css.emptyTitle}>{t('error.scanFailed', { message: scanState.message })}</p>
          <button type="button" className={css.button} onClick={handleRefresh}>{t('action.retry')}</button>
        </div>
      )
    }
    if (scanState.result.kind === 'missing-specs') {
      return (
        <div className={css.emptyState}>
          <p className={css.emptyTitle}>{t('empty.missingSpecs.title')}</p>
          <p>{t('empty.missingSpecs.description')}</p>
          <button type="button" className={css.button} onClick={handleRefresh}>{t('action.refresh')}</button>
        </div>
      )
    }
    if (allFeatures.length === 0) {
      return (
        <div className={css.emptyState}>
          <p className={css.emptyTitle}>{t('empty.noFeatures.title')}</p>
          <p>{t('empty.noFeatures.description')}</p>
        </div>
      )
    }

    const toggleLabel = isListCollapsed
      ? t('action.expandSidebar')
      : t('action.collapseSidebar')

    return (
      <div className={clsx(css.body, isListCollapsed && css.bodyCollapsed)}>
        <aside
          className={clsx(css.listPane, isListCollapsed && css.listPaneCollapsed)}
          aria-label={t('panel.title')}
          data-collapsed={isListCollapsed ? 'true' : 'false'}
        >
          <div className={css.listHeader}>
            {!isListCollapsed && (
              <input
                type="search"
                className={css.searchInput}
                placeholder={t('search.placeholder')}
                aria-label={t('search.placeholder')}
                value={query}
                onChange={event => setQuery(event.target.value)}
              />
            )}
            <Tooltip label={toggleLabel} side="right" portal delayMs={400}>
              <button
                type="button"
                className={css.collapseButton}
                aria-label={toggleLabel}
                aria-expanded={!isListCollapsed}
                onClick={() => {
                  setIsListCollapsed((prev) => {
                    if (prev) setFilterMenuOpen(false)
                    return !prev
                  })
                }}
              >
                <IconPanelLeftOutlineRegular size={16} />
              </button>
            </Tooltip>
          </div>

          {isListCollapsed ? (
            <>
              <div className={css.compactFilterRow}>
                <Menu
                  open={filterMenuOpen}
                  side="right"
                  portal
                  compact
                  selectedId={groupFilter}
                  items={filterMenuItems}
                  onSelect={(id) => {
                    if (id === 'all' || id === 'planned' || id === 'inProgress' || id === 'done') {
                      setGroupFilter(id)
                    }
                    setFilterMenuOpen(false)
                  }}
                  onClose={() => setFilterMenuOpen(false)}
                  anchor={(
                    <Tooltip label={t('filter.label')} side="right" portal delayMs={400} disabled={filterMenuOpen}>
                      <button
                        type="button"
                        className={clsx(css.collapseButton, groupFilter !== 'all' && css.filterIconButtonActive)}
                        aria-label={t('filter.label')}
                        aria-haspopup="menu"
                        aria-expanded={filterMenuOpen}
                        onClick={() => setFilterMenuOpen(prev => !prev)}
                      >
                        <IconSlidersTwoOutlineRegular size={16} />
                      </button>
                    </Tooltip>
                  )}
                />
              </div>

              <nav className={css.compactList} aria-label={t('panel.title')}>
                {compactFeatures.map((item) => {
                  const isActive = activeFeature?.dirName === item.dirName
                  return (
                    <Tooltip
                      key={item.dirName}
                      label={item.title}
                      side="right"
                      portal
                      delayMs={150}
                    >
                      <button
                        type="button"
                        className={clsx(css.compactIdButton, isActive && css.compactIdButtonActive)}
                        aria-label={`${item.id} ${item.title}`}
                        aria-pressed={isActive}
                        onClick={() => setSelectedDir(item.dirName)}
                      >
                        {item.id}
                      </button>
                    </Tooltip>
                  )
                })}
              </nav>
            </>
          ) : (
            <>
              <div className={css.filters} role="group" aria-label={t('panel.title')}>
                {(['all', 'planned', 'inProgress', 'done'] as const).map(filter => (
                  <button
                    key={filter}
                    type="button"
                    className={clsx(css.filterChip, groupFilter === filter && css.filterChipActive)}
                    aria-pressed={groupFilter === filter}
                    onClick={() => setGroupFilter(filter)}
                  >
                    {t(`filter.${filter}`)}
                  </button>
                ))}
              </div>

              <div className={css.featureList}>
                {filteredFeatures.length === 0 ? (
                  <div className={css.emptyState}>
                    <p className={css.emptyTitle}>{t('empty.noMatch.title')}</p>
                    <p>{t('empty.noMatch.description')}</p>
                    <button
                      type="button"
                      className={css.button}
                      onClick={() => { setQuery(''); setGroupFilter('all') }}
                    >
                      {t('action.clearFilters')}
                    </button>
                  </div>
                ) : filteredFeatures.map(item => (
                  <button
                    key={item.dirName}
                    type="button"
                    className={clsx(css.featureCard, activeFeature?.dirName === item.dirName && css.featureCardActive)}
                    aria-pressed={activeFeature?.dirName === item.dirName}
                    onClick={() => setSelectedDir(item.dirName)}
                  >
                    <div className={css.featureTop}>
                      <span className={css.featureId}>{item.id}</span>
                      <span className={css.featureTitle}>{item.title}</span>
                    </div>
                    <div className={css.badges}>
                      <span className={css.badge}>{t(GROUP_LABEL_KEY[item.group])}</span>
                      <span className={css.badge}>{item.profile}</span>
                      <span className={css.badge}>{item.priority}</span>
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}
        </aside>

        <section className={css.detailPane}>
          {!activeFeature ? (
            <div className={css.emptyState}>
              <p>{t('empty.selectFeature')}</p>
            </div>
          ) : (
            <>
              <header className={css.detailHeader}>
                <div className={css.detailTitleRow}>
                  <div>
                    <h2 className={css.detailTitle}>
                      {activeFeature.id} · {activeFeature.title}
                    </h2>
                    <div className={css.badges} style={{ marginTop: 6 }}>
                      <span className={css.badge}>{t(GROUP_LABEL_KEY[activeFeature.group])}</span>
                      <span className={css.badge}>{t('meta.profile')}: {activeFeature.profile}</span>
                      <span className={css.badge}>{t('meta.priority')}: {activeFeature.priority}</span>
                      {activeFeature.acceptance ? (
                        <>
                          <span className={clsx(css.badge, activeFeature.acceptance.passed > 0 && css.badgePass)}>
                            {t('acceptance.passed', { count: String(activeFeature.acceptance.passed) })}
                          </span>
                          {activeFeature.acceptance.failed > 0 && (
                            <span className={clsx(css.badge, css.badgeFail)}>
                              {t('acceptance.failed', { count: String(activeFeature.acceptance.failed) })}
                            </span>
                          )}
                          {activeFeature.acceptance.pending > 0 && (
                            <span className={css.badge}>
                              {t('acceptance.pending', { count: String(activeFeature.acceptance.pending) })}
                            </span>
                          )}
                        </>
                      ) : (
                        <span className={css.badge}>{t('acceptance.none')}</span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    className={clsx(css.button, css.buttonPrimary)}
                    onClick={handleCopyPrompt}
                  >
                    {copyStatus === 'copied'
                      ? t('action.copied')
                      : copyStatus === 'failed'
                        ? t('action.copyFailed')
                        : t('action.copyPrompt')}
                  </button>
                </div>

                <div className={css.stageBar} aria-label="SDD stages">
                  {activeFeature.stages.map(stage => (
                    <span
                      key={stage.key}
                      className={clsx(css.stageChip, stage.present && css.stageChipDone)}
                    >
                      <span aria-hidden="true">{stage.present ? '✓' : '○'}</span>
                      {t(STAGE_LABEL_KEY[stage.key])}
                    </span>
                  ))}
                </div>
              </header>

              {activeFeature.documents.length === 0 ? (
                <div className={css.emptyState}>
                  <p>{t('empty.noDocuments')}</p>
                </div>
              ) : (
                <>
                  <nav className={css.docTabs} role="tablist" aria-label={activeFeature.title}>
                    {activeFeature.documents.map(doc => (
                      <button
                        key={doc.relativePath}
                        type="button"
                        role="tab"
                        aria-selected={selectedDoc === doc.relativePath}
                        className={clsx(css.docTab, selectedDoc === doc.relativePath && css.docTabActive)}
                        onClick={() => setSelectedDoc(doc.relativePath)}
                      >
                        {doc.label}
                      </button>
                    ))}
                  </nav>

                  <div className={css.docScroll}>
                    {docState.kind === 'loading' && <p>{t('loading.document')}</p>}
                    {docState.kind === 'error' && (
                      <div className={css.emptyState}>
                        <p className={css.emptyTitle}>{t('error.docFailed', { message: docState.message })}</p>
                        <button type="button" className={css.button} onClick={handleRefresh}>{t('action.retry')}</button>
                      </div>
                    )}
                    {docState.kind === 'ready' && (
                      <MarkdownView className={css.markdown} content={docState.content} />
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </section>
      </div>
    )
  }

  return (
    <div className={css.root}>
      <header className={css.topbar}>
        <div className={css.topbarLeft}>
          <h1 className={css.title}>{t('panel.title')}</h1>
          {workspaceRoot && (
            <span className={css.workspaceMeta} title={workspaceRoot}>
              {t('meta.workspace')}: {workspaceRoot}
            </span>
          )}
        </div>
        <button type="button" className={css.button} onClick={handleRefresh}>
          {t('action.refresh')}
        </button>
      </header>
      {renderMainBody()}
    </div>
  )
}
