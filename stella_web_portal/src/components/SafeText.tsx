import { tokenizeSafeInlineText } from '../services/githubSync';

interface SafeTextProps {
  text: string;
}

export function SafeText({ text }: SafeTextProps) {
  const tokens = tokenizeSafeInlineText(text);
  return (
    <>
      {tokens.map((tok, idx) =>
        tok.type === 'link' ? (
          <a
            key={idx}
            href={tok.href}
            target="_blank"
            rel="noopener noreferrer"
            className="ss-safe-link"
          >
            {tok.label}
          </a>
        ) : (
          <span key={idx}>{tok.text}</span>
        )
      )}
    </>
  );
}
