import {
  computeDynamicBranches,
  parseBirthYearNum,
  sortChildIdsByBirthYear,
  type DynamicFirstGenBranch,
  type FamilyTreeConfig,
  type TreePerson,
  type TreeUnion,
} from "@/lib/family";

/**
 * ── the family chart's model ────────────────────────────────────────────────
 *
 * Pure functions (no React) so the layout and the highlight rules can be tested
 * on their own. The chart is a left-to-right tree built from UNION BLOCKS:
 *
 *   · a block is one marriage (two stacked cards, the marriage link between them)
 *     or one person with no recorded union (a single card)
 *   · the children OF A MARRIAGE hang from the diamond on its marriage link
 *   · a child with only ONE recorded parent connects straight to that parent's
 *     card, never to the marriage link — so a father's son from another
 *     relationship is not drawn as a child of his later wife
 *   · a person with several marriages appears once per marriage; the repeats are
 *     marked so nobody thinks two people share a name. A one-parent union is not
 *     a marriage and never gets a card of its own
 */

export const CARD_W = 208;
export const CARD_H = 62;
export const SPOUSE_GAP = 24; // the channel between the spouse cards; the blood line runs through it
export const ROW_GAP = 14;
export const COL_GAP = 76;
export const PAD = 16;
export const HEADER_H = 30;

export interface ChartIndex {
  peopleById: Map<string, TreePerson>;
  /** unions a person is a PARENT in, earliest marriage first */
  unionsByPerson: Map<string, TreeUnion[]>;
  /** the union a person was born into */
  parentUnionOf: Map<string, TreeUnion>;
  rootUnion: TreeUnion | null;
}

export function buildChartIndex(tree: FamilyTreeConfig): ChartIndex {
  const peopleById = new Map(tree.people.map((p) => [p.id, p]));
  const unionsByPerson = new Map<string, TreeUnion[]>();
  const parentUnionOf = new Map<string, TreeUnion>();

  for (const u of tree.unions) {
    for (const pid of [u.personAId, u.personBId]) {
      if (!pid) continue;
      const list = unionsByPerson.get(pid) ?? [];
      list.push(u);
      unionsByPerson.set(pid, list);
    }
    for (const cid of u.childrenIds) {
      if (!parentUnionOf.has(cid)) parentUnionOf.set(cid, u);
    }
  }
  for (const list of unionsByPerson.values()) {
    list.sort((a, b) => parseBirthYearNum(a.marriedYear) - parseBirthYearNum(b.marriedYear));
  }

  const rootUnion =
    tree.unions.find((u) => u.id === tree.rootUnionId) || tree.unions[0] || null;
  return { peopleById, unionsByPerson, parentUnionOf, rootUnion };
}

export type CardRole = "root" | "blood" | "spouse";

export interface ChartCard {
  person: TreePerson;
  role: CardRole;
  /** this person already appears above, with an earlier partner */
  repeat: boolean;
}

export interface ChartBlock {
  key: string;
  union: TreeUnion | null;
  cards: ChartCard[];
  depth: number;
  children: ChartBlock[];
  /** the union this block's blood person was born into (the incoming blood line) */
  fromUnionId: string | null;
  /** the person the incoming line points at */
  bloodPersonId: string | null;
  /** the line INTO this block leaves its parent's card, not the marriage diamond */
  viaCard: boolean;
  // layout, filled by layoutBlocks
  x: number;
  y: number;
  height: number;
  subtreeTop: number;
  subtreeHeight: number;
}

const blockHeightOf = (cards: number) => (cards >= 2 ? CARD_H * 2 + SPOUSE_GAP : CARD_H);

function makeBlock(init: Partial<ChartBlock> & Pick<ChartBlock, "key" | "cards" | "depth">): ChartBlock {
  return {
    union: null,
    children: [],
    fromUnionId: null,
    bloodPersonId: null,
    viaCard: false,
    x: 0,
    y: 0,
    height: blockHeightOf(init.cards.length),
    subtreeTop: 0,
    subtreeHeight: 0,
    ...init,
  };
}

