/**
 * Available sorting algorithms for PDF queue items ({ id, file }).
 * Option 1 ('custom-numeric') preserves the original website algorithm verbatim.
 */

const compareNatural = (a, b) =>
  a.file.name.localeCompare(b.file.name, undefined, {
    numeric: true,
    sensitivity: 'base',
  });

const getFirstNumber = (name) => {
  const match = name.match(/\d+/);
  return match ? parseInt(match[0], 10) : Infinity;
};

export const SORT_ALGORITHMS = [
  {
    id: 'custom-numeric',
    number: 1,
    label: 'Custom Numeric (Default)',
    description: 'Uses the first number in each filename, then natural name order.',
    sort: (items) =>
      [...items].sort((a, b) => {
        const numA = getFirstNumber(a.file.name);
        const numB = getFirstNumber(b.file.name);

        if (numA !== numB) {
          return numA - numB;
        }
        return compareNatural(a, b);
      }),
  },
  {
    id: 'natural-asc',
    number: 2,
    label: 'Natural Name (A - Z)',
    description: 'Alphabetical & smart multi-digit order (e.g. Ch 2 before Ch 10).',
    sort: (items) => [...items].sort(compareNatural),
  },
  {
    id: 'natural-desc',
    number: 3,
    label: 'Natural Name (Z - A)',
    description: 'Reverse alphabetical & smart multi-digit filename order.',
    sort: (items) => [...items].sort((a, b) => compareNatural(b, a)),
  },
  {
    id: 'custom-numeric-desc',
    number: 4,
    label: 'Custom Numeric (High - Low)',
    description: 'Highest leading filename number first; unnumbered files last.',
    sort: (items) =>
      [...items].sort((a, b) => {
        const numA = getFirstNumber(a.file.name);
        const numB = getFirstNumber(b.file.name);

        if (numA !== numB) {
          if (numA === Infinity) return 1;
          if (numB === Infinity) return -1;
          return numB - numA;
        }
        return compareNatural(b, a);
      }),
  },
  {
    id: 'date-asc',
    number: 5,
    label: 'Date Modified (Oldest First)',
    description: 'Orders files from oldest modified timestamp to newest.',
    sort: (items) =>
      [...items].sort((a, b) => {
        const diff = (a.file.lastModified || 0) - (b.file.lastModified || 0);
        return diff !== 0 ? diff : compareNatural(a, b);
      }),
  },
  {
    id: 'date-desc',
    number: 6,
    label: 'Date Modified (Newest First)',
    description: 'Orders files from newest modified timestamp to oldest.',
    sort: (items) =>
      [...items].sort((a, b) => {
        const diff = (b.file.lastModified || 0) - (a.file.lastModified || 0);
        return diff !== 0 ? diff : compareNatural(a, b);
      }),
  },
  {
    id: 'size-asc',
    number: 7,
    label: 'File Size (Smallest First)',
    description: 'Places smallest PDF files first, largest files last.',
    sort: (items) =>
      [...items].sort((a, b) => {
        const diff = a.file.size - b.file.size;
        return diff !== 0 ? diff : compareNatural(a, b);
      }),
  },
  {
    id: 'size-desc',
    number: 8,
    label: 'File Size (Largest First)',
    description: 'Places largest PDF files first, smallest files last.',
    sort: (items) =>
      [...items].sort((a, b) => {
        const diff = b.file.size - a.file.size;
        return diff !== 0 ? diff : compareNatural(a, b);
      }),
  },
  {
    id: 'reverse',
    number: 9,
    label: 'Reverse Current Order',
    description: 'Flips the current list order top-to-bottom.',
    sort: (items) => [...items].reverse(),
  },
];

const SORT_MAP = Object.fromEntries(SORT_ALGORITHMS.map((algo) => [algo.id, algo]));

export function sortPdfItems(items, algorithmId = 'custom-numeric') {
  const algorithm = SORT_MAP[algorithmId] || SORT_ALGORITHMS[0];
  return algorithm.sort(items);
}
