import { describe, expect, it } from 'vitest';
import {
  assemble,
  blocksFromLines,
  blocksFromOcrText,
  isMarginal,
  joinLines,
  linesFromRuns,
  marginalLines,
  readingOrder,
  type Line,
  type PageLines,
} from './reflow';

const run = (str: string, x: number, y: number, width = str.length * 5, fontSize = 10) => ({ str, x, y, width, fontSize });
const line = (text: string, y: number, x = 50, right = 500, fontSize = 10): Line => ({ text, x, right, y, fontSize });

describe('linesFromRuns', () => {
  it('joins runs on one baseline and adds spaces at gaps', () => {
    const lines = linesFromRuns([run('world', 90, 100), run('Hello', 50, 100.5, 30), run('Next', 50, 114)]);
    expect(lines.map((l) => l.text)).toEqual(['Hello world', 'Next']);
  });

  it('does not add a space between touching runs', () => {
    expect(linesFromRuns([run('Hel', 50, 100, 15), run('lo', 65, 100)])[0].text).toBe('Hello');
  });
});

describe('joinLines', () => {
  it('rejoins hyphenated words', () => {
    expect(joinLines(['an extra-', 'ordinary day'])).toBe('an extraordinary day');
  });

  it('keeps real hyphens before capitals', () => {
    expect(joinLines(['the Franco-', 'Prussian war'])).toBe('the Franco- Prussian war');
  });
});

describe('blocksFromLines', () => {
  it('splits paragraphs on short last lines and extra spacing, and finds headings', () => {
    const lines = [
      line('Chapter One', 60, 50, 200, 16),
      line('It was a bright cold day in April, and the clocks', 90),
      line('were striking thirteen.', 102, 50, 180),
      line('Winston Smith, his chin nuzzled into his breast in an', 114),
      line('effort to escape the vile wind, slipped quickly.', 126, 50, 480),
      line('A new paragraph after a gap begins right here.', 150),
    ];
    expect(blocksFromLines(lines, 10)).toEqual([
      { kind: 'h', text: 'Chapter One' },
      { kind: 'p', text: 'It was a bright cold day in April, and the clocks were striking thirteen.' },
      {
        kind: 'p',
        text: 'Winston Smith, his chin nuzzled into his breast in an effort to escape the vile wind, slipped quickly.',
      },
      { kind: 'p', text: 'A new paragraph after a gap begins right here.' },
    ]);
  });
});

describe('headers and footers', () => {
  const page = (n: number): PageLines => ({
    width: 600,
    height: 800,
    lines: [line(`My Book — Chapter ${n}`, 20), line('Body text that is different on every page ' + n, 400), line(String(n), 780)],
  });

  it('drops repeated running heads and page numbers', () => {
    const pages = [1, 2, 3, 4, 5].map(page);
    const repeated = marginalLines(pages);
    const kept = pages[2].lines.filter((l) => !isMarginal(l, pages[2], repeated)).map((l) => l.text);
    expect(kept).toEqual(['Body text that is different on every page 3']);
  });
});

describe('readingOrder', () => {
  it('reads two columns left then right', () => {
    const left = [100, 112, 124, 136].map((y) => line(`L${y}`, y, 50, 280));
    const right = [100, 112, 124, 136].map((y) => line(`R${y}`, y, 320, 550));
    const interleaved = [...left, ...right].sort((a, b) => a.y - b.y);
    const order = readingOrder({ width: 600, height: 800, lines: interleaved }).flat().map((l) => l.text);
    expect(order).toEqual([...left, ...right].map((l) => l.text));
  });
});

describe('OCR text and assembly', () => {
  it('splits OCR output on blank lines', () => {
    expect(blocksFromOcrText('First line\nwraps here.\n\nSecond para-\ngraph.')).toEqual([
      { kind: 'p', text: 'First line wraps here.' },
      { kind: 'p', text: 'Second paragraph.' },
    ]);
  });

  it('merges a paragraph split across pages and maps pages to blocks', () => {
    const result = assemble([
      [{ kind: 'p', text: 'Ends a sentence.' }, { kind: 'p', text: 'Carries on to the' }],
      [{ kind: 'p', text: 'next page.' }, { kind: 'p', text: 'New one.' }],
    ]);
    expect(result.html).toBe('<p>Ends a sentence.</p><p>Carries on to the next page.</p><p>New one.</p>');
    expect(result.firstBlockForPage).toEqual([0, 1]);
  });

  it('escapes HTML in the text', () => {
    expect(assemble([[{ kind: 'p', text: '<b>&' }]]).html).toBe('<p>&lt;b&gt;&amp;</p>');
  });
});
