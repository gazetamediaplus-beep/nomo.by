<?php
/**
 * api/save-stamp-catalog.php
 * Сохраняет каталог оснасток в data/stamp-catalog.json.
 * После сохранения автоматически перегенерирует index.html.
 * POST body: {"catalog": {brands, shapes, colors, items}}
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

if (strlen($raw) > 5 * 1024 * 1024) {
    fail('Слишком большой запрос (макс. 5 МБ)');
}

$data = json_decode($raw, true);
if ($data === null) {
    fail('Невалидный JSON: ' . json_last_error_msg());
}

if (!isset($data['catalog']) || !is_array($data['catalog'])) {
    fail('Не найден объект catalog');
}

$catalog = $data['catalog'];

/* ============================================================
 * Валидация и санитизация
 * ============================================================ */

function s($v, $maxLen = 500) {
    if (!is_string($v)) return '';
    $v = trim($v);
    if (function_exists('mb_strlen')) {
        if (mb_strlen($v) > $maxLen) $v = mb_substr($v, 0, $maxLen);
    } else {
        if (strlen($v) > $maxLen) $v = substr($v, 0, $maxLen);
    }
    return $v;
}

function id($v) {
    if (!is_string($v)) return '';
    return preg_replace('/[^a-zA-Z0-9_-]/', '', $v);
}

function num($v) {
    if (!is_numeric($v)) return 0;
    $n = (float)$v;
    if ($n < 0) return 0;
    if ($n > 1000000) return 1000000;
    return round($n, 2);
}

function boolv($v, $default = true) {
    if ($v === true || $v === 1 || $v === '1') return true;
    if ($v === false || $v === 0 || $v === '0') return false;
    return $default;
}

// --- brands ---
$brands = [];
if (isset($catalog['brands']) && is_array($catalog['brands'])) {
    foreach ($catalog['brands'] as $b) {
        if (!is_array($b)) continue;
        $bid = id($b['id'] ?? '');
        $bname = s($b['name'] ?? '', 100);
        if ($bid === '' || $bname === '') continue;
        $brands[] = ['id' => $bid, 'name' => $bname];
    }
}
if (!$brands) fail('Список brands пуст или невалиден');

// --- shapes ---
$shapes = [];
if (isset($catalog['shapes']) && is_array($catalog['shapes'])) {
    foreach ($catalog['shapes'] as $sh) {
        if (!is_array($sh)) continue;
        $sid = id($sh['id'] ?? '');
        $sname = s($sh['name'] ?? '', 100);
        if ($sid === '' || $sname === '') continue;
        $shapes[] = ['id' => $sid, 'name' => $sname];
    }
}
if (!$shapes) fail('Список shapes пуст или невалиден');

// --- colors ---
$colors = [];
if (isset($catalog['colors']) && is_array($catalog['colors'])) {
    foreach ($catalog['colors'] as $c) {
        if (!is_array($c)) continue;
        $cid = id($c['id'] ?? '');
        $cname = s($c['name'] ?? '', 100);
        $chex = s($c['hex'] ?? '#cccccc', 20);
        if (!preg_match('/^#[0-9a-fA-F]{3,8}$/', $chex)) $chex = '#cccccc';
        if ($cid === '' || $cname === '') continue;
        $colors[] = ['id' => $cid, 'name' => $cname, 'hex' => $chex];
    }
}
if (!$colors) fail('Список colors пуст или невалиден');

$validBrandIds = array_column($brands, 'id');
$validShapeIds = array_column($shapes, 'id');
$validColorIds = array_column($colors, 'id');

// --- items ---
$items = [];
$seenItemIds = [];

