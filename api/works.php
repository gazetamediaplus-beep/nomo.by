<?php
/**
 * Примеры работ для посадочных страниц — data/works.json
 *
 * GET    /api/works.php                 — список (публично, данные не секретные)
 * POST   /api/works.php { items: [...] }— сохранить весь список (только админ)
 * PATCH  /api/works.php { item: {...} } — добавить или обновить один пример (только админ)
 * DELETE /api/works.php { id: "..." }   — удалить пример (только админ)
 *
 * После сохранения блок «Примеры работ и сроки» на посадочных страницах
 * (pechati-bereza.php, vizitki-bereza.php, chip-domofona-bereza.php) обновляется сам.
 */
require __DIR__ . '/_init.php';
require __DIR__ . '/_security.php';

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
header('Content-Type: application/json; charset=utf-8');

$TYPES = ['seal', 'stamp', 'paint', 'card', 'flyer', 'booklet', 'brochure', 'chip', 'photo', 'print'];

function works_read() {
    $raw = (string)@file_get_contents(BM_DATA . '/works.json');
    $decoded = json_decode($raw, true);
    if (!is_array($decoded) || !isset($decoded['items']) || !is_array($decoded['items'])) {
        return ['items' => []];
    }
    return $decoded;
}

function works_write(array $doc) {
    $doc['updated'] = date('Y-m-d');
    $doc['note'] = 'Примеры работ для посадочных страниц. Редактируется в админке → вкладка «Примеры работ».';
    $path = BM_DATA . '/works.json';
    $tmp = $path . '.tmp';
    if (@file_put_contents($tmp, json_encode($doc, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), LOCK_EX) === false) {
        return false;
    }
    if (!@rename($tmp, $path)) {
        @unlink($tmp);
        return false;
    }
    return true;
}

/** Приводит один пример к безопасному виду. */
function works_normalize(array $in) {
    global $TYPES;
    $cut = function ($key, $max) use ($in) {
        $v = isset($in[$key]) && is_scalar($in[$key]) ? trim((string)$in[$key]) : '';
        return function_exists('mb_substr') ? mb_substr($v, 0, $max) : substr($v, 0, $max);
    };
    $types = [];
    if (isset($in['types']) && is_array($in['types'])) {
        foreach ($in['types'] as $t) {
            if (in_array((string)$t, $TYPES, true)) $types[] = (string)$t;
        }
    }
    return [
        'id'          => $cut('id', 60) ?: ('w-' . time() . mt_rand(100, 999)),
        'types'       => $types ?: ['seal'],
        'title'       => $cut('title', 160),
        'client'      => $cut('client', 120),
        'description' => $cut('description', 700),
        'timeline'    => $cut('timeline', 80),
        'result'      => $cut('result', 400),
        'date'        => $cut('date', 20),
        'published'   => !empty($in['published']),
        'sortOrder'   => (int)($in['sortOrder'] ?? 100),
    ];
}

/* ---------- GET ---------- */
if ($method === 'GET') {
    bm_json_exit(['ok' => true, 'items' => works_read()['items']]);
}

/* ---------- Ниже — только админ ---------- */
require_once __DIR__ . '/_auth.php';
require_admin();

if ($method === 'POST') {
    $data = json_decode((string)file_get_contents('php://input', false, null, 0, 262144), true);
    if (!is_array($data) || !isset($data['items']) || !is_array($data['items'])) {
        bm_json_exit(['ok' => false, 'error' => 'Невалидный JSON: ожидался items[]'], 400);
    }
    $items = [];
    foreach ($data['items'] as $row) {
        if (!is_array($row) || trim((string)($row['title'] ?? '')) === '') continue;
        $items[] = works_normalize($row);
    }
    usort($items, function ($a, $b) {
        return ($a['sortOrder'] ?? 0) <=> ($b['sortOrder'] ?? 0) ?: strcmp($a['title'], $b['title']);
    });
    if (!works_write(['items' => $items])) {
        bm_json_exit(['ok' => false, 'error' => 'Не удалось записать data/works.json (права на папку data/)'], 500);
    }
    bm_json_exit(['ok' => true, 'count' => count($items)]);
}

if ($method === 'PATCH') {
    $data = json_decode((string)file_get_contents('php://input', false, null, 0, 65536), true);
    if (!is_array($data) || !is_array($data['item'] ?? null)) {
        bm_json_exit(['ok' => false, 'error' => 'Невалидный JSON: ожидался item{}'], 400);
    }
    $item = works_normalize($data['item']);
    if (trim($item['title']) === '') bm_json_exit(['ok' => false, 'error' => 'Укажите название примера'], 400);

    $doc = works_read();
    $found = false;
    foreach ($doc['items'] as $i => $row) {
        if ((string)($row['id'] ?? '') === $item['id']) {
            $doc['items'][$i] = $item;
            $found = true;
            break;
        }
    }
    if (!$found) $doc['items'][] = $item;
    if (!works_write($doc)) {
        bm_json_exit(['ok' => false, 'error' => 'Не удалось записать data/works.json'], 500);
    }
    bm_json_exit(['ok' => true, 'item' => $item]);
}

if ($method === 'DELETE') {
    $data = json_decode((string)file_get_contents('php://input', false, null, 0, 4096), true);
    $id = (string)($data['id'] ?? '');
    if ($id === '') bm_json_exit(['ok' => false, 'error' => 'Не указан id'], 400);
    $doc = works_read();
    $left = array_values(array_filter($doc['items'], function ($r) use ($id) {
        return (string)($r['id'] ?? '') !== $id;
    }));
    if (!works_write(['items' => $left])) {
        bm_json_exit(['ok' => false, 'error' => 'Не удалось записать data/works.json'], 500);
    }
    bm_json_exit(['ok' => true, 'count' => count($left)]);
}

bm_json_exit(['ok' => false, 'error' => 'Метод не поддерживается'], 405);
