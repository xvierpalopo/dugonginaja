import { Fragment, type ReactNode } from 'react';

/** A text with `<a>…</a>` or `<b>…</b>` in it; the caller decides what those look like. */
export function rich(text: string, tags: Readonly<Record<string, (inner: string) => ReactNode>>): ReactNode[] {
  return text.split(/(<(\w+)>.*?<\/\2>)/).flatMap((part, i, all) => {
    // The split also returns the tag names on their own.
    if (i % 3 === 2) return [];
    if (i % 3 === 0) return part ? [<Fragment key={i}>{part}</Fragment>] : [];
    const tag = all[i + 1];
    return [<Fragment key={i}>{tags[tag]?.(part.slice(tag.length + 2, -(tag.length + 3))) ?? part}</Fragment>];
  });
}
