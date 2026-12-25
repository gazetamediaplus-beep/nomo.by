<?php
/**
 * api/get-categories.php
 * Публичный эндпоинт: отдаёт data/categories.json (если есть).
 * Если файла нет — {ok: true, categories: null}, клиент возьмёт DEFAULT_CATEGORIES.
 */

require __DIR__ . '/_init.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-cache, must-revalidate');

$root = realpath(__DIR__ . '/..');
if ($root === false) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Не удалось определить корень сайта']);
    exit;
}

$filePath = $root . '/data/categories.json';

if (!file_exists($filePath)) {
    echo json_encode(['ok' => true, 'categories' => null], JSON_UNESCAPED_UNICODE);
    exit;
}

$raw = @file_get_contents($filePath);
if ($raw === false) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Не удалось прочитать categories.json']);
    exit;
}

$data = json_decode($raw, true);
if ($data === null) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'categories.json содержит невалидный JSON']);
    exit;
}

if (!is_array($data)) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'categories.json имеет неверную структуру']);
    exit;
}

echo json_encode(
    ['ok' => true, 'categories' => $data],
    JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES
);