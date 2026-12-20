import {TAG_ANCHOR, TAG_MARK, TAG_LINK, TAG_PAD} from '../constants';
import {ParsedTag} from '../model/types';

export function makeAnchorId(): string {
  return 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

export const buildAnchorTag = (id: string) => TAG_ANCHOR + id;
export const buildLinkTag = (id: string) => TAG_LINK + id;
export const buildPadTag = () => TAG_PAD + makeAnchorId();
export const buildMarkTag = (id: string, page: number, nums: number[]) =>
  `${TAG_MARK}${id}:${page}:${[...nums].sort((a, b) => a - b).join(',')}`;

export function parseTag(userData: string | null | undefined): ParsedTag {
  if (!userData) return {kind: 'unknown'};
  if (userData.startsWith(TAG_ANCHOR)) {
    const id = userData.slice(TAG_ANCHOR.length);
    return id ? {kind: 'anchor', id} : {kind: 'unknown'};
  }
  if (userData.startsWith(TAG_LINK)) {
    const id = userData.slice(TAG_LINK.length);
    return id ? {kind: 'link', id} : {kind: 'unknown'};
  }
  if (userData.startsWith(TAG_PAD)) return {kind: 'pad'};
  if (userData.startsWith(TAG_MARK)) {
    const [id, page, nums] = userData.slice(TAG_MARK.length).split(':');
    if (!id) return {kind: 'unknown'};
    const p = Number(page);
    return {
      kind: 'mark', id,
      page: Number.isInteger(p) ? p : -1,
      nums: (nums ?? '').split(',').filter(Boolean).map(Number).filter(Number.isInteger),
    };
  }
  return {kind: 'unknown'};
}
