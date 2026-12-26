<?php
/**
 * product.php
 * PHP-обёртка для страниц товаров.
 * Отдаёт готовый HTML с мета-тегами, Open Graph и Schema.org (Product + BreadcrumbList).
 *
 * URL: /product.php?type=card&prod=prod-3
 *
 * Источник данных:
 *  1. data/products.json (если существует и валиден)
 *  2. js/data.js (fallback, парсится регуляркой)
 */

declare(strict_types=1);

require_once __DIR__ . '/api/_js-to-json.php';
require_once __DIR__ . '/api/_cache.php';
ini_set('display_errors', '0');

// ---------- Конфиг ----------
$dataJsonPath = __DIR__ . '/data/products.json';
$dataJsPath   = __DIR__ . '/js/data.js';
$siteName     = 'Бренд Медиа плюс';
$legalName    = 'ООО «Бренд Медиа плюс»';
$defaultImage = '/images/og-cover.jpg';

$categories = [];
$products   = [];
$loadedFromJson = false;

// ---------- Загрузка товаров из JSON (приоритет) ----------
if (is_file($dataJsonPath)) {
    $rawJson = file_get_contents($dataJsonPath);
    if ($rawJson !== false) {
        $decoded = json_decode($rawJson, true);
        if (is_array($decoded) && count($decoded) > 0) {
            $products = $decoded;
            $loadedFromJson = true;
        }
    }
}

// ---------- Загрузка категорий и (если нужно) товаров из data.js ----------
if (is_file($dataJsPath)) {
    $raw = file_get_contents($dataJsPath);
    if ($raw !== false) {
        // Категории
        if (preg_match('/const\s+DEFAULT_CATEGORIES\s*=\s*(\[.*?\]);/s', $raw, $m)) {
            $json = jsToJson($m[1]);
            $categories = json_decode($json, true) ?: [];
        }
        // Товары — только если JSON не загрузился
        if (!$loadedFromJson && preg_match('/const\s+DEFAULT_PRODUCTS\s*=\s*(\[.*?\]);/s', $raw, $m)) {
            $json = jsToJson($m[1]);
            $products = json_decode($json, true) ?: [];
        }
    }
}

// ---------- Параметры запроса ----------
$type   = isset($_GET['type']) ? preg_replace('/[^a-z]/', '', (string)$_GET['type']) : 'card';
$prodId = isset($_GET['prod']) ? preg_replace('/[^a-zA-Z0-9\-_]/', '', (string)$_GET['prod']) : '';

// ---------- Карта типов → шаблоны ----------
$typeMap = [
    'stamp'    => ['html' => 'product-stamp.html',    'label' => 'Штампы'],
    'seal'     => ['html' => 'product-seal.html',     'label' => 'Печати'],
    'card'     => ['html' => 'product-card.html',     'label' => 'Визитки'],
    'print'    => ['html' => 'product-print.html',    'label' => 'Распечатка'],
    'booklet'  => ['html' => 'product-booklet.html',  'label' => 'Буклеты'],
    'brochure' => ['html' => 'product-brochure.html', 'label' => 'Многополосные брошюры'],
    'chip'     => ['html' => 'product-chip.html',     'label' => 'Чипы для домофонов'],
    'paint'    => ['html' => 'product-paint.html',    'label' => 'Штемпельная краска'],
    'photo'    => ['html' => 'product-photo.html',    'label' => 'Фотографии'],
    'flyer'    => ['html' => 'product-flyer.html',    'label' => 'Листовки'],
];

if (!isset($typeMap[$type])) {
    http_response_code(404);
    header('Content-Type: text/html; charset=utf-8');
    echo '<!DOCTYPE html><html lang="ru"><head><meta charset="UTF-8"><title>404 — Страница не найдена</title></head><body><h1>404</h1><p>Страница не найдена.</p><p><a href="/index.html">На главную</a></p></body></html>';
    exit;
}

// ---------- Поиск товара ----------
$product = null;
if (is_array($products)) {
    foreach ($products as $p) {
        if (isset($p['id']) && $p['id'] === $prodId) {
            $product = $p;
            break;
        }
    }
}

if (!$product) {
    http_response_code(404);
    header('Content-Type: text/html; charset=utf-8');
    echo '<!DOCTYPE html><html lang="ru"><head><meta charset="UTF-8"><title>Товар не найден</title></head><body><h1>Товар не найден</h1><p>ID: ' . htmlspecialchars($prodId, ENT_QUOTES, 'UTF-8') . '</p><p><a href="/index.html">На главную</a></p></body></html>';
    exit;
}

