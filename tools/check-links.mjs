/* ============================================================
   check-links.mjs — быстрая проверка целостности сайта.

   Что проверяет:
   1) все внутренние ссылки href и src ведут на существующие файлы;
   2) якоря #id существуют на целевой странице;
   3) у <img> заполнен alt, у <html> указан lang;
   4) нет пустых href и href="#".

   Запуск:  node tools/check-links.mjs
   ============================================================ */

import { promises as fs, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

const entries = await fs.readdir(root);
const pages = entries.filter((f) => f.endsWith('.html'));

let errors = 0;
let warnings = 0;

const say = (kind, file, msg) => {
  if (kind === 'err') errors++;
  else warnings++;
  console.log(`  [${kind === 'err' ? 'ОШИБКА' : 'предупр.'}] ${file}: ${msg}`);
};

/** Существует ли файл внутри проекта (путь может быть вложенным). */
function resolveExists(relPath) {
  const decoded = decodeURIComponent(relPath).replace(/[/\\]+/g, path.sep);
  const full = path.join(root, decoded);
  return existsSync(full);
}

/** Все id на странице — для проверки якорей. */
async function collectIds(file) {
  const html = await fs.readFile(path.join(root, file), 'utf8');
  const ids = new Set();
  for (const m of html.matchAll(/\sid="([^"]+)"/g)) ids.add(m[1]);
  return ids;
}

const idsByPage = new Map();
for (const page of pages) idsByPage.set(page, await collectIds(page));

for (const page of pages) {
  const html = await fs.readFile(path.join(root, page), 'utf8');

  if (!/<html[^>]+lang="ru"/.test(html)) say('err', page, 'не указан lang="ru" у <html>');

  for (const m of html.matchAll(/<img\b[^>]*>/g)) {
    const tag = m[0];
    if (!/\salt="[^"]*"/.test(tag)) {
      const src = (tag.match(/src="([^"]*)"/) || [])[1] || '?';
      say('err', page, `<img> без alt: ${src}`);
    }
  }

  for (const m of html.matchAll(/\s(?:href|src)="([^"]*)"/g)) {
    const raw = m[1];

    if (raw === '') {
      say('err', page, 'пустой атрибут href/src');
      continue;
    }
    if (raw === '#') {
      say('warn', page, 'ссылка-заглушка href="#"');
      continue;
    }
    if (/^(https?:|mailto:|tel:|javascript:|data:)/.test(raw)) continue;

    const [pathPart, hash] = raw.split('#');
    const clean = pathPart.split('?')[0];

    if (clean === '') {
      if (hash && !idsByPage.get(page).has(hash)) {
        say('err', page, `нет якоря #${hash} на этой странице`);
      }
      continue;
    }

    if (!resolveExists(clean)) {
      say('err', page, `файл не найден: ${clean}`);
      continue;
    }

    if (hash && clean.endsWith('.html')) {
      const targetName = path.basename(clean);
      const target = idsByPage.get(targetName);
      if (target && !target.has(hash)) {
        say('err', page, `на ${targetName} нет якоря #${hash}`);
      }
    }
  }

  // Пустой текст ссылки при отсутствии aria-label — проблема доступности
  for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)) {
    const attrs = m[1];
    const text = m[2].replace(/<[^>]+>/g, '').trim();
    if (!text && !/aria-label="[^"]+"/.test(attrs)) {
      say('warn', page, '<a> без текста и без aria-label');
    }
  }
}

console.log(
  `\nПроверено страниц: ${pages.length}. Ошибок: ${errors}, предупреждений: ${warnings}.`
);
process.exit(errors > 0 ? 1 : 0);
