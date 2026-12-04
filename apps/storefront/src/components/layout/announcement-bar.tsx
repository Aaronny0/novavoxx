import type { Locale } from '@novavox/shared';
import { getAnnouncements } from '@/services/queries';
import { localizeContentUrl } from '@/lib/paths';
import { AnnouncementRotator } from './announcement-rotator';

export async function AnnouncementBar({ locale }: { locale: Locale }) {
  const items = await getAnnouncements(locale).catch(() => []);
  if (!items.length) return null;
  return <AnnouncementRotator items={items.map((a) => ({ id: a.id, text: a.text, href: localizeContentUrl(a.linkUrl, locale) }))} />;
}