// ---------- Базовый URL ----------
$baseUrl = 'https://nomo.by';

// ---------- Метаданные товара ----------
$productName = $product['name'] ?? 'Товар';
$productDesc = $product['description'] ?? ($typeMap[$type]['label'] . ' в Берёзе. Расчёт стоимости онлайн.');
$productDesc = trim(strip_tags((string)$productDesc));
if ($productDesc === '') {
    $productDesc = $typeMap[$type]['label'] . ' в Берёзе. Расчёт стоимости онлайн.';
}

$pageTitle = $productName . ' — цены и расчёт | ' . $siteName;
$pageDesc  = $productDesc . ' Работаем без НДС. Заявка через Telegram, Viber или Email.';

// ---------- Картинка ----------
$productImage = !empty($product['image']) ? (string)bm_webp($product['image']) : '';
if ($productImage !== '' && strpos($productImage, 'http') !== 0) {
    $productImage = $baseUrl . '/' . ltrim($productImage, '/');
}
if ($productImage === '') {
    $productImage = $baseUrl . $defaultImage;
}

// ---------- Цены (для Schema.org) ----------
$lowPrice  = 0.0;
$highPrice = 0.0;
if ($type === 'card' && !empty($product['cardVariants']) && is_array($product['cardVariants'])) {
    $prices = [];
    foreach ($product['cardVariants'] as $v) {
        if (!empty($v['prices']) && is_array($v['prices'])) {
            $prices = array_merge($prices, array_filter($v['prices'], 'is_numeric'));
        }
    }
    if ($prices) {
        $lowPrice  = (float)min($prices);
        $highPrice = (float)max($prices);
    }
} elseif (isset($product['basePrice']) && is_numeric($product['basePrice'])) {
    $lowPrice  = (float)$product['basePrice'];
    $highPrice = (float)$product['basePrice'];
}

// ---------- Загрузка шаблона ----------
$templatePath = __DIR__ . '/' . $typeMap[$type]['html'];
if (!is_file($templatePath)) {
    http_response_code(500);
    header('Content-Type: text/html; charset=utf-8');
    echo 'Шаблон не найден: ' . htmlspecialchars($typeMap[$type]['html'], ENT_QUOTES, 'UTF-8');
    exit;
}
$html = file_get_contents($templatePath);

// ---------- Замена <title> и description ----------
$html = preg_replace(
    '/<title>.*?<\/title>/is',
    '<title>' . htmlspecialchars($pageTitle, ENT_QUOTES, 'UTF-8') . '</title>',
    $html,
    1
);
$html = preg_replace(
    '/<meta\s+name="description"[^>]*>/is',
    '<meta name="description" content="' . htmlspecialchars($pageDesc, ENT_QUOTES, 'UTF-8') . '">',
    $html,
    1
);

// ---------- Убираем noindex (товары должны индексироваться) ----------
$html = preg_replace(
    '/<meta\s+name="robots"[^>]*>/is',
    '<meta name="robots" content="index, follow">',
    $html
);

// ---------- Убираем лишние скрипты, которые ломают страницу товара ----------
$html = preg_replace('#<script src="js/(catalog|seo)\.js(\?v=\d+)?"></script>#', '', $html);

// ---------- Чистим битый HTML ----------
$html = str_replace('</dialog>>', '</dialog>', $html);
$html = str_replace('</foote', '</footer>', $html);

// ---------- Canonical ----------
$canonical = $baseUrl . '/product.php?type=' . urlencode($type) . '&prod=' . urlencode($prodId);
$canonicalTag = '<link rel="canonical" href="' . htmlspecialchars($canonical, ENT_QUOTES, 'UTF-8') . '">' . "\n";

