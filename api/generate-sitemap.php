<?php
require __DIR__ . '/_init.php';
require __DIR__ . '/_auth.php';
require_admin();

require_once __DIR__ . '/_js-to-json.php';

header('Content-Type: application/json; charset=utf-8');

// ===== Определяем базовый URL =====
$baseUrl = 'https://nomo.by';

// ===== Читаем товары =====
$dataDir = realpath(__DIR__ . '/..') . '/data';
$productsJson = $dataDir . '/products.json';
$products = [];

if (file_exists($productsJson)) {
    $raw = file_get_contents($productsJson);
    $decoded = json_decode($raw, true);
    if (is_array($decoded)) $products = $decoded;
}

// Если products.json нет — пробуем data.js (fallback)
if (!$products) {
    $dataJs = realpath(__DIR__ . '/..') . '/js/data.js';
    if (file_exists($dataJs)) {
        $raw = file_get_contents($dataJs);
        if (preg_match('/const\s+DEFAULT_PRODUCTS\s*=\s*(\[.*?\]);/s', $raw, $m)) {
            $json = jsToJson($m[1]);
            $decoded = json_decode($json, true);
            if (is_array($decoded)) $products = $decoded;
        }
    }
}

// ===== Собираем URL =====
$urls = [];

// Главная
$urls[] = ['loc' => $baseUrl . '/', 'priority' => '1.0', 'changefreq' => 'weekly'];

// Контакты
$urls[] = ['loc' => $baseUrl . '/contacts.html', 'priority' => '0.8', 'changefreq' => 'monthly'];

// Акции
$urls[] = ['loc' => $baseUrl . '/promo.html', 'priority' => '0.8', 'changefreq' => 'weekly'];
$urls[] = ['loc' => $baseUrl . '/promo-article.html', 'priority' => '0.6', 'changefreq' => 'monthly'];

// Категории (4 шт.)
$cats = array_column(json_decode((string)@file_get_contents($dataDir . '/categories.json'), true) ?: [], 'id');
foreach (['pechati-bereza.php', 'vizitki-bereza.php', 'chip-domofona-bereza.php', 'info.html'] as $page) {
    $urls[] = ['loc' => $baseUrl . '/' . $page, 'priority' => '0.9', 'changefreq' => 'monthly'];
}
foreach ($cats as $cat) {
    $urls[] = ['loc' => $baseUrl . '/category.html?cat=' . urlencode($cat), 'priority' => '0.7', 'changefreq' => 'weekly'];
}

// Товары
$typeMap = [
    'stamp' => 'stamp', 'seal' => 'seal', 'card' => 'card', 'print' => 'print',
    'booklet' => 'booklet', 'brochure' => 'brochure', 'chip' => 'chip', 'photo' => 'photo', 'flyer' => 'flyer', 'paint' => 'paint'
];

foreach ($products as $p) {
    if (empty($p['id'])) continue;
    $type = $p['productType'] ?? 'card';
    if (!isset($typeMap[$type])) $type = 'card';
    $url = $baseUrl . '/product.php?type=' . urlencode($type) . '&prod=' . urlencode($p['id']);
    $urls[] = ['loc' => $url, 'priority' => '0.8', 'changefreq' => 'weekly'];
}

// ===== Формируем XML =====
$xml = '<?xml version="1.0" encoding="UTF-8"?>' . "\n";
$xml .= '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' . "\n";

foreach ($urls as $u) {
    $xml .= "  <url>\n";
    $xml .= '    <loc>' . htmlspecialchars($u['loc'], ENT_XML1 | ENT_QUOTES, 'UTF-8') . "</loc>\n";
    $xml .= '    <lastmod>' . date('Y-m-d') . "</lastmod>\n";
    if (!empty($u['changefreq'])) {
        $xml .= '    <changefreq>' . $u['changefreq'] . "</changefreq>\n";
    }
    if (!empty($u['priority'])) {
        $xml .= '    <priority>' . $u['priority'] . "</priority>\n";
    }
    $xml .= "  </url>\n";
}

$xml .= '</urlset>';

// ===== Атомарная запись в корень =====
$sitemapPath = realpath(__DIR__ . '/..') . '/sitemap.xml';
$tmpPath = $sitemapPath . '.tmp';

if (@file_put_contents($tmpPath, $xml) === false) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Не удалось записать временный файл sitemap']);
    exit;
}

if (!@rename($tmpPath, $sitemapPath)) {
    @unlink($tmpPath);
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Не удалось перезаписать sitemap.xml']);
    exit;
}

echo json_encode([
    'ok' => true,
    'urls' => count($urls),
    'path' => 'sitemap.xml'
], JSON_UNESCAPED_UNICODE);