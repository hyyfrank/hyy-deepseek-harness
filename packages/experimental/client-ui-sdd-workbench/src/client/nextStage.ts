/** Safe next-stage inference and clipboard prompt builder (read-only, zero side effects). */
import type { NextStageSuggestion, SddFeatureItem } from './types.ts'

/**
 * Infer the next recommended SDD stage skill from a Feature's current artifact progress.
 */
export function inferNextStage(feature: Pick<SddFeatureItem, 'stages'>): NextStageSuggestion | null {
  const missing = feature.stages.find(stage => !stage.present)
  if (!missing) return null

  switch (missing.key) {
    case 'brief':
      return { stage: 'brief', skill: 'my-create-feature' }
    case 'prd':
      return { stage: 'prd', skill: 'my-create-prd' }
    case 'design':
      return { stage: 'design', skill: 'my-create-design' }
    case 'review':
      return { stage: 'review', skill: 'my-review-design' }
    case 'testPlan':
      return { stage: 'testPlan', skill: 'my-create-test-plan' }
    case 'acceptance':
      return { stage: 'acceptance', skill: 'my-review-code' }
  }
}

/**
 * Build a ready-to-paste prompt for the suggested next SDD stage.
 */
export function buildNextStagePrompt(feature: SddFeatureItem, language: 'zh' | 'en'): string {
  const suggestion = feature.nextStage
  const featurePath = `mai-specs/${feature.dirName}/`
  if (!suggestion) {
    return language === 'zh'
      ? `Feature ${feature.id}（${feature.title}，路径 ${featurePath}）的所有 SDD 阶段产物均已齐备，请帮我核对并确认是否可以归档到 ROADMAP 已完成。`
      : `All SDD stage artifacts for Feature ${feature.id} (${feature.title}, ${featurePath}) are present. Please verify whether it can be marked done in ROADMAP.`
  }

  return language === 'zh'
    ? `请使用 ${suggestion.skill} 推进 Feature ${feature.id}（${feature.title}），规格目录：${featurePath}`
    : `Please run ${suggestion.skill} to advance Feature ${feature.id} (${feature.title}) in ${featurePath}.`
}