// ---------- Open Graph + Twitter ----------
$ogTags =
    '<meta property="og:type" content="product">' . "\n" .
    '<meta property="og:title" content="' . htmlspecialchars($pageTitle, ENT_QUOTES, 'UTF-8') . '">' . "\n" .
    '<meta property="og:description" content="' . htmlspecialchars($pageDesc, ENT_QUOTES, 'UTF-8') . '">' . "\n" .
    '<meta property="og:url" content="' . htmlspecialchars($canonical, ENT_QUOTES, 'UTF-8') . '">' . "\n" .
    '<meta property="og:image" content="' . htmlspecialchars($productImage, ENT_QUOTES, 'UTF-8') . '">' . "\n" .
    '<meta property="og:site_name" content="' . htmlspecialchars($siteName, ENT_QUOTES, 'UTF-8') . '">' . "\n" .
    '<meta property="og:locale" content="ru_RU">' . "\n" .
    '<meta name="twitter:card" content="summary_large_image">' . "\n" .
    '<meta name="twitter:title" content="' . htmlspecialchars($pageTitle, ENT_QUOTES, 'UTF-8') . '">' . "\n" .
    '<meta name="twitter:description" content="' . htmlspecialchars($pageDesc, ENT_QUOTES, 'UTF-8') . '">' . "\n" .
    '<meta name="twitter:image" content="' . htmlspecialchars($productImage, ENT_QUOTES, 'UTF-8') . '">' . "\n";

$html = str_replace('</head>', $canonicalTag . $ogTags . '</head>', $html);

// ---------- Schema.org: Product ----------
$schema = [
    '@context'    => 'https://schema.org',
    '@type'       => 'Product',
    'name'        => $productName,
    'description' => $pageDesc,
    'image'       => $productImage,
    'brand'       => [
        '@type' => 'Brand',
        'name'  => $siteName,
    ],
    'manufacturer' => [
        '@type'     => 'Organization',
        'name'      => $siteName,
        'legalName' => $legalName,
        'url'       => $baseUrl . '/',
    ],
];

if ($lowPrice > 0) {
    if ($lowPrice == $highPrice) {
        $schema['offers'] = [
            '@type'         => 'Offer',
            'priceCurrency' => 'BYN',
            'price'         => number_format($lowPrice, 2, '.', ''),
            'availability'  => 'https://schema.org/InStock',
            'itemCondition' => 'https://schema.org/NewCondition',
            'url'           => $canonical,
        ];
    } else {
        $schema['offers'] = [
            '@type'         => 'AggregateOffer',
            'priceCurrency' => 'BYN',
            'lowPrice'      => number_format($lowPrice, 2, '.', ''),
            'highPrice'     => number_format($highPrice, 2, '.', ''),
            'offerCount'    => 1,
            'availability'  => 'https://schema.org/InStock',
            'itemCondition' => 'https://schema.org/NewCondition',
            'url'           => $canonical,
        ];
    }
}

// ---------- Schema.org: BreadcrumbList ----------
$categoryName = $typeMap[$type]['label'];
$categoryUrl  = $baseUrl . '/';
foreach (json_decode((string)@file_get_contents(__DIR__ . '/data/categories.json'), true) ?: [] as $c) {
    if (($c['id'] ?? null) === ($product['categoryId'] ?? '')) {
        $categoryName = $c['name'];
        $categoryUrl  = $baseUrl . '/category.html?cat=' . urlencode($c['id']);
    }
}
$breadcrumbs = [
    '@context'        => 'https://schema.org',
    '@type'           => 'BreadcrumbList',
    'itemListElement' => [
        [
            '@type'    => 'ListItem',
            'position' => 1,
            'name'     => 'Главная',
            'item'     => $baseUrl . '/',
        ],
        [
            '@type'    => 'ListItem',
            'position' => 2,
            'name'     => $categoryName,
            'item'     => $categoryUrl,
        ],
        [
            '@type'    => 'ListItem',
            'position' => 3,
            'name'     => $productName,
            'item'     => $canonical,
        ],
    ],
];

$jsonLdFlags = JSON_UNESCAPED_UNICODE | JSON_HEX_TAG;
$jsonLd = json_encode($schema, $jsonLdFlags);
$jsonLdBreadcrumbs = json_encode($breadcrumbs, $jsonLdFlags);

$jsonLdTags =
    '<script type="application/ld+json">' . $jsonLd . '</script>' . "\n" .
    '<script type="application/ld+json">' . $jsonLdBreadcrumbs . '</script>' . "\n";

$html = str_replace('</body>', $jsonLdTags . '</body>', $html);

// ---------- Вывод ----------
header('Link: </css/style.css?v=3>; rel=preload; as=style, </css/modern.css?v=3>; rel=preload; as=style');
header('Content-Type: text/html; charset=utf-8');
echo $html;