import { describe, expect, it } from 'vitest';
import {
  alignStructureToSequence,
  computeSpatialContacts,
  isLikelyUniProtAccession,
  parsePdbStructure,
} from './alphafold';

function pdbAtomLine(
  serial: number,
  atomName: string,
  resName: string,
  chain: string,
  resSeq: number,
  x: number,
  y: number,
  z: number,
  plddt = 92.5,
): string {
  const s = String(serial).padStart(5, ' ');
  const a = atomName.length === 4 ? atomName : ` ${atomName.padEnd(3, ' ')}`;
  const r = resName.padStart(3, ' ');
  const n = String(resSeq).padStart(4, ' ');
  const xs = x.toFixed(3).padStart(8, ' ');
  const ys = y.toFixed(3).padStart(8, ' ');
  const zs = z.toFixed(3).padStart(8, ' ');
  const bs = plddt.toFixed(2).padStart(6, ' ');
  return `ATOM  ${s} ${a} ${r} ${chain}${n}    ${xs}${ys}${zs}  1.00${bs}           C  `;
}

// Synthetic 12-residue folded hairpin:
// Res 1 (CYS) & Res 10 (CYS) form a true covalent disulfide (SG-SG = 2.05 Å)
// Res 2 (LYS) & Res 9 (ASP) form a 3D salt bridge (CB-CB = 5.0 Å)
// Res 3 (GLY) has only CA and sits 6.0 Å from Res 11 (PHE)
const MINI_HAIRPIN_PDB = [
  pdbAtomLine(1, 'CA', 'CYS', 'A', 1, 0, 0, 0, 95),
  pdbAtomLine(2, 'CB', 'CYS', 'A', 1, 0, 0, 1, 95),
  pdbAtomLine(3, 'SG', 'CYS', 'A', 1, 0, 0, 2.5, 95),
  pdbAtomLine(4, 'CA', 'LYS', 'A', 2, 3.8, 0, 0, 94),
  pdbAtomLine(5, 'CB', 'LYS', 'A', 2, 3.8, 1.0, 0, 94),
  pdbAtomLine(6, 'CA', 'GLY', 'A', 3, 7.6, 0, 0, 90),
  pdbAtomLine(7, 'CB', 'ALA', 'A', 4, 15, 0, 0, 88),
  pdbAtomLine(8, 'CB', 'VAL', 'A', 5, 22, 0, 0, 86),
  pdbAtomLine(9, 'CB', 'LEU', 'A', 6, 29, 0, 0, 85),
  pdbAtomLine(10, 'CB', 'SER', 'A', 7, 29, 8, 0, 84),
  pdbAtomLine(11, 'CB', 'THR', 'A', 8, 22, 8, 0, 86),
  pdbAtomLine(12, 'CA', 'ASP', 'A', 9, 3.8, 6.0, 0, 93),
  pdbAtomLine(13, 'CB', 'ASP', 'A', 9, 3.8, 6.0, 0, 93),
  pdbAtomLine(14, 'CA', 'CYS', 'A', 10, 0, 3.5, 0, 96),
  pdbAtomLine(15, 'CB', 'CYS', 'A', 10, 0, 3.5, 1, 96),
  pdbAtomLine(16, 'SG', 'CYS', 'A', 10, 0, 2.05, 2.5, 96),
  pdbAtomLine(17, 'CB', 'PHE', 'A', 11, 7.6, 6.0, 0, 91),
  pdbAtomLine(18, 'CB', 'TRP', 'A', 12, 7.6, 12.5, 0, 89),
].join('\n');

