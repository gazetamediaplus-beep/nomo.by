<?php
/**
 * api/export-yandex-csv.php
 * Выгружает товары в CSV для Яндекс.Бизнеса.
 * Открывается в Excel → «Сохранить как XLSX».
 */

require __DIR__ . '/_auth.php';
require_admin();

$dataFile = __DIR__ . '/../data/products.json';
$catsFile = __DIR__ . '/../data/categories.json';

if (!file_exists($dataFile)) {
    http_response_code(500);
    echo 'products.json не найден';
    exit;
}

$products = json_decode(file_get_contents($dataFile), true);
$categories = file_exists($catsFile) ? json_decode(file_get_contents($catsFile), true) : [];

$catMap = [];
foreach ($categories as $c) {
    $catMap[$c['id']] = $c['name'];
}

// Имя файла
$filename = 'yandex-price-' . date('Y-m-d') . '.csv';

// Заголовки для скачивания
header('Content-Type: text/csv; charset=utf-8');
header('Content-Disposition: attachment; filename="' . $filename . '"');
header('Pragma: no-cache');
header('Expires: 0');

// Открываем выходной поток
$out = fopen('php://output', 'w');

// BOM для Excel (чтобы кириллица читалась правильно)
fwrite($out, "\xEF\xBB\xBF");

// Заголовки (как в шаблоне Яндекс.Бизнеса)
fputcsv($out, [
    'Название',
    'Категория',
    'Цена',
    'Описание',
    'Ссылка',
    'Артикул',
    'Фото'
], ';');

// Данные
foreach ($products as $p) {
    $price = (float)($p['basePrice'] ?? 0);
    // Яндекс не принимает товары с ценой 0
    if ($price <= 0) continue;

    $type = $p['productType'] ?? 'card';
    $url = 'https://nomo.by/product.php?type=' . urlencode($type) . '&prod=' . urlencode($p['id']);

    $image = $p['image'] ?? '';
    if ($image && strpos($image, 'http') !== 0) {
        $image = 'https://nomo.by/' . ltrim($image, '/');
    }

    $desc = strip_tags($p['description'] ?? '');
    $desc = mb_substr($desc, 0, 3000);

    fputcsv($out, [
        $p['name'] ?? '',
        $catMap[$p['categoryId']] ?? '',
        number_format($price, 2, '.', ''),
        $desc,
        $url,
        $p['id'] ?? '',
        $image
    ], ';');
}

fclose($out);
exit;