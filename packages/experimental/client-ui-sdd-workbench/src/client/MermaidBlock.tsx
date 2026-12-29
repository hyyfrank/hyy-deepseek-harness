/** On-demand, strict-mode Mermaid diagram renderer with safe fallback to raw code. */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

export interface MermaidBlockProps {
  /** Raw Mermaid diagram source code. */
  readonly code: string
  /** Optional CSS class applied to the outer container. */
  readonly className?: string | undefined
}

let mermaidInitializedFor: 'dark' | 'default' | null = null

function detectTheme(): 'dark' | 'default' {
  if (typeof document === 'undefined') return 'default'
  const root = document.documentElement
  const themeAttr = root.getAttribute('data-theme') ?? ''
  if (themeAttr.toLowerCase().includes('dark') || root.classList.contains('dark')) {
    return 'dark'
  }
  return 'default'
}

function sanitizeSvgElement(rawSvg: string): SVGElement | null {
  if (typeof DOMParser === 'undefined') return null
  const parser = new DOMParser()
  const doc = parser.parseFromString(rawSvg, 'image/svg+xml')
  const svg = doc.querySelector('svg')
  if (!svg) return null

  for (const dangerous of svg.querySelectorAll('script')) {
    dangerous.remove()
  }
  for (const el of [svg, ...svg.querySelectorAll('*')]) {
    for (const attr of [...el.attributes]) {
      const name = attr.name.toLowerCase()
      if (name.startsWith('on')) {
        el.removeAttribute(attr.name)
      }
      if ((name === 'href' || name === 'xlink:href') && /^\s*javascript:/i.test(attr.value)) {
        el.removeAttribute(attr.name)
      }
    }
  }
  return svg
}

/**
 * Dynamically load Mermaid (`securityLevel: 'strict'`) and render the diagram as SVG.
 * Falls back to displaying the raw Mermaid source block on syntax or load errors.
 */
export function MermaidBlock({ code, className }: MermaidBlockProps): ReactNode {
  const reactId = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setStatus('loading')
    setErrorMessage(null)

    const theme = detectTheme()
    const renderId = `sdd-mermaid-${reactId}`

    import('mermaid')
      .then(async (mod) => {
        if (cancelled) return
        const mermaid = mod.default
        if (mermaidInitializedFor !== theme) {
          mermaid.initialize({
            startOnLoad: false,
            securityLevel: 'strict',
            theme,
          })
          mermaidInitializedFor = theme
        }
        const { svg } = await mermaid.render(renderId, code)
        if (cancelled) return
        const sanitized = sanitizeSvgElement(svg)
        if (!sanitized || !containerRef.current) {
          throw new Error('Rendered SVG is invalid')
        }
        containerRef.current.replaceChildren(sanitized)
        setStatus('ready')
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setErrorMessage(error instanceof Error ? error.message : String(error))
        setStatus('error')
      })

    return () => {
      cancelled = true
    }
  }, [code, reactId])

  if (status === 'error') {
    return (
      <div className={className} data-mermaid-state="fallback">
        <div role="note" style={{ fontSize: 11, opacity: 0.75, marginBottom: 4 }}>
          Mermaid preview unavailable{errorMessage ? `: ${errorMessage}` : ''}
        </div>
        <pre data-lang="mermaid">
          <code>{code}</code>
        </pre>
      </div>
    )
  }

  return (
    <div className={className} data-mermaid-state={status}>
      {status === 'loading' && (
        <pre data-lang="mermaid">
          <code>{code}</code>
        </pre>
      )}
      <div ref={containerRef} hidden={status !== 'ready'} />
    </div>
  )
}
