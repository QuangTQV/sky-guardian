// Đa ngôn ngữ (tiếng Việt, tiếng Anh). Câu tiếng Việt gốc chính là khoá: code giữ nguyên câu tiếng Việt,
// lớp hiển thị gọi t(câu, tham số) để lấy bản dịch trong lang/en.js. Thiếu bản dịch thì hiện câu gốc.
// Không dùng window/document: game.js chỉ lưu khoá và tham số, hud/main dịch lúc vẽ, nên đổi ngôn ngữ giữa
// chừng là chữ đổi ngay.

import { EN } from './lang/en.js';

export const LANGS = { vi: 'Tiếng Việt', en: 'English' };
let lang = 'vi';

export function setLang(l) {
  lang = LANGS[l] ? l : 'vi';
}
export const getLang = () => lang;

/**
 * Dịch một câu. Tham số {tên} được thay bằng giá trị; giá trị là chuỗi thì cũng được dịch (tên máy bay địch,
 * biệt danh...), là { k, p } thì dịch như một câu lồng.
 */
export function t(s, p) {
  if (s == null) return '';
  if (typeof s === 'object') return t(s.k, s.p);
  let out = lang === 'en' ? EN[s] ?? s : s;
  if (p) {
    out = out.replace(/\{(\w+)\}/g, (_, k) => {
      const v = p[k];
      if (v == null) return '';
      if (typeof v === 'object') return t(v.k, v.p);
      return typeof v === 'string' ? t(v) : String(v);
    });
  }
  return out;
}
