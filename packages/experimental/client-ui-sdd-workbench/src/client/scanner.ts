/** Read-only `mai-specs/` scanner with strict relative-path validation. */
import { computeStageProgress, parseAcceptanceSummary, parseRoadmap } from './parser.ts'
import { inferNextStage } from './nextStage.ts'
import {
  FEATURE_DIR_RE,
  KNOWN_DOCUMENTS,
  type ScanResult,
  type SddDocumentEntry,
  type SddFeatureItem,
  type WorkspaceFileReader,
} from './types.ts'

const ALLOWED_DOC_PATHS = new Set(KNOWN_DOCUMENTS.map(doc => doc.relativePath))

/** Join POSIX path segments without duplicate slashes. */
export function joinPosix(base: string, child: string): string {
  const normalizedBase = base.replace(/\/+$/, '')
  const normalizedChild = child.replace(/^\/+/, '')
  return normalizedBase ? `${normalizedBase}/${normalizedChild}` : normalizedChild
}

/**
 * Validate a relative Markdown document path inside a Feature directory.
 * Rejects absolute paths, backslashes, NUL bytes, `.` / `..` segments, and unknown extensions.
 */
export function normalizeRelativeDocPath(rawPath: string): string | null {
  if (!rawPath || rawPath.startsWith('/') || rawPath.includes('\\') || rawPath.includes('\0')) {
    return null
  }
  const segments = rawPath.split('/')
  if (segments.some(seg => !seg || seg === '.' || seg === '..')) {
    return null
  }
  const normalized = segments.join('/')
  if (!normalized.endsWith('.md')) return null
  if (!ALLOWED_DOC_PATHS.has(normalized)) return null
  return normalized
}

async function listExistingDocuments(
  io: WorkspaceFileReader,
  featureRoot: string,
  signal: AbortSignal,
): Promise<readonly SddDocumentEntry[]> {
  const topEntries = await io.listDirectory(featureRoot, signal)
  if (!topEntries) return []

  const topFiles = new Set(topEntries.filter(e => e.type === 'file').map(e => e.name))
  const topDirs = new Set(topEntries.filter(e => e.type === 'directory').map(e => e.name))

  const subDirCache = new Map<string, Set<string>>()
  const present: SddDocumentEntry[] = []

  for (const doc of KNOWN_DOCUMENTS) {
    const slash = doc.relativePath.indexOf('/')
    if (slash === -1) {
      if (topFiles.has(doc.relativePath)) present.push(doc)
      continue
    }

    const dirName = doc.relativePath.slice(0, slash)
    const fileName = doc.relativePath.slice(slash + 1)
    if (!topDirs.has(dirName)) continue

    let cached = subDirCache.get(dirName)
    if (!cached) {
      const subEntries = await io.listDirectory(joinPosix(featureRoot, dirName), signal)
      cached = new Set((subEntries ?? []).filter(e => e.type === 'file').map(e => e.name))
      subDirCache.set(dirName, cached)
    }
    if (cached.has(fileName)) present.push(doc)
  }

  return present
}

async function inspectFeature(
  io: WorkspaceFileReader,
  specsRoot: string,
  dirName: string,
  roadmapEntry: ReturnType<typeof parseRoadmap> extends Map<string, infer V> ? V | undefined : never,
  signal: AbortSignal,
): Promise<SddFeatureItem | null> {
  const match = dirName.match(FEATURE_DIR_RE)
  if (!match) return null

  const id = match[1]
  const slug = match[2]
  if (!id || !slug) return null
  const featureRoot = joinPosix(specsRoot, dirName)
  const documents = await listExistingDocuments(io, featureRoot, signal)

  let acceptance = null
  if (documents.some(doc => doc.relativePath === 'test/TEST_PLAN.md')) {
    const testPlanText = await io.readText(joinPosix(featureRoot, 'test/TEST_PLAN.md'), signal)
    if (testPlanText) {
      acceptance = parseAcceptanceSummary(testPlanText)
    }
  }

  const stages = computeStageProgress(documents, acceptance)
  const baseItem: Omit<SddFeatureItem, 'nextStage'> = {
    id,
    slug,
    dirName,
    title: roadmapEntry?.title ?? slug,
    profile: roadmapEntry?.profile ?? 'standard',
    priority: roadmapEntry?.priority ?? 'P1',
    group: roadmapEntry?.group ?? 'planned',
    summary: roadmapEntry?.summary ?? '',
    documents,
    stages,
    acceptance,
  }

  return {
    ...baseItem,
    nextStage: inferNextStage(baseItem),
  }
}

/**
 * Scan `<workspaceRoot>/mai-specs/` for `ROADMAP.md` and `NNN-slug/` Feature directories.
 */
export async function scanMaiSpecs(
  io: WorkspaceFileReader,
  workspaceRoot: string,
  signal: AbortSignal,
): Promise<ScanResult> {
  const specsRoot = joinPosix(workspaceRoot, 'mai-specs')
  const entries = await io.listDirectory(specsRoot, signal)
  if (!entries) {
    return { kind: 'missing-specs', features: [] }
  }

  const roadmapText = entries.some(entry => entry.type === 'file' && entry.name === 'ROADMAP.md')
    ? await io.readText(joinPosix(specsRoot, 'ROADMAP.md'), signal)
    : null
  const roadmapMap = roadmapText ? parseRoadmap(roadmapText) : new Map()

  const featureDirs = entries
    .filter(entry => entry.type === 'directory' && FEATURE_DIR_RE.test(entry.name))
    .map(entry => entry.name)
    .sort((a, b) => b.localeCompare(a))

  const inspected = await Promise.all(
    featureDirs.map(dirName => {
      const id = dirName.slice(0, 3)
      return inspectFeature(io, specsRoot, dirName, roadmapMap.get(id), signal)
    }),
  )

  return {
    kind: 'ready',
    features: inspected.filter((item): item is SddFeatureItem => item !== null),
  }
}

/**
 * Read one validated Markdown document inside a Feature directory.
 */
export async function readFeatureDocument(
  io: WorkspaceFileReader,
  workspaceRoot: string,
  dirName: string,
  relativePath: string,
  signal: AbortSignal,
): Promise<string | null> {
  if (!FEATURE_DIR_RE.test(dirName)) return null
  const safePath = normalizeRelativeDocPath(relativePath)
  if (!safePath) return null
  return io.readText(joinPosix(joinPosix(joinPosix(workspaceRoot, 'mai-specs'), dirName), safePath), signal)
}
