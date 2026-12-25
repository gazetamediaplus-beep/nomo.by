<?php
/**
 * api/generate-static.php
 * Генерирует index.html из data/products.json + data/categories.json.
 * POST body: {"target": "index"}
 * Заголовок: X-Admin-Token
 */

require __DIR__ . '/_init.php';
require __DIR__ . '/_auth.php';
require_admin();

header('Content-Type: application/json; charset=utf-8');

function fail($msg, $code = 400) {
    http_response_code($code);
    echo json_encode(['ok' => false, 'error' => $msg], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    fail('Метод не разрешён', 405);
}

$root = realpath(__DIR__ . '/..');
if ($root === false) fail('Не удалось определить корень сайта', 500);

require_once __DIR__ . '/_generate-index.php';

$result = generateIndexHtml($root);

if (empty($result['ok'])) {
    fail($result['error'] ?? 'Неизвестная ошибка генерации', 500);
}

echo json_encode([
    'ok' => true,
    'target' => 'index.html',
    'catalog_count' => $result['catalog_count'],
    'products_count' => $result['products_count'],
    'size' => $result['size'],
], JSON_UNESCAPED_UNICODE);