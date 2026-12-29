/** Safe pure-React Markdown renderer without `dangerouslySetInnerHTML`. */
import type { ReactNode } from 'react'
import { MermaidBlock } from './MermaidBlock.tsx'

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = []
  const tokenRe = /(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\((https?:\/\/[^)\s]+)\))/g
  let lastIndex = 0
  let match: RegExpExecArray | null
  let tokenIndex = 0

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index))
    }
    const token = match[0]
    const key = `${keyPrefix}-${tokenIndex++}`
    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(<code key={key}>{token.slice(1, -1)}</code>)
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(<strong key={key}>{token.slice(2, -2)}</strong>)
    } else if (match[2]) {
      const labelEnd = token.indexOf('](')
      const label = token.slice(1, labelEnd)
      nodes.push(
        <a key={key} href={match[2]} target="_blank" rel="noreferrer noopener">
          {label}
        </a>,
      )
    } else {
      nodes.push(token)
    }
    lastIndex = tokenRe.lastIndex
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex))
  }
  return nodes
}

function splitTableCells(line: string): string[] | null {
  const trimmed = line.trim()
  if (!trimmed.startsWith('|') || !trimmed.endsWith('|')) return null
  return trimmed.slice(1, -1).split('|').map(cell => cell.trim())
}

function isTableSeparator(cells: readonly string[]): boolean {
  return cells.every(cell => /^:?-{2,}:?$/.test(cell))
}

export interface MarkdownViewProps {
  /** Raw Markdown source text to render safely as React elements. */
  readonly content: string
  /** Optional CSS class for the outer container. */
  readonly className?: string | undefined
}

/**
 * Render a readable subset of Markdown using pure React elements.
 * Raw HTML tags (such as `<script>`) are never interpreted and render as literal text.
 */
export function MarkdownView({ content, className }: MarkdownViewProps): ReactNode {
  const lines = content.split(/\r?\n/)
  const blocks: ReactNode[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i] ?? ''
    const trimmed = line.trim()

    if (!trimmed) {
      i += 1
      continue
    }

    // Fenced code block.
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim()
      const codeLines: string[] = []
      i += 1
      while (i < lines.length && !(lines[i] ?? '').trim().startsWith('```')) {
        codeLines.push(lines[i] ?? '')
        i += 1
      }
      if (i < lines.length) i += 1
      const rawCode = codeLines.join('\n')
      if (lang.toLowerCase() === 'mermaid') {
        blocks.push(<MermaidBlock key={`mermaid-${i}`} code={rawCode} />)
      } else {
        blocks.push(
          <pre key={`code-${i}`} data-lang={lang || undefined}>
            <code>{rawCode}</code>
          </pre>,
        )
      }
      continue
    }

    // Horizontal rule.
    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      blocks.push(<hr key={`hr-${i}`} />)
      i += 1
      continue
    }

    // ATX headings.
    const heading = line.match(/^(#{1,4})\s+(.+)$/)
    if (heading && heading[1] && heading[2]) {
      const level = heading[1].length
      const contentNodes = renderInline(heading[2], `h-${i}`)
      if (level === 1) blocks.push(<h1 key={`h-${i}`}>{contentNodes}</h1>)
      else if (level === 2) blocks.push(<h2 key={`h-${i}`}>{contentNodes}</h2>)
      else if (level === 3) blocks.push(<h3 key={`h-${i}`}>{contentNodes}</h3>)
      else blocks.push(<h4 key={`h-${i}`}>{contentNodes}</h4>)
      i += 1
      continue
    }

    // Markdown table.
    const headerCells = splitTableCells(line)
    if (headerCells && i + 1 < lines.length) {
      const nextCells = splitTableCells(lines[i + 1] ?? '')
      if (nextCells && isTableSeparator(nextCells)) {
        const tableKey = `tbl-${i}`
        i += 2
        const rows: string[][] = []
        while (i < lines.length) {
          const rowCells = splitTableCells(lines[i] ?? '')
          if (!rowCells) break
          rows.push(rowCells)
          i += 1
        }
        blocks.push(
          <div key={tableKey} style={{ overflowX: 'auto' }}>
            <table>
              <thead>
                <tr>
                  {headerCells.map((cell, colIdx) => (
                    <th key={`${tableKey}-h-${colIdx}`}>{renderInline(cell, `${tableKey}-h-${colIdx}`)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, rowIdx) => (
                  <tr key={`${tableKey}-r-${rowIdx}`}>
                    {row.map((cell, colIdx) => (
                      <td key={`${tableKey}-r-${rowIdx}-c-${colIdx}`}>
                        {renderInline(cell, `${tableKey}-r-${rowIdx}-c-${colIdx}`)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>,
        )
        continue
      }
    }

    // Blockquote.
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = []
      const quoteKey = `q-${i}`
      while (i < lines.length) {
        const current = (lines[i] ?? '').trim()
        if (!current.startsWith('>')) break
        quoteLines.push(current.replace(/^>\s?/, ''))
        i += 1
      }
      blocks.push(<blockquote key={quoteKey}>{renderInline(quoteLines.join(' '), quoteKey)}</blockquote>)
      continue
    }

    // Unordered list.
    if (/^[-*]\s+/.test(trimmed)) {
      const listKey = `ul-${i}`
      const items: string[] = []
      while (i < lines.length) {
        const current = (lines[i] ?? '').trim()
        if (!/^[-*]\s+/.test(current)) break
        items.push(current.replace(/^[-*]\s+/, ''))
        i += 1
      }
      blocks.push(
        <ul key={listKey}>
          {items.map((item, idx) => (
            <li key={`${listKey}-${idx}`}>{renderInline(item, `${listKey}-${idx}`)}</li>
          ))}
        </ul>,
      )
      continue
    }

    // Ordered list.
    if (/^\d+\.\s+/.test(trimmed)) {
      const listKey = `ol-${i}`
      const items: string[] = []
      while (i < lines.length) {
        const current = (lines[i] ?? '').trim()
        if (!/^\d+\.\s+/.test(current)) break
        items.push(current.replace(/^\d+\.\s+/, ''))
        i += 1
      }
      blocks.push(
        <ol key={listKey}>
          {items.map((item, idx) => (
            <li key={`${listKey}-${idx}`}>{renderInline(item, `${listKey}-${idx}`)}</li>
          ))}
        </ol>,
      )
      continue
    }

    // Paragraph (collapse consecutive plain lines).
    const paraKey = `p-${i}`
    const paraLines: string[] = [trimmed]
    i += 1
    while (i < lines.length) {
      const current = (lines[i] ?? '').trim()
      if (
        !current
        || current.startsWith('#')
        || current.startsWith('```')
        || current.startsWith('>')
        || current.startsWith('|')
        || /^[-*]\s+/.test(current)
        || /^\d+\.\s+/.test(current)
        || /^(-{3,}|\*{3,})$/.test(current)
      ) {
        break
      }
      paraLines.push(current)
      i += 1
    }
    blocks.push(<p key={paraKey}>{renderInline(paraLines.join(' '), paraKey)}</p>)
  }

  return <div className={className}>{blocks}</div>
}
