'use client'

import type { ReactNode } from 'react'
import ReactMarkdown from 'react-markdown'

/**
 * True when a paragraph is the agent's "Remember this:" takeaway.
 *
 * The system prompt requires explanations to end with a line starting
 * `**Remember this:**`, which react-markdown hands us as a paragraph whose
 * first child is a `<strong>`. Matching on the rendered text keeps this
 * working whether the model emits the colon inside or outside the bold.
 */
function isRememberCallout(children: ReactNode): boolean {
  const text = flattenText(children).trimStart().toLowerCase()
  return text.startsWith('remember this')
}

function flattenText(node: ReactNode): string {
  if (node == null || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(flattenText).join('')
  if (typeof node === 'object' && 'props' in node) {
    return flattenText((node as { props: { children?: ReactNode } }).props.children)
  }
  return ''
}

/**
 * The agent's markdown renderer. Shared by both chat surfaces so an explanation
 * looks identical wherever it is rendered.
 */
export function AgentMarkdown({ children }: { children: string }) {
  return (
    <ReactMarkdown
      components={{
        h1: ({ children }) => <AgentHeading>{children}</AgentHeading>,
        h2: ({ children }) => <AgentHeading>{children}</AgentHeading>,
        h3: ({ children }) => <AgentHeading>{children}</AgentHeading>,
        h4: ({ children }) => <AgentHeading>{children}</AgentHeading>,

        p: ({ children }) =>
          isRememberCallout(children) ? (
            <div className="surface surface-accent my-2.5 px-3 py-2.5 text-[13px] leading-relaxed text-foreground">
              {children}
            </div>
          ) : (
            <p className="mb-2 wrap-break-word text-foreground last:mb-0">{children}</p>
          ),

        strong: ({ children }) => (
          <strong className="font-semibold text-foreground">{children}</strong>
        ),
        em: ({ children }) => <em className="text-foreground italic">{children}</em>,

        ul: ({ children }) => <ul className="my-2 list-none space-y-1">{children}</ul>,
        ol: ({ children }) => (
          <ol className="my-2 ml-4 list-outside list-decimal space-y-1 text-foreground">
            {children}
          </ol>
        ),
        li: ({ children }) => (
          <li className="flex items-start gap-2">
            <span className="accent-dot mt-[7px] size-1.5 shrink-0 rounded-full" />
            <span className="min-w-0 wrap-break-word text-foreground">{children}</span>
          </li>
        ),

        // Code must wrap — it can never force the chat column wider.
        code: ({ children }) => (
          <code className="rounded bg-muted px-1 py-0.5 text-xs break-all whitespace-pre-wrap text-foreground">
            {children}
          </code>
        ),
        pre: ({ children }) => (
          <pre className="m-0 max-w-full overflow-x-auto text-xs break-all whitespace-pre-wrap">
            {children}
          </pre>
        ),
      }}
    >
      {children}
    </ReactMarkdown>
  )
}

function AgentHeading({ children }: { children: ReactNode }) {
  return (
    <h3 className="mt-3 mb-1.5 text-[11px] font-semibold tracking-[0.1em] text-muted-foreground uppercase first:mt-0">
      {children}
    </h3>
  )
}
