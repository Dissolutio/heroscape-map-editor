/** Stable keys for the category pictures, independent of individual pieces. */
export const categoryIconIDs: Record<string, string> = {
  'Trees & plants': 'category-trees-plants',
  Outcrops: 'category-outcrops',
  'Laur Wall': 'category-laur-wall',
  Structures: 'category-structures',
  Fortress: 'category-fortress',
  Ship: 'category-ship',
  'Ship & Void': 'category-ship-void',
}

export const categoryLabel = (family: string, includeVC: boolean) =>
  family === 'Ship & Void' && !includeVC ? 'Ship' : family
