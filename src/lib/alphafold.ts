export interface StructureResidue3D {
  resSeq: number;
  aa: string;
  /** Primary contact coordinate: CB atom, or CA for Glycine / backbone-only models */
  x: number;
  y: number;
  z: number;
  /** Cysteine sulfur atom (SG) when present, used to detect true covalent S-S disulfides */
  sg?: [number, number, number];
  /** Per-residue confidence (AlphaFold pLDDT 0-100 stored in PDB B-factor column) */
  plddt: number;
}

export type SpatialContactKind = 'disulfide' | 'salt_bridge' | 'aromatic' | 'hydrophobic' | 'spatial';

export interface SpatialContact {
  /** 0-based index in the aligned target sequence */
  from: number;
  /** 0-based index in the aligned target sequence */
  to: number;
  /** Euclidean Cβ-Cβ (or Cα for Gly) distance in Ångströms */
  distanceAngstrom: number;
  kind: SpatialContactKind;
  /** Minimum pLDDT across the two contacting residues (0-100) */
  confidence: number;
}

export interface ProteinStructure3D {
  source: 'alphafold' | 'uploaded_pdb';
  modelId: string;
  accession?: string;
  sequence: string;
  globalPlddt?: number;
  residues: StructureResidue3D[];
}

export interface SpatialContactOptions {
  distanceCutoff?: number;
  minSeqSep?: number;
}

const THREE_TO_ONE: Record<string, string> = {
  ALA: 'A',
  ARG: 'R',
  ASN: 'N',
  ASP: 'D',
  CYS: 'C',
  GLN: 'Q',
  GLU: 'E',
  GLY: 'G',
  HIS: 'H',
  HID: 'H',
  HIE: 'H',
  HIP: 'H',
  ILE: 'I',
  LEU: 'L',
  LYS: 'K',
  MET: 'M',
  MSE: 'M',
  PHE: 'F',
  PRO: 'P',
  SER: 'S',
  THR: 'T',
  TRP: 'W',
  TYR: 'Y',
  VAL: 'V',
  SEC: 'C',
  PYL: 'K',
};

const POSITIVE = new Set(['K', 'R', 'H']);
const NEGATIVE = new Set(['D', 'E']);
const AROMATIC = new Set(['F', 'W', 'Y', 'H']);
const HYDROPHOBIC = new Set(['A', 'V', 'I', 'L', 'M', 'F', 'W', 'P']);

/**
 * Checks whether an accession string looks like a UniProtKB protein accession
 * (e.g. P42212, P0CG47, Q9Y261, A0A024RBG1) rather than an NCBI DNA accession.
 */
export function isLikelyUniProtAccession(accession?: string | null): boolean {
  if (!accession) return false;
  const trimmed = accession.trim().toUpperCase();
  if (!trimmed || trimmed.includes('_') || trimmed.includes('.')) return false;
  return /^[OPQ][0-9][A-Z0-9]{3}[0-9](?:-\d+)?$/.test(trimmed) || /^[A-NR-Z][0-9](?:[A-Z][A-Z0-9]{2}[0-9]){1,2}(?:-\d+)?$/.test(trimmed);
}

/**
 * Fast zero-dependency PDB ATOM record parser extracting Cβ (with Cα fallback for Glycine),
 * Cysteine SG atoms, and B-factor / pLDDT scores for the primary protein chain.
 */