if (isset($catalog['items']) && is_array($catalog['items'])) {
    foreach ($catalog['items'] as $it) {
        if (!is_array($it)) continue;

        $iid = id($it['id'] ?? '');
        if ($iid === '' || isset($seenItemIds[$iid])) continue;
        $seenItemIds[$iid] = true;

        $brandId = id($it['brandId'] ?? '');
        $shapeId = id($it['shapeId'] ?? '');
        if (!in_array($brandId, $validBrandIds, true)) continue;
        if (!in_array($shapeId, $validShapeIds, true)) continue;

        $name    = s($it['name'] ?? '', 200);
        $size    = s($it['size'] ?? '', 100);
        $purpose = s($it['purpose'] ?? '', 500);
        if ($name === '') continue;

        $images = [];
        if (isset($it['images']) && is_array($it['images'])) {
            foreach ($validColorIds as $cid) {
                $images[$cid] = s($it['images'][$cid] ?? '', 500);
            }
        } else {
            foreach ($validColorIds as $cid) $images[$cid] = '';
        }

        $pads = [];
        if (isset($it['pads']) && is_array($it['pads'])) {
            foreach ($it['pads'] as $pad) {
                if (!is_array($pad)) continue;
                $pid = id($pad['id'] ?? '');
                $colorId = id($pad['colorId'] ?? '');
                if ($pid === '') continue;
                if (!in_array($colorId, $validColorIds, true)) continue;

                $pads[] = [
                    'id' => $pid,
                    'colorId' => $colorId,
                    'colorName' => s($pad['colorName'] ?? '', 100),
                    'price' => num($pad['price'] ?? 0),
                    'image' => s($pad['image'] ?? '', 500),
                    'available' => boolv($pad['available'] ?? true, true)
                ];
            }
        }

        $sizeCliche = s($it['sizeCliche'] ?? '', 100);
        $imageStamp = s($it['imageStamp'] ?? '', 500);
        $imagePad   = s($it['imagePad'] ?? '', 500);

        $items[] = [
            'id' => $iid,
            'brandId' => $brandId,
            'shapeId' => $shapeId,
            'name' => $name,
            'size' => $size,
            'sizeCliche' => $sizeCliche,
            'purpose' => $purpose,
            'priceKit' => num($it['priceKit'] ?? 0),
            'priceBody' => num($it['priceBody'] ?? 0),
            'pricePad' => num($it['pricePad'] ?? 0),
            'priceCliche' => num($it['priceCliche'] ?? 0),
            'available' => boolv($it['available'] ?? true, true),
            'hasCliche' => boolv($it['hasCliche'] ?? true, true),
            'imageStamp' => $imageStamp,
            'imagePad' => $imagePad,
            'images' => $images,
            'pads' => $pads
        ];
    }
}

if (count($items) > 2000) {
    fail('Слишком много оснасток (макс. 2000)');
}

/* ============================================================
 * Сборка итогового каталога
 * ============================================================ */

$cleanCatalog = [
    'brands' => $brands,
    'shapes' => $shapes,
    'colors' => $colors,
    'items'  => $items
];

/* ============================================================
 * Запись в data/stamp-catalog.json (атомарно)
 * ============================================================ */

$root = realpath(__DIR__ . '/..');
if ($root === false) {
    fail('Не удалось определить корень сайта', 500);
}

$dataDir = $root . '/data';
if (!is_dir($dataDir)) {
    if (!@mkdir($dataDir, 0755, true)) {
        fail('Не удалось создать папку data/', 500);
    }
}

if (!is_writable($dataDir)) {
    fail('Папка data/ недоступна для записи', 500);
}

$filePath = $dataDir . '/stamp-catalog.json';
$tmpPath  = $filePath . '.tmp';

$json = json_encode($cleanCatalog, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
if ($json === false) {
    fail('Ошибка сериализации JSON', 500);
}

if (@file_put_contents($tmpPath, $json) === false) {
    fail('Не удалось записать временный файл', 500);
}

if (!@rename($tmpPath, $filePath)) {
    @unlink($tmpPath);
    fail('Не удалось перезаписать stamp-catalog.json', 500);
}

/* ===== Автогенерация index.html ===== */
require_once __DIR__ . '/_generate-index.php';
$gen = generateIndexHtml($root);
if (empty($gen['ok'])) {
    error_log('save-stamp-catalog: index.html generation failed: ' . ($gen['error'] ?? 'unknown'));
}

echo json_encode([
    'ok' => true,
    'saved' => count($items),
    'path' => 'data/stamp-catalog.json'
], JSON_UNESCAPED_UNICODE);