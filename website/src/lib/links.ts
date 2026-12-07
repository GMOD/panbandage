const base = import.meta.env.BASE_URL

export const repo = 'https://github.com/GMOD/panbandage'

export interface SiteLink {
  label: string
  href: string
}

export interface DocPage extends SiteLink {
  slug: string
  body: string
  source: string
  group: DocGroup
}

export const docGroups = ['Guide', 'Reference'] as const
type DocGroup = (typeof docGroups)[number]

export const demo: SiteLink = {
  label: 'Open the demo',
  href: `${base}/demo/`,
}

function doc(
  group: DocGroup,
  slug: string,
  label: string,
  body: string,
): DocPage {
  return {
    group,
    slug,
    label,
    body,
    source: `docs/${slug}.md`,
    href: `${base}/${slug}/`,
  }
}

export const docs = [
  doc(
    'Guide',
    'gallery',
    'Gallery',
    'Figures drawn in panbandage, each described',
  ),
  doc('Guide', 'guide', 'User guide', 'Layouts, haplotypes and genes'),
  doc('Guide', 'walk-files', 'Walk files', 'Opening a region, step by step'),
  doc('Reference', 'links', 'Link reference', 'What a shared link holds'),
  doc(
    'Reference',
    'how-it-works',
    'How it works',
    "Bandage's layout as wasm, walk files and haplotype threads",
  ),
  doc(
    'Reference',
    'differences-from-bandage',
    'Differences from Bandage',
    'What each is for, and what one has that the other lacks',
  ),
  doc(
    'Reference',
    'developing',
    'Developing',
    'Building, testing and deploying',
  ),
]
