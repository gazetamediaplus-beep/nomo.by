<?php
/**
 * category.php
 * Отдаёт готовый HTML для страницы категории.
 *
 * URL: /category.html?cat=cat-1 (через .htaccess RewriteRule ^category\.html$ /category.php [L,QSA])
 *      или /category.php?cat=cat-1
 */

ini_set('display_errors', '0');
error_reporting(E_ALL);
require_once __DIR__ . '/api/_cache.php';

$root = realpath(__DIR__);
if ($root === false) {
    http_response_code(500);
    header('Content-Type: text/html; charset=utf-8');
    echo 'Не удалось определить корень сайта';
    exit;
}

$dataDir = $root . '/data';
$tplDir  = $root . '/templates';

$categoriesFile = $dataDir . '/categories.json';
$productsFile   = $dataDir . '/products.json';
$tplPath        = $tplDir  . '/category.tpl.html';

$catId = isset($_GET['cat']) ? preg_replace('/[^a-zA-Z0-9\-_]/', '', (string)$_GET['cat']) : '';

if ($catId === '') {
    http_response_code(404);
    header('Content-Type: text/html; charset=utf-8');
    echo '<!DOCTYPE html><html lang="ru"><head><meta charset="UTF-8"><title>Категория не найдена</title></head><body><h1>Категория не найдена</h1><p><a href="/index.html">На главную</a></p></body></html>';
    exit;
}

if (!is_file($categoriesFile)) {
    http_response_code(500);
    echo 'data/categories.json не найден';
    exit;
}
if (!is_file($productsFile)) {
    http_response_code(500);
    echo 'data/products.json не найден';
    exit;
}
if (!is_file($tplPath)) {
    http_response_code(500);
    echo 'templates/category.tpl.html не найден';
    exit;
}

$categories = json_decode(file_get_contents($categoriesFile), true);
$products   = json_decode(file_get_contents($productsFile), true);

if (!is_array($categories) || !is_array($products)) {
    http_response_code(500);
    echo 'Невалидный JSON в data/';
    exit;
}

$category = null;
foreach ($categories as $c) {
    if (isset($c['id']) && $c['id'] === $catId) {
        $category = $c;
        break;
    }
}

if (!$category) {
    http_response_code(404);
    header('Content-Type: text/html; charset=utf-8');
    echo '<!DOCTYPE html><html lang="ru"><head><meta charset="UTF-8"><title>Категория не найдена</title></head><body><h1>Категория не найдена</h1><p><a href="/index.html">На главную</a></p></body></html>';
    exit;
}

function esc($s) {
    return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8');
}

function productUrl(array $p) {
    $map = array(
        'stamp'    => 'product.php?type=stamp',
        'seal'     => 'product.php?type=seal',
        'card'     => 'product.php?type=card',
        'print'    => 'product.php?type=print',
        'booklet'  => 'product.php?type=booklet',
        'brochure' => 'product.php?type=brochure',
        'chip'     => 'product.php?type=chip',
        'paint'    => 'product.php?type=paint',
        'photo'    => 'product.php?type=photo',
        'flyer'    => 'product.php?type=flyer',
    );
    $type = isset($p['productType']) ? $p['productType'] : 'card';
    $base = isset($map[$type]) ? $map[$type] : 'product.php?type=card';
    $id = isset($p['id']) ? $p['id'] : '';
    return $base . '&prod=' . urlencode($id);
}

function renderProductCard(array $p) {
    $url  = esc(productUrl($p));
    $name = esc(isset($p['name']) ? $p['name'] : 'Товар');
    $desc = esc(isset($p['description']) ? $p['description'] : '');
    $image = esc(bm_webp(isset($p['image']) ? $p['image'] : ''));
    $type = isset($p['productType']) ? $p['productType'] : '';
    $basePrice = isset($p['basePrice']) ? (float)$p['basePrice'] : 0;
    $showPrice = in_array($type, array('stamp','seal','chip','paint'), true);
    $priceLabel = $showPrice
        ? 'от ' . number_format($basePrice, 2, '.', '') . ' BYN'
        : 'Рассчитать →';

    $imgHtml = $image !== ''
        ? '<img src="' . $image . '" alt="' . $name . '" loading="lazy">'
        : '<div class="product-img-placeholder">Нет фото</div>';

    return '<a class="product-card" href="' . $url . '">'
        . '<div class="product-img">' . $imgHtml . '</div>'
        . '<div class="product-body">'
        . '<h3>' . $name . '</h3>'
        . '<p>' . $desc . '</p>'
        . '<span class="product-price">' . esc($priceLabel) . '</span>'
        . '</div></a>';
}

$catProducts = array();
foreach ($products as $p) {
    if (isset($p['categoryId']) && $p['categoryId'] === $catId) {
        $catProducts[] = $p;
    }
}

$productsHtml = '';
if (empty($catProducts)) {
    $productsHtml = '<p>В этой категории пока нет товаров.</p>';
} else {
    foreach ($catProducts as $p) {
        $productsHtml .= renderProductCard($p);
    }
}

