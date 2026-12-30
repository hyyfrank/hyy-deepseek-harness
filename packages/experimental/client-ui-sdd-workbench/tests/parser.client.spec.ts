import { describe, expect, it } from 'vitest'
import { buildNextStagePrompt, inferNextStage } from '../src/client/nextStage.ts'
import { computeStageProgress, parseAcceptanceSummary, parseRoadmap } from '../src/client/parser.ts'
import { normalizeRelativeDocPath, readFeatureDocument, scanMaiSpecs } from '../src/client/scanner.ts'
import type { SddFeatureItem, WorkspaceEntry, WorkspaceFileReader } from '../src/client/types.ts'

function createMemoryReader(files: Record<string, string>, dirs: Record<string, readonly WorkspaceEntry[]>): WorkspaceFileReader {
  return {
    async listDirectory(path) {
      return dirs[path] ?? null
    },
    async readText(path) {
      return files[path] ?? null
    },
  }
}

describe('parseRoadmap', () => {
  it('parses current 5-column ROADMAP tables across groups', () => {
    const md = [
      '# 需求路线图',
      '## 规划中',
      '| 需求 | 标题 | 规格 | 优先级 | 说明 |',
      '|---|---|---|---|---|',
      '| 999 | SDD 工作台 | standard | P1 | 工作台插件 |',
      '## 进行中',
      '| 需求 | 标题 | 规格 | 优先级 | 说明 |',
      '|---|---|---|---|---|',
      '| 998 | 快速检索 | simple | P2 | 搜索能力 |',
      '## 已完成',
      '| 需求 | 标题 | 规格 | 优先级 | 说明 |',
      '|---|---|---|---|---|',
      '| 997 | 旧需求 | standard | P0 | 已交付 |',
    ].join('\n')

    const map = parseRoadmap(md)
    expect(map.get('999')).toEqual({
      id: '999',
      title: 'SDD 工作台',
      profile: 'standard',
      priority: 'P1',
      group: 'planned',
      summary: '工作台插件',
    })
    expect(map.get('998')?.group).toBe('inProgress')
    expect(map.get('998')?.profile).toBe('simple')
    expect(map.get('997')?.group).toBe('done')
  })

  it('supports legacy 4-column tables and skips malformed rows', () => {
    const md = [
      '## 进行中',
      '| 需求 | 标题 | 优先级 | 说明 |',
      '|---|---|---|---|',
      '| bad-row | 忽略 | P1 | 无效编号 |',
      '| 996 | 兼容需求 | P1 | 规格：simple；旧格式 |',
    ].join('\n')

    const map = parseRoadmap(md)
    expect(map.size).toBe(1)
    expect(map.get('996')?.profile).toBe('simple')
    expect(map.get('996')?.priority).toBe('P1')
  })
})

describe('parseAcceptanceSummary', () => {
  it('counts passed, failed, and pending rows in execution results', () => {
    const md = [
      '# 业务测试计划',
      '## 执行结果',
      '| 用例 | 结果 | 说明 |',
      '|---|---|---|',
      '| TC-01 | 通过 | ok |',
      '| TC-02 | PASS | ok |',
      '| TC-03 | 失败 | broken |',
      '| TC-04 | 待执行 | - |',
    ].join('\n')

    expect(parseAcceptanceSummary(md)).toEqual({
      passed: 2,
      failed: 1,
      pending: 1,
      total: 4,
    })
  })

  it('returns null when no execution results section exists', () => {
    expect(parseAcceptanceSummary('# Test Plan\n\n## 待验用例\n')).toBeNull()
  })
})

describe('normalizeRelativeDocPath', () => {
  it('allows known Feature markdown documents', () => {
    expect(normalizeRelativeDocPath('BRIEF.md')).toBe('BRIEF.md')
    expect(normalizeRelativeDocPath('spec/PRD.md')).toBe('spec/PRD.md')
    expect(normalizeRelativeDocPath('design/TECH_DESIGN.md')).toBe('design/TECH_DESIGN.md')
  })

  it('rejects traversal, absolute paths, backslashes, and non-whitelisted files', () => {
    expect(normalizeRelativeDocPath('../secret.md')).toBeNull()
    expect(normalizeRelativeDocPath('spec/../../secret.md')).toBeNull()
    expect(normalizeRelativeDocPath('/etc/passwd')).toBeNull()
    expect(normalizeRelativeDocPath('spec\\PRD.md')).toBeNull()
    expect(normalizeRelativeDocPath('spec/unknown.md')).toBeNull()
    expect(normalizeRelativeDocPath('BRIEF.txt')).toBeNull()
  })
})