/** The child blocks of one union, each remembering which union (and which kind of line) it came from. */
function childBlocksOf(
  index: ChartIndex,
  u: TreeUnion,
  depth: number,
  viaCard: boolean,
  seen: Set<string>
): ChartBlock[] {
  const kids = sortChildIdsByBirthYear(u.childrenIds, index.peopleById);
  return kids.flatMap((cid) => blocksForPerson(index, cid, depth, u.id, seen, viaCard));
}

/**
 * The blocks for one blood person.
 *
 *   · one block per MARRIAGE (a union with two recorded parents)
 *   · children of a one-parent union attach to the person's card, inside the
 *     first marriage block — they get no card of their own for the person
 *   · a person with no marriage at all is one block: their card, and any
 *     one-parent children hanging from it
 */
function blocksForPerson(
  index: ChartIndex,
  personId: string,
  depth: number,
  fromUnionId: string | null,
  seen: Set<string>,
  viaCard = false
): ChartBlock[] {
  const person = index.peopleById.get(personId);
  if (!person) return [];
  const unions = index.unionsByPerson.get(personId) ?? [];
  const marriages = unions.filter((u) => u.personAId && u.personBId);
  const oneParent = unions.filter((u) => !(u.personAId && u.personBId));

  // children of the one-parent unions, hanging from the person's own card
  const cardKids = (): ChartBlock[] =>
    oneParent.flatMap((u) => {
      if (seen.has(u.id)) return [];
      seen.add(u.id);
      return childBlocksOf(index, u, depth + 1, true, seen);
    });

  if (marriages.length === 0) {
    const block = makeBlock({
      key: oneParent[0]?.id ?? `solo:${personId}`,
      union: oneParent[0] ?? null,
      cards: [{ person, role: "blood", repeat: false }],
      depth,
      fromUnionId,
      bloodPersonId: personId,
      viaCard,
    });
    block.children = cardKids();
    return [block];
  }

  return marriages.map((u, i) => {
    const spouseId = u.personAId === personId ? u.personBId : u.personAId;
    const spouse = spouseId ? index.peopleById.get(spouseId) : undefined;
    const cards: ChartCard[] = [{ person, role: "blood", repeat: i > 0 }];
    if (spouse) cards.push({ person: spouse, role: "spouse", repeat: false });

    const block = makeBlock({
      key: u.id,
      union: u,
      cards,
      depth,
      // a repeat appearance has no incoming line of its own
      fromUnionId: i === 0 ? fromUnionId : null,
      bloodPersonId: personId,
      viaCard: i === 0 ? viaCard : false,
    });

    if (!seen.has(u.id)) {
      seen.add(u.id);
      // card children sit above the marriage's children, as the card sits above the diamond
      const fromCard = i === 0 ? cardKids() : [];
      block.children = [...fromCard, ...childBlocksOf(index, u, depth + 1, false, seen)];
    }
    return block;
  });
}

/**
 * The chart for ONE first-generation branch: the root couple, then only the
 * lineage of the chosen child. Returns null when the tree has no root union.
 */
export function buildBranchBlocks(
  index: ChartIndex,
  headPersonId: string
): ChartBlock | null {
  const root = index.rootUnion;
  if (!root) return null;
  const a = root.personAId ? index.peopleById.get(root.personAId) : undefined;
  const b = root.personBId ? index.peopleById.get(root.personBId) : undefined;
  const cards: ChartCard[] = [a, b]
    .filter((p): p is TreePerson => Boolean(p))
    .map((person) => ({ person, role: "root" as const, repeat: false }));
  if (cards.length === 0) return null;

  const seen = new Set<string>([root.id]);
  const rootBlock = makeBlock({ key: root.id, union: root, cards, depth: 0 });
  rootBlock.children = blocksForPerson(index, headPersonId, 1, root.id, seen, false);
  return rootBlock;
}

