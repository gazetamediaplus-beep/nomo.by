<?php
/**
 * Принимает JSON с массивом товаров, сохраняет в data/products.json.
 * После сохранения автоматически перегенерирует index.html.
 * POST body: {"products": [...]}
 * Заголовок: X-Admin-Token
 */

require __DIR__ . '/_auth.php';
require_admin();

header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    echo json_encode(['ok' => false, 'error' => 'Метод не разрешён']);
    exit;
}

$raw = file_get_contents('php://input');
if ($raw === false || $raw === '') {
    echo json_encode(['ok' => false, 'error' => 'Пустой запрос']);
    exit;
}

if (strlen($raw) > 5 * 1024 * 1024) {
    echo json_encode(['ok' => false, 'error' => 'Слишком большой запрос']);
    exit;
}

$data = json_decode($raw, true);
if ($data === null) {
    echo json_encode(['ok' => false, 'error' => 'Невалидный JSON: ' . json_last_error_msg()]);
    exit;
}

$products = null;
if (isset($data['products']) && is_array($data['products'])) {
    $products = $data['products'];
} elseif (is_array($data) && array_keys($data) === range(0, count($data) - 1)) {
    $products = $data;
}

if ($products === null) {
    echo json_encode(['ok' => false, 'error' => 'Не найден массив products']);
    exit;
}

if (count($products) > 500) {
    echo json_encode(['ok' => false, 'error' => 'Слишком много товаров (макс. 500)']);
    exit;
}

foreach ($products as $idx => $p) {
    if (!is_array($p) || empty($p['id']) || empty($p['name']) || empty($p['productType'])) {
        echo json_encode(['ok' => false, 'error' => 'Некорректный товар #' . $idx . ': нужны id, name, productType']);
        exit;
    }
}

$dataDir = realpath(__DIR__ . '/..') . '/data';
if (!is_dir($dataDir)) {
    if (!@mkdir($dataDir, 0755, true)) {
        echo json_encode(['ok' => false, 'error' => 'Не удалось создать папку data/']);
        exit;
    }
}

$filePath = $dataDir . '/products.json';
$tmpPath  = $filePath . '.tmp';

$json = json_encode($products, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
if ($json === false) {
    echo json_encode(['ok' => false, 'error' => 'Ошибка сериализации JSON']);
    exit;
}

if (@file_put_contents($tmpPath, $json) === false) {
    echo json_encode(['ok' => false, 'error' => 'Не удалось записать временный файл']);
    exit;
}

if (!@rename($tmpPath, $filePath)) {
    @unlink($tmpPath);
    echo json_encode(['ok' => false, 'error' => 'Не удалось перезаписать products.json']);
    exit;
}

/* ===== Автогенерация index.html ===== */
$root = realpath(__DIR__ . '/..');
if ($root !== false) {
    require_once __DIR__ . '/_generate-index.php';
    $gen = generateIndexHtml($root);
    if (empty($gen['ok'])) {
        error_log('save-products: index.html generation failed: ' . ($gen['error'] ?? 'unknown'));
    }
}

echo json_encode([
    'ok' => true,
    'saved' => count($products),
    'path' => 'data/products.json'
], JSON_UNESCAPED_UNICODE);