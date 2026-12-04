import { Injectable } from '@nestjs/common';
import type { BreadcrumbItem, CategoryNode, Locale } from '@novavox/shared';
import { PrismaService } from '../../database';

interface Row {
  id: string;
  parentId: string | null;
  code: string;
  imageUrl: string | null;
  icon: string | null;
  position: number;
  showOnHome: boolean;
  t: Map<string, { slug: string; name: string; description: string | null; seoTitle: string | null; seoDescription: string | null }>;
}

/**
 * Arborescence des catégories actives, en mémoire (rafraîchie toutes les 30 s ou sur invalidation).
 * Profondeur illimitée : la hiérarchie est reconstruite à partir de parentId.
 */
@Injectable()
export class CategoryTreeService {
  private cache: { at: number; byId: Map<string, Row>; children: Map<string | null, Row[]> } | null = null;
  constructor(private readonly prisma: PrismaService) {}

  invalidate() {
    this.cache = null;
  }

  private async load() {
    if (this.cache && Date.now() - this.cache.at < 30_000) return this.cache;
    const rows = await this.prisma.category.findMany({ where: { status: 'ACTIVE' }, include: { translations: true }, orderBy: [{ position: 'asc' }] });
    const byId = new Map<string, Row>();
    for (const r of rows) {
      byId.set(r.id, { id: r.id, parentId: r.parentId, code: r.code, imageUrl: r.imageUrl, icon: r.icon, position: r.position, showOnHome: r.showOnHome, t: new Map(r.translations.map((t) => [t.locale, t])) });
    }
    const children = new Map<string | null, Row[]>();
    for (const row of byId.values()) {
      // Une catégorie dont le parent est inactif est masquée avec sa branche.
      if (row.parentId && !byId.has(row.parentId)) continue;
      const list = children.get(row.parentId) ?? [];
      list.push(row);
      children.set(row.parentId, list);
    }
    this.cache = { at: Date.now(), byId, children };
    return this.cache;
  }

  private tr(row: Row, locale: Locale) {
    return row.t.get(locale) ?? row.t.get('fr') ?? [...row.t.values()][0];
  }

  private toNode(row: Row, locale: Locale, children: Map<string | null, Row[]>, depth: number): CategoryNode {
    const t = this.tr(row, locale);
    return {
      id: row.id, code: row.code, slug: t?.slug ?? row.code, name: t?.name ?? row.code,
      description: t?.description ?? undefined, imageUrl: row.imageUrl ?? undefined, icon: row.icon ?? undefined,
      children: depth > 0 ? (children.get(row.id) ?? []).map((c) => this.toNode(c, locale, children, depth - 1)) : [],
    };
  }

  async tree(locale: Locale, depth = 10): Promise<CategoryNode[]> {
    const { children } = await this.load();
    return (children.get(null) ?? []).map((r) => this.toNode(r, locale, children, depth));
  }

  async homeCategories(locale: Locale): Promise<CategoryNode[]> {
    const { byId, children } = await this.load();
    return [...byId.values()].filter((r) => r.showOnHome).sort((a, b) => a.position - b.position).map((r) => this.toNode(r, locale, children, 1));
  }

  async bySlug(slug: string, locale: Locale) {
    const { byId, children } = await this.load();
    const row = [...byId.values()].find((r) => r.t.get(locale)?.slug === slug) ?? [...byId.values()].find((r) => [...r.t.values()].some((t) => t.slug === slug));
    if (!row) return null;
    const t = this.tr(row, locale);
    return {
      node: this.toNode(row, locale, children, 1),
      seoTitle: t?.seoTitle ?? undefined,
      seoDescription: t?.seoDescription ?? undefined,
      slugs: Object.fromEntries([...row.t.entries()].map(([l, x]) => [l, x.slug])),
      missingTranslation: !row.t.has(locale),
      breadcrumb: await this.breadcrumb(row.id, locale),
    };
  }

  /** Identifiant de la catégorie et de tous ses ancêtres (du plus proche au plus lointain). */
  async ancestorIds(categoryId: string): Promise<string[]> {
    const { byId } = await this.load();
    const out: string[] = [];
    let cur = byId.get(categoryId);
    let guard = 0;
    while (cur && guard++ < 50) {
      out.push(cur.id);
      cur = cur.parentId ? byId.get(cur.parentId) : undefined;
    }
    return out.length ? out : [categoryId];
  }

  /** Identifiant de la catégorie et de tous ses descendants actifs. */
  async descendantIds(categoryId: string): Promise<string[]> {
    const { children } = await this.load();
    const out: string[] = [];
    const stack = [categoryId];
    while (stack.length) {
      const id = stack.pop()!;
      out.push(id);
      for (const c of children.get(id) ?? []) stack.push(c.id);
    }
    return out;
  }

  async breadcrumb(categoryId: string, locale: Locale): Promise<BreadcrumbItem[]> {
    const { byId } = await this.load();
    const ids = (await this.ancestorIds(categoryId)).reverse();
    return ids.map((id) => {
      const r = byId.get(id);
      const t = r ? this.tr(r, locale) : undefined;
      return { type: 'category' as const, name: t?.name ?? id, slug: t?.slug };
    });
  }

  async nameAndSlug(categoryId: string, locale: Locale) {
    const { byId } = await this.load();
    const r = byId.get(categoryId);
    const t = r ? this.tr(r, locale) : undefined;
    return { id: categoryId, name: t?.name ?? '', slug: t?.slug ?? '' };
  }
}