export function stemOffset(block: ChartBlock): number {
  // where the blood line leaves the block: the marriage diamond, or the lone card's middle
  return block.cards.length >= 2 ? CARD_H + SPOUSE_GAP / 2 : CARD_H / 2;
}

/** Where a line INTO this block arrives: the middle of its blood person's card. */
export function entryY(block: ChartBlock): number {
  return block.y + CARD_H / 2;
}

function measure(block: ChartBlock): number {
  const kidsH = block.children.reduce((s, c) => s + measure(c), 0) +
    Math.max(0, block.children.length - 1) * ROW_GAP;
  block.subtreeHeight = Math.max(block.height, kidsH);
  return block.subtreeHeight;
}

function place(block: ChartBlock, top: number) {
  block.x = PAD + block.depth * (CARD_W + COL_GAP);
  block.subtreeTop = top;

  if (block.children.length === 0) {
    block.y = top;
    return;
  }
  const kidsH = block.children.reduce((s, c) => s + c.subtreeHeight, 0) +
    (block.children.length - 1) * ROW_GAP;
  let cursor = top + Math.max(0, (block.subtreeHeight - kidsH) / 2);
  for (const child of block.children) {
    place(child, cursor);
    cursor += child.subtreeHeight + ROW_GAP;
  }
  // hang the block so its marriage diamond sits midway between its first and last child
  const first = entryY(block.children[0]);
  const last = entryY(block.children[block.children.length - 1]);
  const target = (first + last) / 2;
  block.y = Math.max(top, target - stemOffset(block));
}

export interface ChartLayout {
  root: ChartBlock;
  blocks: ChartBlock[];
  width: number;
  height: number;
  maxDepth: number;
}

export function layoutBlocks(root: ChartBlock): ChartLayout {
  measure(root);
  place(root, HEADER_H + PAD);
  const blocks: ChartBlock[] = [];
  let maxDepth = 0;
  let bottom = 0;
  const walk = (b: ChartBlock) => {
    blocks.push(b);
    maxDepth = Math.max(maxDepth, b.depth);
    bottom = Math.max(bottom, b.y + b.height);
    b.children.forEach(walk);
  };
  walk(root);
  return {
    root,
    blocks,
    maxDepth,
    width: PAD * 2 + (maxDepth + 1) * CARD_W + maxDepth * COL_GAP,
    height: bottom + PAD,
  };
}

// ── focus: who is lit when you tap a person ───────────────────────────────────

export interface FocusSets {
  /** the person, their blood ancestors, and the parents of each */
  path: Set<string>;
  /** the person's blood descendants */
  descendants: Set<string>;
  /** `${unionId}>${childId}` edges on the way up to the root */
  pathEdges: Set<string>;
  descendantEdges: Set<string>;
  /** husbands and wives of the person and of their descendants, so they are not dimmed with strangers */
  partners: Set<string>;
}

/**
 * A person who married in has no parents in the tree, so their "line" is their
 * partner's. Returns the partners to start from (none for a progenitor or a
 * blood relative).
 */
function marriedInPartners(index: ChartIndex, personId: string): string[] {
  if (index.parentUnionOf.has(personId)) return [];
  const out: string[] = [];
  for (const u of index.unionsByPerson.get(personId) ?? []) {
    if (u.id === index.rootUnion?.id) return []; // a progenitor
    for (const pid of [u.personAId, u.personBId]) {
      if (pid && pid !== personId) out.push(pid);
    }
  }
  return out;
}

