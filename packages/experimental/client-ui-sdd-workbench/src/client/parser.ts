/** Pure parsers for `mai-specs/ROADMAP.md`, stage progress, and `TEST_PLAN.md` results. */
import {
  STAGE_ORDER,
  type AcceptanceSummary,
  type RoadmapEntry,
  type RoadmapGroup,
  type SddDocumentEntry,
  type SddProfile,
  type StageProgress,
} from './types.ts'

const HEADING_GROUP_MAP: ReadonlyArray<readonly [RegExp, RoadmapGroup]> = [
  [/规划中|planned/i, 'planned'],
  [/进行中|in\s*progress/i, 'inProgress'],
  [/已完成|done|completed/i, 'done'],
]

function detectGroup(line: string): RoadmapGroup | null {
  const heading = line.match(/^#{2,3}\s+(.+)$/)
  const text = heading?.[1]?.trim()
  if (!text) return null
  for (const [pattern, group] of HEADING_GROUP_MAP) {
    if (pattern.test(text)) return group
  }
  return null
}

function splitTableRow(line: string): string[] | null {
  const trimmed = line.trim()
  if (!trimmed.startsWith('|') || !trimmed.endsWith('|')) return null
  return trimmed
    .slice(1, -1)
    .split('|')
    .map(cell => cell.trim())
}

function isSeparatorRow(cells: readonly string[]): boolean {
  return cells.every(cell => /^:?-{2,}:?$/.test(cell))
}

function extractFeatureId(raw: string): string | null {
  const match = raw.match(/\b(\d{3})\b/)
  return match?.[1] ?? null
}

function parseProfile(raw: string): SddProfile {
  return raw.toLowerCase().includes('simple') ? 'simple' : 'standard'
}

/**
 * Parse `mai-specs/ROADMAP.md` tables into a map keyed by 3-digit Feature ID.
 * Supports both the current 5-column layout and legacy 4-column layout.
 * Malformed rows are skipped without failing the whole parse.
 */
export function parseRoadmap(markdown: string): Map<string, RoadmapEntry> {
  const map = new Map<string, RoadmapEntry>()
  let currentGroup: RoadmapGroup = 'planned'

  for (const rawLine of markdown.split(/\r?\n/)) {
    const nextGroup = detectGroup(rawLine)
    if (nextGroup) {
      currentGroup = nextGroup
      continue
    }

    const cells = splitTableRow(rawLine)
    if (!cells || cells.length < 4 || isSeparatorRow(cells)) continue

    const first = cells[0] ?? ''
    if (first === '需求' || first.toLowerCase() === 'id' || first.toLowerCase() === 'feature') {
      continue
    }

    const id = extractFeatureId(first)
    if (!id) continue

    if (cells.length >= 5) {
      map.set(id, {
        id,
        title: cells[1] || id,
        profile: parseProfile(cells[2] ?? ''),
        priority: cells[3] || 'P1',
        group: currentGroup,
        summary: cells[4] ?? '',
      })
    } else {
      const note = cells[3] ?? ''
      map.set(id, {
        id,
        title: cells[1] || id,
        profile: parseProfile(note),
        priority: cells[2] || 'P1',
        group: currentGroup,
        summary: note,
      })
    }
  }

  return map
}

/**
 * Build the ordered 6-stage progress list strictly from the files present on disk.
 */
export function computeStageProgress(
  documents: readonly SddDocumentEntry[],
  acceptance: AcceptanceSummary | null,
): readonly StageProgress[] {
  const presentStages = new Set(documents.map(doc => doc.stage))
  const acceptanceDone = acceptance !== null && acceptance.total > 0 && acceptance.pending === 0 && acceptance.failed === 0
  return STAGE_ORDER.map(key => ({
    key,
    present: key === 'acceptance' ? (presentStages.has('acceptance') || acceptanceDone) : presentStages.has(key),
  }))
}

/**
 * Summarize the `## 执行结果` (or `## Execution Results`) table in `TEST_PLAN.md`.
 * Returns `null` when no recognizable result table is found.
 */
export function parseAcceptanceSummary(testPlanMarkdown: string): AcceptanceSummary | null {
  const lines = testPlanMarkdown.split(/\r?\n/)
  let inSection = false
  let passed = 0
  let failed = 0
  let pending = 0
  let sawDataRow = false

  for (const rawLine of lines) {
    const heading = rawLine.match(/^#{2,3}\s+(.+)$/)
    if (heading) {
      if (inSection) break
      const label = heading[1]?.trim() ?? ''
      if (/执行结果|验收结果|execution\s*results?/i.test(label)) {
        inSection = true
      }
      continue
    }
    if (!inSection) continue

    const cells = splitTableRow(rawLine)
    if (!cells || cells.length < 2 || isSeparatorRow(cells)) continue

    const status = (cells[1] ?? '').trim().toLowerCase()
    if (status === '结果' || status === 'result' || status === 'status') continue

    sawDataRow = true
    if (/通过|pass(ed)?|ok/.test(status)) {
      passed += 1
    } else if (/失败|fail(ed)?|blocked|受阻/.test(status)) {
      failed += 1
    } else {
      pending += 1
    }
  }

  if (!sawDataRow) return null
  return { passed, failed, pending, total: passed + failed + pending }
}
