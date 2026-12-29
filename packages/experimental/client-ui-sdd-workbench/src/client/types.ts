/** Shared types and constants for the SDD workbench client plugin. */

export type RoadmapGroup = 'planned' | 'inProgress' | 'done'
export type SddProfile = 'standard' | 'simple'
export type StageKey = 'brief' | 'prd' | 'design' | 'review' | 'testPlan' | 'acceptance'

/** One known Markdown artifact inside a Feature directory. */
export interface SddDocumentEntry {
  /** Normalized POSIX path relative to the Feature directory. */
  readonly relativePath: string
  /** Display label key suffix or filename fallback. */
  readonly label: string
  /** SDD stage this artifact belongs to. */
  readonly stage: StageKey
}

/** Parsed counts from a TEST_PLAN execution result table. */
export interface AcceptanceSummary {
  readonly passed: number
  readonly failed: number
  readonly pending: number
  readonly total: number
}

/** Completion status of one stage in the six-stage SDD pipeline. */
export interface StageProgress {
  readonly key: StageKey
  readonly present: boolean
}

/** Suggested next SDD stage and skill command for a Feature. */
export interface NextStageSuggestion {
  readonly stage: StageKey
  readonly skill: string
}

/** Parsed metadata row from `mai-specs/ROADMAP.md`. */
export interface RoadmapEntry {
  readonly id: string
  readonly title: string
  readonly profile: SddProfile
  readonly priority: string
  readonly group: RoadmapGroup
  readonly summary: string
}

/** Complete read-only summary for one Feature shown in the workbench. */
export interface SddFeatureItem {
  readonly id: string
  readonly slug: string
  readonly dirName: string
  readonly title: string
  readonly profile: SddProfile
  readonly priority: string
  readonly group: RoadmapGroup
  readonly summary: string
  readonly documents: readonly SddDocumentEntry[]
  readonly stages: readonly StageProgress[]
  readonly acceptance: AcceptanceSummary | null
  readonly nextStage: NextStageSuggestion | null
}

/** Minimal directory entry returned by the workspace file reader abstraction. */
export interface WorkspaceEntry {
  readonly name: string
  readonly type: 'file' | 'directory' | 'other'
}

/** Minimal read-only workspace filesystem adapter for scanning `mai-specs/`. */
export interface WorkspaceFileReader {
  /** List direct children of an absolute directory path. Returns `null` when missing. */
  listDirectory(path: string, signal: AbortSignal): Promise<readonly WorkspaceEntry[] | null>
  /** Read a UTF-8 text file from an absolute path. Returns `null` when missing. */
  readText(path: string, signal: AbortSignal): Promise<string | null>
}

/** Top-level scan outcome for a workspace's `mai-specs/` directory. */
export type ScanResult =
  | { readonly kind: 'missing-specs'; readonly features: readonly [] }
  | { readonly kind: 'ready'; readonly features: readonly SddFeatureItem[] }

/** Ordered stage pipeline displayed in the Feature header. */
export const STAGE_ORDER: readonly StageKey[] = [
  'brief',
  'prd',
  'design',
  'review',
  'testPlan',
  'acceptance',
]

/** Ordered catalog of standard `mai-specs/NNN-slug/` Markdown artifacts. */
export const KNOWN_DOCUMENTS: readonly SddDocumentEntry[] = [
  { relativePath: 'BRIEF.md', label: 'BRIEF.md', stage: 'brief' },
  { relativePath: 'context/_INDEX.md', label: 'context/_INDEX.md', stage: 'brief' },
  { relativePath: 'spec/PRD.md', label: 'PRD.md', stage: 'prd' },
  { relativePath: 'design/TECH_DESIGN.md', label: 'TECH_DESIGN.md', stage: 'design' },
  { relativePath: 'design/DESIGN_REVIEW.md', label: 'DESIGN_REVIEW.md', stage: 'review' },
  { relativePath: 'test/TEST_PLAN.md', label: 'TEST_PLAN.md', stage: 'testPlan' },
  { relativePath: 'review/CODE_REVIEW.md', label: 'CODE_REVIEW.md', stage: 'acceptance' },
]

/** Matches valid SDD Feature directory names (`NNN-slug`). */
export const FEATURE_DIR_RE = /^(\d{3})-([a-z0-9-]+)$/