describe('alphafold 3D structure & spatial contacts', () => {
  it('recognizes UniProt accessions vs NCBI nucleotide accessions', () => {
    expect(isLikelyUniProtAccession('P42212')).toBe(true);
    expect(isLikelyUniProtAccession('P0CG47')).toBe(true);
    expect(isLikelyUniProtAccession('A0A024RBG1')).toBe(true);
    expect(isLikelyUniProtAccession('NM_000546.6')).toBe(false);
    expect(isLikelyUniProtAccession('L29345.1')).toBe(false);
    expect(isLikelyUniProtAccession('')).toBe(false);
  });

  it('parses PDB CB/CA/SG atoms and pLDDT accurately', () => {
    const structure = parsePdbStructure(MINI_HAIRPIN_PDB, {
      source: 'alphafold',
      modelId: 'AF-TEST-F1',
      accession: 'P00001',
    });
    expect(structure).not.toBeNull();
    expect(structure!.sequence).toBe('CKGAVLSTDCFW');
    expect(structure!.residues.length).toBe(12);
    // Residue 1 uses CB (0,0,1) and retains SG (0,0,2.5)
    expect(structure!.residues[0].z).toBe(1);
    expect(structure!.residues[0].sg).toEqual([0, 0, 2.5]);
    // Residue 3 (GLY) falls back cleanly to CA
    expect(structure!.residues[2].aa).toBe('G');
    expect(structure!.residues[2].x).toBe(7.6);
  });

  it('computes real 3D disulfide, salt bridge, and spatial contacts honoring cutoff & sequence separation', () => {
    const structure = parsePdbStructure(MINI_HAIRPIN_PDB, {
      source: 'alphafold',
      modelId: 'AF-TEST-F1',
    })!;

    const contacts = computeSpatialContacts(structure, 'CKGAVLSTDCFW', {
      distanceCutoff: 8.0,
      minSeqSep: 6,
    });

    const disulfide = contacts.find((c) => c.from === 0 && c.to === 9);
    expect(disulfide).toBeDefined();
    expect(disulfide!.kind).toBe('disulfide');
    expect(disulfide!.distanceAngstrom).toBeCloseTo(3.5, 2);

    const saltBridge = contacts.find((c) => c.from === 1 && c.to === 8);
    expect(saltBridge).toBeDefined();
    expect(saltBridge!.kind).toBe('salt_bridge');
    expect(saltBridge!.distanceAngstrom).toBeCloseTo(5.0, 2);

    const glyPhe = contacts.find((c) => c.from === 2 && c.to === 10);
    expect(glyPhe).toBeDefined();
    expect(glyPhe!.distanceAngstrom).toBeCloseTo(6.0, 2);

    // Distant residue pair (0 vs 5, 29 Å apart) must not appear
    expect(contacts.find((c) => c.from === 0 && c.to === 5)).toBeUndefined();

    // Tightening cutoff to 4.5 Å keeps disulfide (3.5 Å) but excludes 5.0 Å salt bridge
    const tight = computeSpatialContacts(structure, 'CKGAVLSTDCFW', {
      distanceCutoff: 4.5,
      minSeqSep: 6,
    });
    expect(tight.some((c) => c.from === 0 && c.to === 9)).toBe(true);
    expect(tight.some((c) => c.from === 1 && c.to === 8)).toBe(false);
  });

  it('aligns a subsequence/domain cleanly against a larger full-length AlphaFold structure', () => {
    const structure = parsePdbStructure(MINI_HAIRPIN_PDB, {
      source: 'alphafold',
      modelId: 'AF-TEST-F1',
    })!;

    // Excerpt starting at residue 2 ('KGAVLSTDCFW')
    const aligned = alignStructureToSequence(structure, 'KGAVLSTDCFW');
    expect(aligned.length).toBe(11);
    expect(aligned[0]?.aa).toBe('K');
    expect(aligned[7]?.aa).toBe('D');
    expect(aligned[8]?.aa).toBe('C');

    // Salt bridge K(0)-D(7) should still be found at the shifted indices
    const contacts = computeSpatialContacts(structure, 'KGAVLSTDCFW', {
      distanceCutoff: 8.0,
      minSeqSep: 6,
    });
    expect(contacts.some((c) => c.from === 0 && c.to === 7 && c.kind === 'salt_bridge')).toBe(true);
  });
});