export function parsePdbStructure(
  pdbText: string,
  meta: {
    source: 'alphafold' | 'uploaded_pdb';
    modelId: string;
    accession?: string;
    globalPlddt?: number;
  },
): ProteinStructure3D | null {
  const lines = pdbText.split(/\r?\n/);
  let primaryChain: string | null = null;

  interface ResidueDraft {
    resSeq: number;
    aa: string;
    ca?: [number, number, number];
    cb?: [number, number, number];
    sg?: [number, number, number];
    plddt: number;
  }

  const orderedKeys: string[] = [];
  const byKey = new Map<string, ResidueDraft>();

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.length < 54) continue;
    const record = line.slice(0, 6);
    if (record !== 'ATOM  ' && record !== 'HETATM') continue;

    // Ignore alternate conformations other than blank or 'A'
    const altLoc = line[16];
    if (altLoc !== ' ' && altLoc !== 'A' && altLoc !== '1') continue;

    const atomName = line.slice(12, 16).trim();
    if (atomName !== 'CA' && atomName !== 'CB' && atomName !== 'SG') continue;

    const resName = line.slice(17, 20).trim().toUpperCase();
    const aa = THREE_TO_ONE[resName];
    if (!aa) continue;

    const chainId = line[21] || 'A';
    if (primaryChain === null) {
      primaryChain = chainId;
    } else if (chainId !== primaryChain) {
      continue;
    }

    const resSeqStr = line.slice(22, 26).trim();
    const resSeq = Number.parseInt(resSeqStr, 10);
    if (!Number.isFinite(resSeq)) continue;

    const iCode = line[26] || ' ';
    const x = Number.parseFloat(line.slice(30, 38));
    const y = Number.parseFloat(line.slice(38, 46));
    const z = Number.parseFloat(line.slice(46, 54));
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;

    const bFactor = line.length >= 66 ? Number.parseFloat(line.slice(60, 66)) : 80;
    const plddt = Number.isFinite(bFactor) ? bFactor : 80;

    const key = `${resSeq}:${iCode}`;
    let draft = byKey.get(key);
    if (!draft) {
      draft = { resSeq, aa, plddt };
      byKey.set(key, draft);
      orderedKeys.push(key);
    }

    if (atomName === 'CA') {
      draft.ca = [x, y, z];
      draft.plddt = plddt;
    } else if (atomName === 'CB') {
      draft.cb = [x, y, z];
    } else if (atomName === 'SG' && aa === 'C') {
      draft.sg = [x, y, z];
    }
  }

  const residues: StructureResidue3D[] = [];
  for (const key of orderedKeys) {
    const draft = byKey.get(key)!;
    const coord = draft.cb ?? draft.ca;
    if (!coord) continue;
    residues.push({
      resSeq: draft.resSeq,
      aa: draft.aa,
      x: coord[0],
      y: coord[1],
      z: coord[2],
      sg: draft.sg,
      plddt: draft.plddt,
    });
  }

  if (residues.length < 6) return null;

  const sequence = residues.map((r) => r.aa).join('');
  const computedGlobalPlddt =
    meta.globalPlddt ??
    Number((residues.reduce((sum, r) => sum + r.plddt, 0) / residues.length).toFixed(1));

  return {
    source: meta.source,
    modelId: meta.modelId,
    accession: meta.accession,
    sequence,
    globalPlddt: computedGlobalPlddt,
    residues,
  };
}

/**
 * Aligns parsed 3D structure residues onto a 0-based target sequence array.
 * Supports exact matches, domain/monomer excerpts inside full-length UniProt structures
 * (e.g. Ubiquitin monomer in polyubiquitin P0CG47, Rhodopsin N-terminal excerpt),
 * crystal domains inside full sequences, and single-offset/mutant shifts via k-mer seeding.
 */
