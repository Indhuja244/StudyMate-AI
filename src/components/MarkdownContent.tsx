import { memo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Check, Copy } from 'lucide-react';

const REMARK_PLUGINS = [remarkGfm];

interface CodeBlockProps {
  language: string;
  code: string;
}

function CodeBlock({ language, code }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="my-4 rounded-2xl overflow-hidden border border-slate-200 dark:border-[#F5DAC3]/15 bg-[#120911] text-[#FAF5F2]">
      <div className="flex items-center justify-between px-4 py-2 bg-[#1B0E18] border-b border-[#F5DAC3]/10">
        <span className="text-xs font-mono text-[#BFAFB4]">
          {language || 'text'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#EAD8D4] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>Copy code</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-4 overflow-x-auto text-[13px] leading-relaxed font-mono">
        <code>{code}</code>
      </pre>
    </div>
  );
}

interface MarkdownContentProps {
  content: string;
}

export const MarkdownContent = memo(function MarkdownContent({
  content,
}: MarkdownContentProps) {
  return (
    <div className="space-y-3 text-[15px] leading-[1.65] text-slate-700 dark:text-[#EAD8D4]">
      <ReactMarkdown
        remarkPlugins={REMARK_PLUGINS}
        components={{
          h3: ({ children }) => (
            <h3 className="text-[17px] font-semibold text-slate-900 dark:text-[#FAF5F2] pt-1 first:pt-0">
              {children}
            </h3>
          ),
          h4: ({ children }) => (
            <h4 className="text-[15px] font-semibold text-slate-900 dark:text-[#FAF5F2] pt-2">
              {children}
            </h4>
          ),
          p: ({ children }) => <p className="leading-[1.65]">{children}</p>,
          ul: ({ children }) => (
            <ul className="list-disc pl-5 space-y-1.5">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal pl-5 space-y-1.5">{children}</ol>
          ),
          li: ({ children }) => <li className="pl-0.5">{children}</li>,
          strong: ({ children }) => (
            <strong className="font-semibold text-slate-900 dark:text-[#FAF5F2]">
              {children}
            </strong>
          ),
          blockquote: ({ children }) => (
            <blockquote className="rounded-2xl bg-slate-100/80 dark:bg-white/[0.04] px-4 py-3 text-slate-700 dark:text-[#EAD8D4] border border-slate-200 dark:border-[#F5DAC3]/15">
              {children}
            </blockquote>
          ),
          table: ({ children }) => (
            <div className="my-3 overflow-x-auto rounded-2xl border border-slate-200 dark:border-[#F5DAC3]/15">
              <table className="w-full text-sm text-left border-collapse">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-slate-50 dark:bg-[#241421] text-slate-900 dark:text-[#FAF5F2]">
              {children}
            </thead>
          ),
          th: ({ children }) => (
            <th className="px-3.5 py-2.5 font-semibold border-b border-slate-200 dark:border-[#F5DAC3]/12 whitespace-nowrap">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="px-3.5 py-2.5 border-b border-slate-100 dark:border-[#F5DAC3]/10 text-slate-700 dark:text-[#EAD8D4]">
              {children}
            </td>
          ),
          code: ({ className, children }) => {
            const match = /language-(\w+)/.exec(className || '');
            const text = String(children).replace(/\n$/, '');
            const isBlock = Boolean(match) || text.includes('\n');
            if (isBlock) {
              return <CodeBlock language={match ? match[1] : 'text'} code={text} />;
            }
            return (
              <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#241421] text-[#9E1C3C] dark:text-[#F0AE89] border border-transparent dark:border-[#F5DAC3]/12 font-mono text-[13px]">
                {children}
              </code>
            );
          },
          pre: ({ children }) => <>{children}</>,
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
});
