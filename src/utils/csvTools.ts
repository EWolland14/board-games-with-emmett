import type { Game } from '../types/models';

/** Parses RFC-4180 style CSV text (handles quoted commas and escaped double quotes). */
export function parseCsvText(csvText: string): { headers: string[]; rows: string[][] } {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  const text = csvText.replace(/^\uFEFF/, ''); // Strip UTF-8 BOM
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(cell.trim());
        cell = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(cell.trim());
        rows.push(row);
        row = [];
        cell = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(cell.trim());
        rows.push(row);
        row = [];
        cell = '';
      } else {
        cell += ch;
      }
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    rows.push(row);
  }

  const nonEmpty = rows.filter((r) => r.some((c) => c.length > 0));
  if (nonEmpty.length === 0) return { headers: [], rows: [] };
  return { headers: nonEmpty[0], rows: nonEmpty.slice(1) };
}

function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/** Exports the games collection as a spreadsheet-ready CSV string. */
export function exportGamesToCsv(games: Game[]): string {
  const headers = [
    'Title',
    'Publisher',
    'Designers',
    'Year',
    'Status',
    'IsExpansion',
    'MinPlayers',
    'MaxPlayers',
    'BestAt',
    'PlaytimeMinutes',
    'Complexity',
    'BoxMinAge',
    'RecommendedAge',
    'Mechanics',
    'Themes',
    'CustomTags',
    'Location',
    'Condition',
    'PurchaseDate',
    'PricePaid',
    'WhereBought',
    'MyRating',
    'BGGRating',
    'BGGRank',
    'BGGId',
    'ShortDescription',
    'Notes',
  ];

  const lines = [headers.join(',')];
  for (const g of games) {
    lines.push(
      [
        g.title,
        g.publisher,
        g.designers.join('; '),
        g.yearPublished ?? '',
        g.status,
        g.isExpansion ? 'Yes' : 'No',
        g.minPlayers,
        g.maxPlayers,
        g.bestPlayerCounts.join('; '),
        g.playtimeMinutes,
        g.complexity ?? '',
        g.boxMinAge ?? '',
        g.recommendedAge ?? '',
        g.mechanics.join('; '),
        g.themes.join('; '),
        g.customTags.join('; '),
        g.location,
        g.condition,
        g.purchaseDate ?? '',
        g.pricePaid ?? '',
        g.whereBought,
        g.myRating ?? '',
        g.bggRating ?? '',
        g.bggRank ?? '',
        g.bggId ?? '',
        g.shortDescription,
        g.notes,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return lines.join('\n');
}

export function triggerFileDownload(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
