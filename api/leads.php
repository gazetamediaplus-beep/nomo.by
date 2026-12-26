<?php
/**
 * Журнал заявок nomo.by — data/leads.json (без БД, работает на обычном хостинге).
 *
 * POST   /api/leads.php   — добавить заявку (публично, с лимитом частоты)
 * GET    /api/leads.php   — список заявок (только админ, заголовок X-Admin-Token)
 * PATCH  /api/leads.php   — изменить статус { id, status }  (только админ)
 * DELETE /api/leads.php   — очистить журнал { all: true } или { id: N } (только админ)
 *
 * Статусы: new | in_progress | done | canceled
 */
require __DIR__ . '/_init.php';
require __DIR__ . '/_security.php';

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
header('Content-Type: application/json; charset=utf-8');

$STATUSES = ['new', 'in_progress', 'done', 'canceled'];
$TYPES = ['form', 'phone', 'viber', 'telegram', 'email', 'instagram', 'other'];

function leads_read_all() {
    $rows = bm_read_json('leads.json');
    return is_array($rows) ? $rows : [];
}

function leads_write_all($rows) {
    return bm_write_json('leads.json', array_values($rows));
}

function leads_next_id($rows) {
    $max = 0;
    foreach ($rows as $r) { $max = max($max, (int)($r['id'] ?? 0)); }
    return $max + 1;
}

/* ---------- POST: приём заявки с сайта ---------- */
if ($method === 'POST') {
    // Каждая заявка пишет в файл; спам-защита: не больше 8 заявок за 10 минут с одного IP
    if (!bm_rate_limit('lead:' . bm_client_ip(), 8, 600)) {
        bm_json_exit(['ok' => false, 'error' => 'Слишком много запросов'], 429);
    }

    $raw = file_get_contents('php://input', false, null, 0, 16384);
    $data = json_decode($raw, true);
    if (!is_array($data)) bm_json_exit(['ok' => false, 'error' => 'Невалидный JSON'], 400);

    // Honeypot — ловим ботов и делаем вид, что всё ок
    if (!empty($data['hp'])) bm_json_exit(['ok' => true, 'id' => 0]);

    $cut = function ($key, $max) use ($data) {
        if (!isset($data[$key]) || !is_string($data[$key])) return '';
        $v = trim($data[$key]);
        $v = str_replace(["\r", "\n"], ' ', $v);
        return mb_substr($v, 0, $max);
    };

    $name  = $cut('name', 100);
    $phone = $cut('phone', 40);
    if ($name === '' && $phone === '') {
        bm_json_exit(['ok' => false, 'error' => 'Укажите имя или телефон'], 400);
    }

    $type = $cut('contactType', 20);
    if (!in_array($type, $TYPES, true)) $type = 'form';

    $status = $cut('status', 20);
    if (!in_array($status, $STATUSES, true)) $status = 'new';

    $rows = leads_read_all();
    $row = [
        'id'         => leads_next_id($rows),
        'name'       => $name,
        'phone'      => $phone,
        'contactType'=> $type,
        'service'    => $cut('service', 120),
        'message'    => mb_substr(trim((string)($data['message'] ?? '')), 0, 1000),
        'status'     => $status,
        'sourcePage' => $cut('sourcePage', 200),
        'ip'         => bm_client_ip(),
        'createdAt'  => date('c'),
        'updatedAt'  => date('c'),
    ];
    $rows[] = $row;
    if (!leads_write_all($rows)) {
        bm_json_exit(['ok' => false, 'error' => 'Не удалось записать журнал (права на data/)'], 500);
    }
    bm_json_exit(['ok' => true, 'id' => $row['id']]);
}

/* ---------- Ниже — только админ ---------- */
require_once __DIR__ . '/_auth.php';
require_admin();

/* ---------- GET: список ---------- */
if ($method === 'GET') {
    $rows = leads_read_all();
    usort($rows, function ($a, $b) { return ($b['id'] ?? 0) <=> ($a['id'] ?? 0); });
    bm_json_exit(['ok' => true, 'leads' => $rows]);
}

if ($method === 'PATCH') {
    $data = json_decode((string)file_get_contents('php://input', false, null, 0, 4096), true);
    if (!is_array($data)) bm_json_exit(['ok' => false, 'error' => 'Невалидный JSON'], 400);
    $id = (int)($data['id'] ?? 0);
    if ($id <= 0) bm_json_exit(['ok' => false, 'error' => 'Не указан id'], 400);
    $status = (string)($data['status'] ?? '');
    if (!in_array($status, $STATUSES, true)) bm_json_exit(['ok' => false, 'error' => 'Неверный статус'], 400);

    $rows = leads_read_all();
    $found = false;
    foreach ($rows as $i => $r) {
        if ((int)($r['id'] ?? 0) === $id) {
            $rows[$i]['status'] = $status;
            $rows[$i]['updatedAt'] = date('c');
            $found = true;
            break;
        }
    }
    if (!$found) bm_json_exit(['ok' => false, 'error' => 'Заявка не найдена'], 404);
    leads_write_all($rows);
    bm_json_exit(['ok' => true]);
}

if ($method === 'DELETE') {
    $data = json_decode((string)file_get_contents('php://input', false, null, 0, 4096), true);
    if (!is_array($data)) bm_json_exit(['ok' => false, 'error' => 'Невалидный JSON'], 400);
    $rows = leads_read_all();
    if (!empty($data['all'])) {
        leads_write_all([]);
        bm_json_exit(['ok' => true, 'cleared' => true]);
    }
    $id = (int)($data['id'] ?? 0);
    if ($id <= 0) bm_json_exit(['ok' => false, 'error' => 'Не указан id'], 400);
    $left = array_values(array_filter($rows, function ($r) use ($id) { return (int)($r['id'] ?? 0) !== $id; }));
    leads_write_all($left);
    bm_json_exit(['ok' => true]);
}

bm_json_exit(['ok' => false, 'error' => 'Метод не поддерживается'], 405);