$subcats = isset($category['subcategories']) ? $category['subcategories'] : array();
$subcatChipsHtml = '<button class="chip active" data-sub="">Все</button>';
foreach ($subcats as $s) {
    $sid  = esc(isset($s['id']) ? $s['id'] : '');
    $sname = esc(isset($s['name']) ? $s['name'] : '');
    $subcatChipsHtml .= '<button class="chip" data-sub="' . $sid . '">' . $sname . '</button>';
}

$catName = isset($category['name']) ? $category['name'] : 'Категория';
$breadcrumbsHtml = '<a href="index.html">Главная</a> / <span>' . esc($catName) . '</span>';

// ---------- SEO для каждой категории: [title, h1, description, вступление] ----------
$seoMap = array(
    'cat-1' => array('Печати и штампы в Берёзе — изготовление за 1 день | Бренд Медиа', 'Печати и штампы в Берёзе',
        'Изготовление печатей и штампов в Берёзе: для ИП, организаций и врачей, факсимиле, датеры, краска. Оснастки Colop и Trodat, заявка онлайн.',
        'Печати для ИП и организаций, врачебные печати, штампы, факсимиле и краска. Выберите товар, оснастку и отправьте заявку — изготовим обычно за 1 день.'),
    'cat-2' => array('Полиграфия в Берёзе: визитки, буклеты, брошюры | Бренд Медиа', 'Полиграфия в Берёзе: визитки, буклеты, брошюры',
        'Печать визиток, листовок, дипломов, открыток, буклетов и брошюр в Берёзе. Расчёт стоимости онлайн по тиражу, без НДС.',
        'Визитки, листовки, дипломы, открытки, буклеты и многополосные брошюры. Цена считается сразу по выбранному тиражу.'),
    'cat-3' => array('Чип для домофона в Берёзе — копия ключа | Бренд Медиа', 'Чипы и ключи для домофона в Берёзе',
        'Изготовление копий ключей домофона в Берёзе: Южук, RW1990, TM2007, RFID. ТЦ «7Небо», 3 этаж, офис 334.',
        'Копируем домофонные ключи: Южук, 1990, 2007 и R-Fid. Принесите оригинал в офис — копия делается при вас.'),
    'cat-4' => array('Печать фотографий 10×15 в Берёзе | Бренд Медиа', 'Печать фотографий в Берёзе',
        'Печать фотографий 10×15 (А6) в Берёзе: 6-цветная струйная печать на глянцевой бумаге 230 г/м². Заявка онлайн.',
        'Шестицветная печать фотографий на плотной глянцевой бумаге.'),
);
$seo = isset($seoMap[$catId]) ? $seoMap[$catId] : array($catName . ' в Берёзе | Бренд Медиа', $catName . ' в Берёзе',
    $catName . ' в Берёзе: расчёт стоимости онлайн, заявка через Telegram, Viber или по телефону.', '');

$canonical = 'https://nomo.by/category.html?cat=' . $catId;
$items = array();
foreach ($catProducts as $i => $p) {
    $items[] = array('@type' => 'ListItem', 'position' => $i + 1, 'name' => $p['name'] ?? 'Товар', 'url' => 'https://nomo.by/' . productUrl($p));
}
$ld = array(
    array('@context' => 'https://schema.org', '@type' => 'BreadcrumbList', 'itemListElement' => array(
        array('@type' => 'ListItem', 'position' => 1, 'name' => 'Главная', 'item' => 'https://nomo.by/'),
        array('@type' => 'ListItem', 'position' => 2, 'name' => $catName, 'item' => $canonical),
    )),
    array('@context' => 'https://schema.org', '@type' => 'ItemList', 'itemListElement' => $items),
);
$headHtml = '<link rel="canonical" href="' . esc($canonical) . '">' . "\n"
    . '<meta name="description" content="' . esc($seo[2]) . '">' . "\n"
    . '<meta property="og:title" content="' . esc($seo[0]) . '">' . "\n"
    . '<meta property="og:description" content="' . esc($seo[2]) . '">' . "\n"
    . '<meta property="og:url" content="' . esc($canonical) . '">' . "\n";
foreach ($ld as $block) {
    $headHtml .= '<script type="application/ld+json">' . json_encode($block, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG) . '</script>' . "\n";
}

$tpl = file_get_contents($tplPath);
if ($tpl === false) {
    http_response_code(500);
    echo 'Не удалось прочитать templates/category.tpl.html';
    exit;
}

$out = str_replace(
    array('{{SEO_HEAD}}', '{{CAT_INTRO}}', '{{PAGE_TITLE}}', '{{CAT_TITLE}}', '{{BREADCRUMBS_HTML}}', '{{SUBCAT_CHIPS_HTML}}', '{{PRODUCTS_HTML}}'),
    array(
        $headHtml,
        esc($seo[3]),
        esc($seo[0]),
        esc($seo[1]),
        $breadcrumbsHtml,
        $subcatChipsHtml,
        $productsHtml
    ),
    $tpl
);

header('Link: </css/style.css?v=3>; rel=preload; as=style, </css/modern.css?v=3>; rel=preload; as=style');
header('Content-Type: text/html; charset=utf-8');
echo $out;