import type { TreePerson, TreeUnion } from "@/lib/family";

/**
 * Looks for an impossible family link: someone who is their own ancestor.
 *
 * A parent → child edge runs from each partner of a union to each of its children.
 * A union where a partner is also listed as a child of that same union is the
 * smallest such loop (a person cannot be their own parent).
 *
 * Returns the people on the first loop found, in order, or null when the tree is
 * a clean family tree. A person who simply has no parents above them, or a
 * parent who is not connected to the root, is NOT a loop and is not reported.
 */
export function findAncestryLoop(unions: TreeUnion[]): string[] | null {
  const kids = new Map<string, Set<string>>();
  const add = (parent: string, child: string) => {
    if (!parent || !child) return;
    let set = kids.get(parent);
    if (!set) kids.set(parent, (set = new Set()));
    set.add(child);
  };
  for (const u of unions) {
    for (const parent of [u.personAId, u.personBId]) {
      for (const child of u.childrenIds) add(parent, child);
    }
  }

  const WHITE = 0;
  const GREY = 1;
  const BLACK = 2;
  const colour = new Map<string, number>();
  const stack: string[] = [];

  const visit = (id: string): string[] | null => {
    colour.set(id, GREY);
    stack.push(id);
    for (const next of kids.get(id) ?? []) {
      const c = colour.get(next) ?? WHITE;
      if (c === GREY) return [...stack.slice(stack.indexOf(next)), next];
      if (c === WHITE) {
        const found = visit(next);
        if (found) return found;
      }
    }
    stack.pop();
    colour.set(id, BLACK);
    return null;
  };

  for (const id of kids.keys()) {
    if ((colour.get(id) ?? WHITE) === WHITE) {
      const found = visit(id);
      if (found) return found;
    }
  }
  return null;
}

/** "Ana → Cora → Ana", for an error message. */
export function describeLoop(loop: string[], people: TreePerson[]): string {
  const byId = new Map(people.map((p) => [p.id, p.fullName]));
  return loop.map((id) => byId.get(id) || "someone").join(" → ");
}
