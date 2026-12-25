<?php
ini_set('display_errors', 0);
ini_set('log_errors', 1);
ini_set('error_log', __DIR__ . '/../data/php-errors.log');
error_reporting(E_ALL);

require __DIR__ . '/_auth.php';
require_admin();

header('Content-Type: application/json; charset=utf-8');

function fail($msg) {
    echo json_encode(['ok' => false, 'error' => $msg], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    fail('Метод не разрешён');
}

$raw = file_get_contents('php://input');
$data = json_decode($raw, true);
if ($data === null) {
    fail('Невалидный JSON');
}

$mode = isset($data['mode']) ? $data['mode'] : 'full';
$items = [];
if ($mode === 'full' && isset($data['items']) && is_array($data['items'])) {
    $items = $data['items'];
} elseif ($mode === 'single' && isset($data['item']) && is_array($data['item'])) {
    $items = [$data['item']];
} else {
    fail('Нет данных для синхронизации');
}

/* Защита: full с пустым списком не должен удалять всё */
if ($mode === 'full' && count($items) === 0) {
    fail('Пустой список items — отказ, чтобы не удалить весь каталог');
}

$baseDir = realpath(__DIR__ . '/..') . '/images/catalog';
if (!is_dir($baseDir)) {
    if (!@mkdir($baseDir, 0755, true)) {
        fail('Не удалось создать images/catalog/');
    }
}

function safeSegment($s) {
    return preg_replace('/[^a-zA-Z0-9_-]/', '', (string)$s);
}

function removeDir($dir) {
    if (!is_dir($dir)) return;
    $items = scandir($dir);
    foreach ($items as $item) {
        if ($item === '.' || $item === '..') continue;
        $path = $dir . '/' . $item;
        if (is_dir($path)) removeDir($path);
        else @unlink($path);
    }
    @rmdir($dir);
}

$created = [];
$deleted = [];
$errors = [];

$expectedByItem = [];
foreach ($items as $it) {
    $brand = safeSegment($it['brandId'] ?? '');
    $shape = safeSegment($it['shapeId'] ?? '');
    $id    = safeSegment($it['id'] ?? '');
    if (!$brand || !$shape || !$id) {
        $errors[] = 'Пропущена оснастка с неполными полями';
        continue;
    }
    $expectedByItem[] = [$brand, $shape, $id];
}

foreach ($expectedByItem as [$brand, $shape, $id]) {
    $brandDir = $baseDir . '/' . $brand;
    $shapeDir = $brandDir . '/' . $shape;
    $itemDir  = $shapeDir . '/' . $id;
    $clicheDir = $itemDir . '/cliches';

    foreach ([$brandDir, $shapeDir, $itemDir, $clicheDir] as $dir) {
        if (!is_dir($dir)) {
            if (@mkdir($dir, 0755, true)) {
                $created[] = str_replace($baseDir . '/', '', $dir);
            } else {
                $errors[] = 'Не удалось создать: ' . str_replace($baseDir . '/', '', $dir);
            }
        }
    }
}

if ($mode === 'full') {
    $expectedItems = [];
    $expectedShapesByBrand = [];
    $expectedBrands = [];
    foreach ($expectedByItem as [$brand, $shape, $id]) {
        $expectedItems["$brand/$shape/$id"] = true;
        $expectedShapesByBrand[$brand][$shape] = true;
        $expectedBrands[$brand] = true;
    }

    if (is_dir($baseDir)) {
        foreach (scandir($baseDir) as $brand) {
            if ($brand === '.' || $brand === '..') continue;
            $brandPath = $baseDir . '/' . $brand;
            if (!is_dir($brandPath)) continue;

            if (empty($expectedBrands[$brand])) {
                removeDir($brandPath);
                $deleted[] = $brand;
                continue;
            }

            foreach (scandir($brandPath) as $shape) {
                if ($shape === '.' || $shape === '..') continue;
                $shapePath = $brandPath . '/' . $shape;
                if (!is_dir($shapePath)) continue;

                if (empty($expectedShapesByBrand[$brand][$shape])) {
                    removeDir($shapePath);
                    $deleted[] = $brand . '/' . $shape;
                    continue;
                }

                foreach (scandir($shapePath) as $itemId) {
                    if ($itemId === '.' || $itemId === '..') continue;
                    $itemPath = $shapePath . '/' . $itemId;
                    if (!is_dir($itemPath)) continue;
                    if (empty($expectedItems["$brand/$shape/$itemId"])) {
                        removeDir($itemPath);
                        $deleted[] = $brand . '/' . $shape . '/' . $itemId;
                    }
                }
            }
        }
    }
}

echo json_encode([
    'ok' => empty($errors),
    'created' => $created,
    'deleted' => $deleted,
    'errors' => $errors
], JSON_UNESCAPED_UNICODE);