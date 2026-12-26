<?php
/**
 * Запись заявки в журнал data/leads.json.
 * Подключается из api/send-order.php — НЕ требует HTTP-запроса и не может сломать отправку заявки.
 *
 *   require_once __DIR__ . '/_lead-journal.php';
 *   bm_lead_journal_append(['name' => $name, 'phone' => $phone, ...]);
 */
if (!defined('BM_DATA')) {
    require_once __DIR__ . '/_security.php';
}

if (!function_exists('bm_lead_journal_append')) {

    /**
     * @param array $fields имя, телефон, тип обращения, услуга, комментарий, страница, статус
     * @return int|false id новой записи или false при ошибке
     */
    function bm_lead_journal_append(array $fields) {
        try {
            $path = BM_DATA . '/leads.json';
            $rows = [];
            if (is_file($path)) {
                $decoded = json_decode((string)@file_get_contents($path), true);
                if (is_array($decoded)) $rows = $decoded;
            }

            $max = 0;
            foreach ($rows as $r) { $max = max($max, (int)($r['id'] ?? 0)); }

            $cut = function ($key, $limit) use ($fields) {
                $v = isset($fields[$key]) && is_scalar($fields[$key]) ? trim((string)$fields[$key]) : '';
                $v = str_replace(["\r", "\n"], ' ', $v);
                return function_exists('mb_substr') ? mb_substr($v, 0, $limit) : substr($v, 0, $limit);
            };

            $statuses = ['new', 'in_progress', 'done', 'canceled'];
            $types = ['form', 'phone', 'viber', 'telegram', 'email', 'instagram', 'other'];

            $status = $cut('status', 20);
            if (!in_array($status, $statuses, true)) $status = 'new';
            $type = $cut('contactType', 20);
            if (!in_array($type, $types, true)) $type = 'form';

            $now = date('c');
            $row = [
                'id'          => $max + 1,
                'name'        => $cut('name', 100),
                'phone'       => $cut('phone', 40),
                'contactType' => $type,
                'service'     => $cut('service', 120),
                'message'     => function_exists('mb_substr') ? mb_substr($cut('message', 1200), 0, 1200) : $cut('message', 1200),
                'status'      => $status,
                'sourcePage'  => $cut('sourcePage', 200),
                'ip'          => function_exists('bm_client_ip') ? bm_client_ip() : '',
                'createdAt'   => $now,
                'updatedAt'   => $now,
            ];
            $rows[] = $row;

            // Атомарная запись с блокировкой, чтобы не потерять заявки при одновременной отправке
            $tmp = $path . '.tmp';
            if (@file_put_contents($tmp, json_encode($rows, JSON_UNESCAPED_UNICODE), LOCK_EX) === false) {
                return false;
            }
            if (!@rename($tmp, $path)) {
                @unlink($tmp);
                return false;
            }
            return $row['id'];
        } catch (Exception $e) {
            error_log('lead-journal: ' . $e->getMessage());
            return false;
        } catch (Throwable $e) {
            error_log('lead-journal: ' . $e->getMessage());
            return false;
        }
    }
}
