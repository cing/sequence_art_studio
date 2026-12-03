import type { UniProtRecord } from '../types';
import { sanitizeSequence, validateSequenceForType } from './sequence-type';

const UNIPROT_JSON_URL = 'https://rest.uniprot.org/uniprotkb';
const UNIPROT_SEARCH_URL = 'https://rest.uniprot.org/uniprotkb/search';
const ACCESSION_PATTERN = /^[A-Z0-9]{6,10}$/i;

export interface UniProtDiscoveryBatch {
  records: UniProtRecord[];
  nextCursorUrl: string | null;
}

export function parseUniProtNextLink(linkHeader: string | null): string | null {
  if (!linkHeader) return null;
  const match = linkHeader.match(/<([^>]+)>;\s*rel="next"/i);
  return match?.[1] ?? null;
}

/**
 * Fetches a page of highly-annotated (5/5), reviewed, 3D-structured human proteins
 * from UniProtKB for continuous unattended Jukebox TV discovery.
 */
export async function fetchHumanDiscoveryBatch(
  nextCursorUrl?: string | null,
  size = 20,
): Promise<UniProtDiscoveryBatch> {
  const url =
    nextCursorUrl ??
    `${UNIPROT_SEARCH_URL}?query=${encodeURIComponent(
      'organism_id:9606 AND reviewed:true AND annotation_score:5 AND structure_3d:true AND length:[70 TO 520]',
    )}&fields=accession,gene_primary,protein_name,organism_name,sequence&size=${size}&format=json`;

  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(`UniProt discovery request failed (${response.status}).`);
  }

  const nextUrl = parseUniProtNextLink(response.headers.get('link'));
  const data = (await response.json()) as { results?: unknown[] };
  const rawResults = Array.isArray(data.results) ? data.results : [];
  const records: UniProtRecord[] = [];

  for (const item of rawResults) {
    try {
      records.push(normalizeUniProtResponse(item));
    } catch {
      /* skip malformed or non-canonical entries cleanly */
    }
  }

  return { records, nextCursorUrl: nextUrl };
}

export function isValidUniProtAccession(input: string): boolean {
  return ACCESSION_PATTERN.test(input.trim());
}

export function normalizeUniProtResponse(payload: unknown): UniProtRecord {
  const source = payload as Record<string, unknown>;
  const accession = String(source.primaryAccession ?? '').trim();

  if (!accession) {
    throw new Error('UniProt response did not include an accession.');
  }

  const proteinDescription = source.proteinDescription as Record<string, unknown> | undefined;
  const recommendedName = proteinDescription?.recommendedName as Record<string, unknown> | undefined;
  const fullName = recommendedName?.fullName as Record<string, unknown> | undefined;

  const genes = Array.isArray(source.genes) ? source.genes as Array<Record<string, unknown>> : [];
  const firstGene = genes[0]?.geneName as Record<string, unknown> | undefined;

  const organism = source.organism as Record<string, unknown> | undefined;
  const sequenceField = source.sequence as Record<string, unknown> | undefined;

  const sequence = sanitizeSequence(String(sequenceField?.value ?? ''));
  const validation = validateSequenceForType(sequence, 'protein');
  if (!sequence || !validation.valid) {
    throw new Error('UniProt response sequence is missing or invalid.');
  }

  return {
    accession,
    proteinName: typeof fullName?.value === 'string' ? fullName.value : undefined,
    geneName: typeof firstGene?.value === 'string' ? firstGene.value : undefined,
    organism: typeof organism?.scientificName === 'string' ? organism.scientificName : undefined,
    sequence,
  };
}

export async function fetchUniProt(accessionInput: string): Promise<UniProtRecord> {
  const accession = accessionInput.trim().toUpperCase();
  if (!isValidUniProtAccession(accession)) {
    throw new Error('Enter a valid UniProt accession (6-10 alphanumeric characters).');
  }

  const response = await fetch(`${UNIPROT_JSON_URL}/${accession}.json`, {
    headers: {
      Accept: 'application/json',
    },
  });

  if (response.status === 404) {
    throw new Error(`No UniProt record found for ${accession}.`);
  }
  if (!response.ok) {
    throw new Error(`UniProt request failed (${response.status}). Please try again.`);
  }

  const data = await response.json();
  return normalizeUniProtResponse(data);
}
