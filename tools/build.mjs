/* ============================================================
   build.mjs — сборка страниц из шаблонов.

   Что делает: берёт файлы из tools/src/*.html, подставляет
   общие блоки (спрайт иконок, шапку, подвал, год) и записывает
   готовые страницы в корень проекта.

   Зачем: шапка и подвал одинаковы на 8 страницах. Правка в одном
   месте вместо восьми. Итоговые HTML-файлы полностью автономны —
   в них нет ни одной серверной вставки, только готовый код,
   поэтому сайт открывается и без сборки, и без сервера.

   Запуск:  node tools/build.mjs
   ============================================================ */

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const partialsDir = path.join(here, 'partials');
const srcDir = path.join(here, 'src');

const read = (p) => fs.readFile(p, 'utf8');

const [sprite, header, footer] = await Promise.all([
  read(path.join(partialsDir, 'sprite.html')),
  read(path.join(partialsDir, 'header.html')),
  read(path.join(partialsDir, 'footer.html')),
]);

const year = String(new Date().getFullYear());

/* ------------------------------------------------------------
   Каталог: XML → JS-файл с данными.
   Нужно, чтобы страница открывалась двойным щелчком по index.html:
   для file:// браузер запрещает fetch() к локальным файлам, но
   обычный <script> подключается без ограничений.
   ------------------------------------------------------------ */
const xmlPath = path.join(root, 'data', 'products.xml');
const xmlText = await fs.readFile(xmlPath, 'utf8');

const dataJs =
  '/* Сгенерировано tools/build.mjs из data/products.xml — не редактировать вручную.\n' +
  '   Резервная копия каталога: позволяет открывать сайт без локального сервера. */\n' +
  'window.ZOO_CATALOG_XML = ' + JSON.stringify(xmlText) + ';\n';

await fs.writeFile(path.join(root, 'data', 'catalog-data.js'), dataJs, 'utf8');
console.log(`  каталог: data/catalog-data.js (${dataJs.length} байт)`);


/** Подсвечивает в меню пункт текущей страницы. */
function withActiveNav(headerHtml, active) {
  if (!active) return headerHtml;

  return headerHtml.replace(
    /class="nav__link([^"]*)" data-nav="([\w-]+)"/g,
    (whole, extra, name) =>
      name === active
        ? `class="nav__link${extra} nav__link--active" data-nav="${name}" aria-current="page"`
        : whole
  );
}

/**
 * Разделы каталога (Кошки, Собаки, …) показываются только внутри каталога:
 * на остальных страницах верхнее меню состоит из «Каталог» и «Акции».
 */
function withCatalogSections(headerHtml, active) {
  if (active === 'catalog') return headerHtml;

  return headerHtml.replace(
    /^[ \t]*<li class="nav__item" data-nav-group="catalog">.*?<\/li>[ \t]*\r?\n/gm,
    ''
  );
}

let pages;

try {
  pages = (await fs.readdir(srcDir)).filter((f) => f.endsWith('.html'));
} catch {
  console.error('Не найдена папка tools/src — нечего собирать.');
  process.exit(1);
}

if (pages.length === 0) {
  console.error('В tools/src нет HTML-файлов.');
  process.exit(1);
}

for (const page of pages) {
  const source = await fs.readFile(path.join(srcDir, page), 'utf8');
  const activeMatch = source.match(/<!--@header:([\w-]+)-->/);
  const active = activeMatch ? activeMatch[1] : '';

  const html = source
    .replace('<!--@sprite-->', sprite)
    .replace(/<!--@header:[\w-]+-->/, withActiveNav(withCatalogSections(header, active), active))
    .replace('<!--@footer-->', footer)
    .replaceAll('<!--@year-->', year);

  const leftovers = html.match(/<!--@\w+/g);
  if (leftovers) {
    console.warn(`  ${page}: не подставлены токены — ${leftovers.join(', ')}`);
  }

  await fs.writeFile(path.join(root, page), html, 'utf8');
  console.log(`  собрано: ${page} (${html.length} байт)`);
}

console.log(`\nГотово: ${pages.length} стр. в корне проекта.`);
