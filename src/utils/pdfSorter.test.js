import { describe, expect, it } from 'vitest';
import { SORT_ALGORITHMS, sortPdfItems } from './pdfSorter';

function makeItem(name, { size = 1024, lastModified = 1000 } = {}) {
  return {
    id: name,
    file: { name, size, lastModified },
  };
}

describe('pdfSorter algorithms', () => {
  it('defines Option 1 as Custom Numeric (Default) followed by 8 additional algorithms', () => {
    expect(SORT_ALGORITHMS).toHaveLength(9);
    expect(SORT_ALGORITHMS[0].id).toBe('custom-numeric');
    expect(SORT_ALGORITHMS[0].number).toBe(1);
    expect(SORT_ALGORITHMS[0].label).toBe('Custom Numeric (Default)');
  });

  it('Option 1 (custom-numeric) sorts by first number in filename, unnumbered files last, and natural tiebreaker', () => {
    const input = [
      makeItem('appendix.pdf'),
      makeItem('doc_10.pdf'),
      makeItem('part2_b.pdf'),
      makeItem('part2_a.pdf'),
      makeItem('file1.pdf'),
    ];
    const originalNames = input.map((i) => i.file.name);

    const sorted = sortPdfItems(input, 'custom-numeric');
    expect(sorted.map((i) => i.file.name)).toEqual([
      'file1.pdf',
      'part2_a.pdf',
      'part2_b.pdf',
      'doc_10.pdf',
      'appendix.pdf',
    ]);
    // Must not mutate input array
    expect(input.map((i) => i.file.name)).toEqual(originalNames);
  });

  it('Option 2 (natural-asc) and Option 3 (natural-desc) sort naturally A-Z and Z-A', () => {
    const input = [
      makeItem('chapter 10.pdf'),
      makeItem('chapter 2.pdf'),
      makeItem('appendix.pdf'),
    ];

    expect(sortPdfItems(input, 'natural-asc').map((i) => i.file.name)).toEqual([
      'appendix.pdf',
      'chapter 2.pdf',
      'chapter 10.pdf',
    ]);

    expect(sortPdfItems(input, 'natural-desc').map((i) => i.file.name)).toEqual([
      'chapter 10.pdf',
      'chapter 2.pdf',
      'appendix.pdf',
    ]);
  });

  it('Option 4 (custom-numeric-desc) puts highest leading number first and unnumbered files last', () => {
    const input = [
      makeItem('notes.pdf'),
      makeItem('page_2.pdf'),
      makeItem('page_20.pdf'),
      makeItem('page_3.pdf'),
    ];

    expect(sortPdfItems(input, 'custom-numeric-desc').map((i) => i.file.name)).toEqual([
      'page_20.pdf',
      'page_3.pdf',
      'page_2.pdf',
      'notes.pdf',
    ]);
  });

  it('Option 5 & 6 sort by lastModified oldest-first and newest-first', () => {
    const input = [
      makeItem('mid.pdf', { lastModified: 2000 }),
      makeItem('new.pdf', { lastModified: 3000 }),
      makeItem('old.pdf', { lastModified: 1000 }),
    ];

    expect(sortPdfItems(input, 'date-asc').map((i) => i.file.name)).toEqual([
      'old.pdf',
      'mid.pdf',
      'new.pdf',
    ]);
    expect(sortPdfItems(input, 'date-desc').map((i) => i.file.name)).toEqual([
      'new.pdf',
      'mid.pdf',
      'old.pdf',
    ]);
  });

  it('Option 7 & 8 sort by file size smallest-first and largest-first', () => {
    const input = [
      makeItem('medium.pdf', { size: 5000 }),
      makeItem('large.pdf', { size: 20000 }),
      makeItem('small.pdf', { size: 100 }),
    ];

    expect(sortPdfItems(input, 'size-asc').map((i) => i.file.name)).toEqual([
      'small.pdf',
      'medium.pdf',
      'large.pdf',
    ]);
    expect(sortPdfItems(input, 'size-desc').map((i) => i.file.name)).toEqual([
      'large.pdf',
      'medium.pdf',
      'small.pdf',
    ]);
  });

  it('Option 9 (reverse) reverses current order and unknown IDs fall back to Option 1', () => {
    const input = [makeItem('b_2.pdf'), makeItem('a_1.pdf'), makeItem('c_3.pdf')];

    expect(sortPdfItems(input, 'reverse').map((i) => i.file.name)).toEqual([
      'c_3.pdf',
      'a_1.pdf',
      'b_2.pdf',
    ]);
    expect(sortPdfItems(input, 'non-existent').map((i) => i.file.name)).toEqual([
      'a_1.pdf',
      'b_2.pdf',
      'c_3.pdf',
    ]);
  });
});
