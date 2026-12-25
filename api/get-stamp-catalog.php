<?php
/**
 * api/get-stamp-catalog.php
 * Публичный эндпоинт: отдаёт data/stamp-catalog.json (если есть).
 * Если файла нет — {ok: true, catalog: null}, клиент возьмёт DEFAULT_STAMP_CATALOG из data.js.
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

$filePath = $root . '/data/stamp-catalog.json';

if (!file_exists($filePath)) {
    echo json_encode(['ok' => true, 'catalog' => null], JSON_UNESCAPED_UNICODE);
    exit;
}

$raw = @file_get_contents($filePath);
if ($raw === false) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Не удалось прочитать stamp-catalog.json']);
    exit;
}

$data = json_decode($raw, true);
if ($data === null) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'stamp-catalog.json содержит невалидный JSON']);
    exit;
}

if (!is_array($data) || !isset($data['items']) || !is_array($data['items'])) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'stamp-catalog.json имеет неверную структуру']);
    exit;
}

echo json_encode(
    ['ok' => true, 'catalog' => $data],
    JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES
);