export function alignStructureToSequence(
  structure: ProteinStructure3D,
  targetSequence: string,
): Array<StructureResidue3D | null> {
  const target = targetSequence.toUpperCase();
  const pdbSeq = structure.sequence.toUpperCase();
  const n = target.length;
  const aligned: Array<StructureResidue3D | null> = new Array(n).fill(null);
  if (n === 0 || structure.residues.length === 0) return aligned;

  const fillWithShift = (pdbStartMinusTargetStart: number): Array<StructureResidue3D | null> => {
    for (let t = 0; t < n; t += 1) {
      const p = t + pdbStartMinusTargetStart;
      if (p >= 0 && p < structure.residues.length) {
        aligned[t] = structure.residues[p];
      }
    }
    return aligned;
  };

  // 1. Exact sequence match
  if (pdbSeq === target) {
    return fillWithShift(0);
  }

  // 2. Target sequence is a contiguous domain / monomer inside the AlphaFold full-length chain
  const subInPdb = pdbSeq.indexOf(target);
  if (subInPdb >= 0) {
    return fillWithShift(subInPdb);
  }

  // 3. PDB structure is a solved domain contained inside a longer target sequence
  const pdbInTarget = target.indexOf(pdbSeq);
  if (pdbInTarget >= 0) {
    return fillWithShift(-pdbInTarget);
  }

  // 4. k-mer seed voting to handle signal peptide offsets, missing terminal Met, or point mutations
  const k = Math.min(8, Math.max(5, Math.floor(Math.min(n, pdbSeq.length) / 4)));
  if (n >= k && pdbSeq.length >= k) {
    const pdbIndex = new Map<string, number[]>();
    for (let p = 0; p <= pdbSeq.length - k; p += 1) {
      const kmer = pdbSeq.slice(p, p + k);
      const list = pdbIndex.get(kmer);
      if (list) list.push(p);
      else pdbIndex.set(kmer, [p]);
    }

    const shiftVotes = new Map<number, number>();
    const stride = Math.max(1, Math.floor(n / 120));
    for (let t = 0; t <= n - k; t += stride) {
      const hits = pdbIndex.get(target.slice(t, t + k));
      if (!hits) continue;
      for (const p of hits) {
        const shift = p - t;
        shiftVotes.set(shift, (shiftVotes.get(shift) ?? 0) + 1);
      }
    }

    let bestShift: number | null = null;
    let bestVotes = 0;
    for (const [shift, votes] of shiftVotes.entries()) {
      if (votes > bestVotes) {
        bestVotes = votes;
        bestShift = shift;
      }
    }

    if (bestShift !== null) {
      let overlap = 0;
      let matches = 0;
      for (let t = 0; t < n; t += 1) {
        const p = t + bestShift;
        if (p >= 0 && p < pdbSeq.length) {
          overlap += 1;
          if (target[t] === pdbSeq[p]) matches += 1;
        }
      }
      if (overlap >= 8 && matches / overlap >= 0.55) {
        return fillWithShift(bestShift);
      }
    }
  }

  return aligned;
}

function classifyContact(
  a: StructureResidue3D,
  b: StructureResidue3D,
  cbDistance: number,
): SpatialContactKind {
  if (a.aa === 'C' && b.aa === 'C') {
    if (a.sg && b.sg) {
      const dx = a.sg[0] - b.sg[0];
      const dy = a.sg[1] - b.sg[1];
      const dz = a.sg[2] - b.sg[2];
      if (dx * dx + dy * dy + dz * dz <= 2.8 * 2.8) {
        return 'disulfide';
      }
    } else if (cbDistance <= 4.8) {
      return 'disulfide';
    }
  }

  if (
    (POSITIVE.has(a.aa) && NEGATIVE.has(b.aa)) ||
    (NEGATIVE.has(a.aa) && POSITIVE.has(b.aa))
  ) {
    return 'salt_bridge';
  }

  if (AROMATIC.has(a.aa) && AROMATIC.has(b.aa)) {
    return 'aromatic';
  }

  if (HYDROPHOBIC.has(a.aa) && HYDROPHOBIC.has(b.aa)) {
    return 'hydrophobic';
  }

  return 'spatial';
}

/**
 * Computes real 3D spatial residue-residue contacts (Cβ-Cβ, Cα for Glycine) from an aligned
 * AlphaFold or uploaded PDB structure.
 */
