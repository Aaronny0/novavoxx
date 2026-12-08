import { Fragment, type ReactNode } from 'react';

/**
 * Rendu Markdown minimal et sûr (aucun HTML brut interprété) pour les contenus administrables :
 * titres ##/###, paragraphes, listes « - », citations « > », **gras**, *italique*, [liens](url) http(s) ou relatifs.
 */
export function Markdown({ source }: { source: string }) {
  const blocks = source.replace(/\r\n/g, '\n').split(/\n{2,}/);
  return (
    <div className="prose-nv">
      {blocks.map((b, i) => {
        const block = b.trim();
        if (!block) return null;
        if (block.startsWith('### ')) return <h3 key={i}>{inline(block.slice(4))}</h3>;
        if (block.startsWith('## ')) {
          const [head, ...rest] = block.split('\n');
          return (
            <Fragment key={i}>
              <h2>{inline(head!.slice(3))}</h2>
              {rest.length ? <p>{lines(rest)}</p> : null}
            </Fragment>
          );
        }
        if (block.split('\n').every((l) => /^[-*] /.test(l))) {
          return <ul key={i}>{block.split('\n').map((l, j) => <li key={j}>{inline(l.slice(2))}</li>)}</ul>;
        }
        if (block.split('\n').every((l) => /^\d+\. /.test(l))) {
          return <ol key={i}>{block.split('\n').map((l, j) => <li key={j}>{inline(l.replace(/^\d+\. /, ''))}</li>)}</ol>;
        }
        if (isTable(block)) return <Table key={i} block={block} />;
        if (block.startsWith('> ')) return <blockquote key={i}>{lines(block.split('\n').map((l) => l.replace(/^> ?/, '')))}</blockquote>;
        return <p key={i}>{lines(block.split('\n'))}</p>;
      })}
    </div>
  );
}

/** Tableau « | a | b | » avec ligne de séparation « |---|---| » sous l'en-tête. */
const cells = (l: string) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
function isTable(block: string): boolean {
  const ls = block.split('\n');
  return ls.length >= 2 && ls.every((l) => l.trim().startsWith('|')) && /^\|?\s*:?-{3,}/.test(ls[1]!.trim());
}
function Table({ block }: { block: string }) {
  const [head, , ...rows] = block.split('\n');
  return (
    <div className="table-wrap">
      <table>
        <thead><tr>{cells(head!).map((c, j) => <th key={j} scope="col">{inline(c)}</th>)}</tr></thead>
        <tbody>{rows.map((r, j) => <tr key={j}>{cells(r).map((c, k) => <td key={k}>{inline(c)}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

function lines(ls: string[]): ReactNode {
  return ls.map((l, i) => (
    <Fragment key={i}>
      {i > 0 ? <br /> : null}
      {inline(l)}
    </Fragment>
  ));
}

const TOKEN = /(\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)\s]+\))/g;

function inline(text: string): ReactNode {
  return text.split(TOKEN).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) return <em key={i}>{part.slice(1, -1)}</em>;
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(part);
    if (link) {
      const href = link[2]!;
      const safe = /^(https?:\/\/|\/|mailto:)/.test(href);
      return safe ? (
        <a key={i} href={href} rel={href.startsWith('http') ? 'noopener noreferrer' : undefined}>
          {link[1]}
        </a>
      ) : (
        <Fragment key={i}>{link[1]}</Fragment>
      );
    }
    return <Fragment key={i}>{part}</Fragment>;
  });
}