export function computeFocus(index: ChartIndex, personId: string): FocusSets {
  const path = new Set<string>([personId]);
  const pathEdges = new Set<string>();
  const startPartners = marriedInPartners(index, personId);
  for (const pid of startPartners) path.add(pid);
  const queue = [personId, ...startPartners];
  const visited = new Set<string>();
  while (queue.length) {
    const cur = queue.shift()!;
    if (visited.has(cur)) continue;
    visited.add(cur);
    const u = index.parentUnionOf.get(cur);
    if (!u) continue;
    pathEdges.add(`${u.id}>${cur}`);
    for (const pid of [u.personAId, u.personBId]) {
      if (!pid) continue;
      path.add(pid);
      queue.push(pid);
    }
  }

  const descendants = new Set<string>();
  const descendantEdges = new Set<string>();
  const stack = [personId];
  const seenPeople = new Set<string>();
  while (stack.length) {
    const cur = stack.pop()!;
    if (seenPeople.has(cur)) continue;
    seenPeople.add(cur);
    for (const u of index.unionsByPerson.get(cur) ?? []) {
      for (const cid of u.childrenIds) {
        descendants.add(cid);
        descendantEdges.add(`${u.id}>${cid}`);
        stack.push(cid);
      }
    }
  }
  const partners = new Set<string>();
  for (const id of [personId, ...descendants]) {
    for (const u of index.unionsByPerson.get(id) ?? []) {
      for (const pid of [u.personAId, u.personBId]) {
        if (pid && pid !== id && !path.has(pid) && !descendants.has(pid)) partners.add(pid);
      }
    }
  }
  return { path, descendants, pathEdges, descendantEdges, partners };
}

/** Root → … → person, following the blood line up. For the breadcrumb. */
export function bloodChain(index: ChartIndex, personId: string): TreePerson[] {
  // someone who married in follows their partner's line, then appears at the end
  const partner = marriedInPartners(index, personId)[0];
  if (partner) {
    const self = index.peopleById.get(personId);
    return [...bloodChain(index, partner), ...(self ? [self] : [])];
  }
  const chain: TreePerson[] = [];
  const seen = new Set<string>();
  let cur: string | undefined = personId;
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    const p = index.peopleById.get(cur);
    if (!p) break;
    chain.unshift(p);
    const u = index.parentUnionOf.get(cur);
    if (!u || u.id === index.rootUnion?.id) break;
    // prefer the parent who was themselves born into the tree
    const parentIds = [u.personAId, u.personBId].filter(Boolean);
    cur = parentIds.find((id) => index.parentUnionOf.has(id)) ?? parentIds[0];
  }
  return chain;
}

// ── branches: the overview ────────────────────────────────────────────────────

export interface BranchSummary {
  branch: DynamicFirstGenBranch;
  /** blood descendants of the head, plus the head */
  bloodCount: number;
  /** married-in spouses */
  spouseCount: number;
  /** generations below the head, counting the head's own as 0 */
  depth: number;
}

export function summarizeBranches(tree: FamilyTreeConfig): BranchSummary[] {
  const index = buildChartIndex(tree);
  return computeDynamicBranches(tree).map((branch) => {
    const blood = new Set<string>([branch.headPerson.id]);
    let depth = 0;
    const stack: Array<{ id: string; d: number }> = [{ id: branch.headPerson.id, d: 0 }];
    while (stack.length) {
      const { id, d } = stack.pop()!;
      depth = Math.max(depth, d);
      for (const u of index.unionsByPerson.get(id) ?? []) {
        for (const cid of u.childrenIds) {
          if (!blood.has(cid)) {
            blood.add(cid);
            stack.push({ id: cid, d: d + 1 });
          }
        }
      }
    }
    return {
      branch,
      bloodCount: blood.size,
      spouseCount: Math.max(0, branch.descendantPeople.length - blood.size),
      depth,
    };
  });
}

/** personId → the id of the branch (first-gen child) they belong to. Root people are absent. */
export function branchOfEachPerson(tree: FamilyTreeConfig): Map<string, string> {
  const out = new Map<string, string>();
  for (const b of computeDynamicBranches(tree)) {
    for (const p of b.descendantPeople) {
      if (!out.has(p.id)) out.set(p.id, b.id);
    }
  }
  return out;
}