describe('scanMaiSpecs and readFeatureDocument', () => {
  it('returns missing-specs when mai-specs directory does not exist', async () => {
    const io = createMemoryReader({}, {})
    const result = await scanMaiSpecs(io, '/repo', new AbortController().signal)
    expect(result).toEqual({ kind: 'missing-specs', features: [] })
  })

  it('scans valid NNN-slug directories and ignores underscore directories', async () => {
    const io = createMemoryReader(
      {
        '/repo/mai-specs/ROADMAP.md': [
          '## 进行中',
          '| 需求 | 标题 | 规格 | 优先级 | 说明 |',
          '|---|---|---|---|---|',
          '| 999 | SDD 工作台 | standard | P1 | 插件 |',
        ].join('\n'),
        '/repo/mai-specs/999-sdd-workbench/test/TEST_PLAN.md': [
          '## 执行结果',
          '| 用例 | 结果 | 观察 |',
          '|---|---|---|',
          '| TC-01 | 通过 | ok |',
        ].join('\n'),
        '/repo/mai-specs/999-sdd-workbench/BRIEF.md': '# Brief',
      },
      {
        '/repo/mai-specs': [
          { name: 'ROADMAP.md', type: 'file' },
          { name: '_templates', type: 'directory' },
          { name: '999-sdd-workbench', type: 'directory' },
        ],
        '/repo/mai-specs/999-sdd-workbench': [
          { name: 'BRIEF.md', type: 'file' },
          { name: 'spec', type: 'directory' },
          { name: 'test', type: 'directory' },
        ],
        '/repo/mai-specs/999-sdd-workbench/spec': [
          { name: 'PRD.md', type: 'file' },
        ],
        '/repo/mai-specs/999-sdd-workbench/test': [
          { name: 'TEST_PLAN.md', type: 'file' },
        ],
      },
    )

    const result = await scanMaiSpecs(io, '/repo', new AbortController().signal)
    expect(result.kind).toBe('ready')
    expect(result.features).toHaveLength(1)
    const item = result.features[0]
    expect(item).toBeDefined()
    if (!item) return
    expect(item.id).toBe('999')
    expect(item.title).toBe('SDD 工作台')
    expect(item.group).toBe('inProgress')
    expect(item.acceptance).toEqual({ passed: 1, failed: 0, pending: 0, total: 1 })
    expect(item.nextStage).toEqual({ stage: 'design', skill: 'my-create-design' })

    const content = await readFeatureDocument(io, '/repo', '999-sdd-workbench', 'BRIEF.md', new AbortController().signal)
    expect(content).toBe('# Brief')

    const blocked = await readFeatureDocument(io, '/repo', '999-sdd-workbench', '../ROADMAP.md', new AbortController().signal)
    expect(blocked).toBeNull()
  })
})

describe('nextStage prompt generation', () => {
  it('infers next skill and formats prompt in zh and en', () => {
    const stages = computeStageProgress([{ relativePath: 'BRIEF.md', label: 'BRIEF.md', stage: 'brief' }], null)
    const nextStage = inferNextStage({ stages })
    expect(nextStage).toEqual({ stage: 'prd', skill: 'my-create-prd' })

    const feature: SddFeatureItem = {
      id: '999',
      slug: 'sdd-workbench',
      dirName: '999-sdd-workbench',
      title: 'SDD 工作台',
      profile: 'standard',
      priority: 'P1',
      group: 'planned',
      summary: '',
      documents: [],
      stages,
      acceptance: null,
      nextStage,
    }

    expect(buildNextStagePrompt(feature, 'zh')).toContain('my-create-prd')
    expect(buildNextStagePrompt(feature, 'zh')).toContain('mai-specs/999-sdd-workbench/')
    expect(buildNextStagePrompt(feature, 'en')).toContain('my-create-prd')
  })
})
