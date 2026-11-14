export type CmsTextContent = {
  title?: string;
  description?: string;
  summary?: string;
  supportEmail?: string;
  quickstart?: string;
};

export type CmsFaqItem = { q: string; a: string };
export type CmsPricingTier = { price: number; coins: number };
export type CmsBlogPost = { title: string; excerpt?: string; body: string; publishedAt?: string };
export type CmsBlogContent = { title?: string; description?: string; posts?: CmsBlogPost[] };
export type CmsLink = { label: string; href: string };
export type CmsNavigationContent = { brand?: string; secondaryLinks?: CmsLink[] };
export type CmsFooterContent = {
  rightsName?: string;
  description?: string;
  tagline?: string;
  allRightsReserved?: string;
  columns?: Array<{ heading: string; links: CmsLink[] }>;
};

export function safeCmsLinks(value: unknown): CmsLink[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is CmsLink => (
    typeof item?.label === 'string' && typeof item?.href === 'string'
    && item.href.startsWith('/') && !item.href.startsWith('//')
  ));
}