export function computeSpatialContacts(
  structure: ProteinStructure3D,
  targetSequence: string,
  options: SpatialContactOptions = {},
): SpatialContact[] {
  const cutoff = Math.max(4.5, Math.min(14.0, options.distanceCutoff ?? 8.0));
  const minSep = Math.max(3, Math.min(30, Math.round(options.minSeqSep ?? 6)));
  const cutoffSq = cutoff * cutoff;

  const aligned = alignStructureToSequence(structure, targetSequence);
  const presentIndices: number[] = [];
  for (let i = 0; i < aligned.length; i += 1) {
    if (aligned[i]) presentIndices.push(i);
  }
  if (presentIndices.length < 2) return [];

  const contacts: SpatialContact[] = [];

  for (let idxA = 0; idxA < presentIndices.length; idxA += 1) {
    const i = presentIndices[idxA];
    const a = aligned[i]!;
    for (let idxB = idxA + 1; idxB < presentIndices.length; idxB += 1) {
      const j = presentIndices[idxB];
      if (j - i < minSep) continue;
      const b = aligned[j]!;

      const dx = a.x - b.x;
      if (dx > cutoff || dx < -cutoff) continue;
      const dy = a.y - b.y;
      if (dy > cutoff || dy < -cutoff) continue;
      const dz = a.z - b.z;
      if (dz > cutoff || dz < -cutoff) continue;

      const distSq = dx * dx + dy * dy + dz * dz;
      if (distSq > cutoffSq) continue;

      const distanceAngstrom = Math.sqrt(distSq);
      contacts.push({
        from: i,
        to: j,
        distanceAngstrom,
        kind: classifyContact(a, b, distanceAngstrom),
        confidence: Math.min(a.plddt, b.plddt),
      });
    }
  }

  return contacts;
}

// In-memory caches so revisited proteins / style switches render 3D contacts in 0 ms
const resolvedCache = new Map<string, ProteinStructure3D | null>();
const inflightCache = new Map<string, Promise<ProteinStructure3D | null>>();

export function getCachedAlphaFoldStructure(accession?: string | null): ProteinStructure3D | null | undefined {
  if (!accession) return undefined;
  return resolvedCache.get(accession.trim().toUpperCase());
}

export function clearAlphaFoldCache(): void {
  resolvedCache.clear();
  inflightCache.clear();
}

interface AlphaFoldApiEntry {
  pdbUrl?: string;
  modelEntityId?: string;
  uniprotAccession?: string;
  globalMetricValue?: number;
}

/**
 * Fetches and parses an AlphaFold DB 3D structure on the fly for a UniProt accession.
 * Returns null gracefully if the protein is absent from AlphaFold DB or offline.
 */
export async function fetchAlphaFoldStructure(accession: string): Promise<ProteinStructure3D | null> {
  const clean = accession.trim().toUpperCase();
  if (!isLikelyUniProtAccession(clean)) return null;

  if (resolvedCache.has(clean)) {
    return resolvedCache.get(clean) ?? null;
  }

  const existing = inflightCache.get(clean);
  if (existing) return existing;

  const promise = (async (): Promise<ProteinStructure3D | null> => {
    try {
      const metaRes = await fetch(`https://alphafold.ebi.ac.uk/api/prediction/${encodeURIComponent(clean)}`, {
        headers: { Accept: 'application/json' },
      });
      if (!metaRes.ok) {
        resolvedCache.set(clean, null);
        return null;
      }

      const entries = (await metaRes.json()) as AlphaFoldApiEntry[];
      const first = Array.isArray(entries) ? entries[0] : null;
      const pdbUrl = first?.pdbUrl;
      if (!pdbUrl) {
        resolvedCache.set(clean, null);
        return null;
      }

      const pdbRes = await fetch(pdbUrl);
      if (!pdbRes.ok) {
        resolvedCache.set(clean, null);
        return null;
      }

      const pdbText = await pdbRes.text();
      const parsed = parsePdbStructure(pdbText, {
        source: 'alphafold',
        modelId: first.modelEntityId ?? `AF-${clean}-F1`,
        accession: first.uniprotAccession ?? clean,
        globalPlddt: typeof first.globalMetricValue === 'number' ? first.globalMetricValue : undefined,
      });

      resolvedCache.set(clean, parsed);
      return parsed;
    } catch {
      // Do not poison cache on transient network errors so user can retry later
      return null;
    } finally {
      inflightCache.delete(clean);
    }
  })();

  inflightCache.set(clean, promise);
  return promise;
}
