<?php
/**
 * api/save-categories.php
 * Сохраняет категории в data/categories.json.
 * После сохранения автоматически перегенерирует index.html.
 * POST body: {"categories": [...]}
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

$raw = file_get_contents('php://input');
if ($raw === false || $raw === '') {
    fail('Пустой запрос');
}

if (strlen($raw) > 1 * 1024 * 1024) {
    fail('Слишком большой запрос (макс. 1 МБ)');
}

$data = json_decode($raw, true);
if ($data === null) {
    fail('Невалидный JSON: ' . json_last_error_msg());
}

if (!isset($data['categories']) || !is_array($data['categories'])) {
    fail('Не найден массив categories');
}

$categories = $data['categories'];

/* ===== Валидация ===== */
$clean = [];
$seenIds = [];

foreach ($categories as $cat) {
    if (!is_array($cat)) continue;
    $id = isset($cat['id']) ? preg_replace('/[^a-zA-Z0-9_-]/', '', (string)$cat['id']) : '';
    $name = isset($cat['name']) ? trim((string)$cat['name']) : '';
    if ($id === '' || $name === '') continue;
    if (isset($seenIds[$id])) continue;
    $seenIds[$id] = true;

    $subs = [];
    if (isset($cat['subcategories']) && is_array($cat['subcategories'])) {
        $seenSubIds = [];
        foreach ($cat['subcategories'] as $s) {
            if (!is_array($s)) continue;
            $sid = isset($s['id']) ? preg_replace('/[^a-zA-Z0-9_-]/', '', (string)$s['id']) : '';
            $sname = isset($s['name']) ? trim((string)$s['name']) : '';
            if ($sid === '' || $sname === '') continue;
            if (isset($seenSubIds[$sid])) continue;
            $seenSubIds[$sid] = true;
            $subs[] = ['id' => $sid, 'name' => $sname];
        }
    }

    $clean[] = ['id' => $id, 'name' => $name, 'subcategories' => $subs];
}

if (!$clean) fail('Список категорий пуст или невалиден');

/* ===== Запись в data/categories.json (атомарно) ===== */
$root = realpath(__DIR__ . '/..');
if ($root === false) fail('Не удалось определить корень сайта', 500);

$dataDir = $root . '/data';
if (!is_dir($dataDir)) {
    if (!@mkdir($dataDir, 0755, true)) fail('Не удалось создать папку data/', 500);
}

$filePath = $dataDir . '/categories.json';
$tmpPath  = $filePath . '.tmp';

$json = json_encode($clean, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
if ($json === false) fail('Ошибка сериализации JSON', 500);

if (@file_put_contents($tmpPath, $json) === false) fail('Не удалось записать временный файл', 500);
if (!@rename($tmpPath, $filePath)) {
    @unlink($tmpPath);
    fail('Не удалось перезаписать categories.json', 500);
}

/* ===== Автогенерация index.html ===== */
require_once __DIR__ . '/_generate-index.php';
$gen = generateIndexHtml($root);
if (empty($gen['ok'])) {
    error_log('save-categories: index.html generation failed: ' . ($gen['error'] ?? 'unknown'));
}

echo json_encode([
    'ok' => true,
    'saved' => count($clean),
    'path' => 'data/categories.json'
], JSON_UNESCAPED_UNICODE);