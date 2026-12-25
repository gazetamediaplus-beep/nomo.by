<?php
/**
 * category.php
 * Отдаёт готовый HTML для страницы категории.
 *
 * URL: /category.html?cat=cat-1 (через .htaccess RewriteRule ^category\.html$ /category.php [L,QSA])
 *      или /category.php?cat=cat-1
 */

ini_set('display_errors', '1');
ini_set('display_startup_errors', '1');
error_reporting(E_ALL);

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
    $image = esc(isset($p['image']) ? $p['image'] : '');
    $type = isset($p['productType']) ? $p['productType'] : '';
    $basePrice = isset($p['basePrice']) ? (float)$p['basePrice'] : 0;
    $showPrice = in_array($type, array('stamp','seal','chip','paint'), true);
    $priceLabel = $showPrice
        ? 'от ' . number_format($basePrice, 2, '.', '') . ' BYN'
        : 'Рассчитать →';

    $imgHtml = $image !== ''
        ? '<img src="' . $image . '" alt="' . $name . '">'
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

$siteName = 'Бренд Медиа плюс';
$pageTitle = $catName . ' — ' . $siteName;

$tpl = file_get_contents($tplPath);
if ($tpl === false) {
    http_response_code(500);
    echo 'Не удалось прочитать templates/category.tpl.html';
    exit;
}

$out = str_replace(
    array('{{PAGE_TITLE}}', '{{CAT_TITLE}}', '{{BREADCRUMBS_HTML}}', '{{SUBCAT_CHIPS_HTML}}', '{{PRODUCTS_HTML}}'),
    array(
        esc($pageTitle),
        esc($catName),
        $breadcrumbsHtml,
        $subcatChipsHtml,
        $productsHtml
    ),
    $tpl
);

header('Content-Type: text/html; charset=utf-8');
echo $out;