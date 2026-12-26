<?php
/**
 * Админ-API ИИ-ассистента (только после входа в админку, заголовок X-Admin-Token).
 *
 *   GET                               — настройки (ключ маскируется), состояние знаний, счётчики, журнал
 *   POST {action:"set_widget", enabled:bool}
 *                                     — показать / скрыть ИИ-агента на сайте (быстрый переключатель)
 *   POST {action:"save", ...}         — сохранить настройки (пустой apiKey = оставить прежний)
 *   POST {action:"test", apiKey?, provider?, model?, baseUrl?}
 *                                     — проверить подключение к DeepSeek / Qwen
 *   POST {action:"analyze"}           — проанализировать сайт и обновить images/escizy/site-knowledge.json
 *   POST {action:"ask", message}      — пробный вопрос ассистенту (как от клиента)
 *   POST {action:"clear_unanswered"}  — очистить журнал вопросов без ответа
 */
require __DIR__ . '/_init.php';
require __DIR__ . '/_auth.php';
require_once __DIR__ . '/_ai-lib.php';

require_admin();

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$cfg = bm_ai_config();

function ai_admin_state($cfg) {
    $info = bm_ai_provider_info($cfg);
    $k = bm_ai_knowledge_load();
    $kinfo = null;
    if ($k) {
        $path = BM_ROOT . '/' . $k['_path'];
        $kinfo = [
            'path' => $k['_path'], 'generatedAt' => $k['generatedAt'], 'stats' => $k['stats'] ?? [],
            'bytes' => (int)@filesize($path),
        ];
    }
    $pub = $cfg;
    $pub['apiKeyMasked'] = bm_ai_mask_key($cfg['apiKey']);
    $pub['hasKey'] = trim((string)$cfg['apiKey']) !== '';
    unset($pub['apiKey']);
    $err = bm_read_json('ai-last-error.json');
    return [
        'ok' => true,
        'config' => $pub,
        'providers' => bm_ai_providers(),
        'effective' => ['url' => $info['url'], 'model' => $info['model'], 'label' => $info['label']],
        'ready' => bm_ai_is_ready($cfg),
        'knowledge' => $kinfo,
        'usage' => bm_ai_usage_today(),
        'unanswered' => array_slice(bm_read_json('ai-unanswered.json'), 0, 30),
        'lastError' => $err ?: null,
        'writableKnowledgeDir' => is_dir(BM_ROOT . '/images/escizy') && is_writable(BM_ROOT . '/images/escizy'),
        'writableData' => is_writable(BM_DATA),
        'php' => PHP_VERSION, 'curl' => function_exists('curl_init'),
    ];
}

function ai_admin_analyze(&$cfg) {
    $k = bm_ai_build_knowledge($cfg);
    $to = '';
    if (!bm_ai_knowledge_save($k, $to)) {
        bm_json_exit(['ok' => false, 'error' => 'Не удалось записать файл знаний. Дайте права на запись папке images/escizy/ (или data/).'], 500);
    }
    $cfg['lastAnalyze'] = ['at' => date('c'), 'path' => $to, 'stats' => $k['stats']];
    bm_ai_config_save($cfg);
    return $k;
}

if ($method === 'GET') bm_json_exit(ai_admin_state($cfg));
if ($method !== 'POST') bm_json_exit(['ok' => false, 'error' => 'Метод не разрешён'], 405);

$data = json_decode((string)file_get_contents('php://input', false, null, 0, 262144), true);
if (!is_array($data)) bm_json_exit(['ok' => false, 'error' => 'Невалидный JSON'], 400);
$action = (string)($data['action'] ?? '');

/* ---------- set_widget: быстрое включение / отключение ИИ-агента на сайте ---------- */
if ($action === 'set_widget') {
    $cfg['widgetEnabled'] = !empty($data['enabled']);
    if (!bm_ai_config_save($cfg)) {
        bm_json_exit(['ok' => false, 'error' => 'Не удалось записать настройки: дайте права на запись папке data/ (chmod 775).'], 500);
    }
    bm_json_exit(ai_admin_state(bm_ai_config()));
}

/* ---------- save ---------- */
if ($action === 'save') {
    $providers = bm_ai_providers();
    $p = (string)($data['provider'] ?? $cfg['provider']);
    if (isset($providers[$p])) $cfg['provider'] = $p;

    $key = isset($data['apiKey']) && is_string($data['apiKey']) ? trim($data['apiKey']) : '';
    if (!empty($data['clearKey'])) { $cfg['apiKey'] = ''; }
    elseif ($key !== '') {
        if (preg_match('/\s/', $key) || strlen($key) < 12 || strlen($key) > 300) bm_json_exit(['ok' => false, 'error' => 'Ключ выглядит неверно: уберите пробелы и скопируйте его целиком.'], 400);
        $cfg['apiKey'] = $key;
    }
    $cfg['enabled'] = !empty($data['enabled']);
    if (array_key_exists('widgetEnabled', $data)) $cfg['widgetEnabled'] = !empty($data['widgetEnabled']);
    $cfg['model'] = mb_substr(trim((string)($data['model'] ?? '')), 0, 80);
    $base = trim((string)($data['baseUrl'] ?? ''));
    if ($base !== '' && !preg_match('#^https://#i', $base)) bm_json_exit(['ok' => false, 'error' => 'Адрес API должен начинаться с https://'], 400);
    $cfg['baseUrl'] = mb_substr($base, 0, 200);
    $cfg['temperature'] = max(0, min(1.2, (float)($data['temperature'] ?? 0.3)));
    $cfg['maxTokens'] = max(200, min(3000, (int)($data['maxTokens'] ?? 900)));
    $cfg['dailyLimit'] = max(0, min(100000, (int)($data['dailyLimit'] ?? 400)));
    $cfg['notifyTelegram'] = !empty($data['notifyTelegram']);
    $cfg['notes'] = mb_substr(trim((string)($data['notes'] ?? '')), 0, 6000);

    if (isset($data['services']) && is_array($data['services'])) {
        $kinds = ['refill', 'restore', 'info'];
        $svc = []; $i = 0;
        foreach (array_slice($data['services'], 0, 60) as $s) {
            if (!is_array($s)) continue;
            $title = mb_substr(trim((string)($s['title'] ?? '')), 0, 140);
            if ($title === '') continue;
            $kind = in_array(($s['kind'] ?? ''), $kinds, true) ? $s['kind'] : 'info';
            $svc[] = [
                'id' => preg_replace('/[^a-z0-9_-]/i', '', (string)($s['id'] ?? '')) ?: ('s' . (++$i) . substr(md5($title), 0, 4)),
                'kind' => $kind, 'title' => $title,
                'price' => mb_substr(trim((string)($s['price'] ?? '')), 0, 60),
                'note' => mb_substr(trim((string)($s['note'] ?? '')), 0, 600),
            ];
        }
        $cfg['services'] = $svc;
    }
    if (isset($data['contacts']) && is_array($data['contacts'])) {
        foreach (['phone', 'phoneText', 'viber', 'telegram', 'email', 'address', 'hours'] as $f) {
            if (isset($data['contacts'][$f]) && is_string($data['contacts'][$f])) $cfg['contacts'][$f] = mb_substr(trim($data['contacts'][$f]), 0, 200);
        }
    }
    if (!bm_ai_config_save($cfg)) {
        bm_json_exit(['ok' => false, 'error' => 'Не удалось записать настройки: дайте права на запись папке data/ (chmod 775).'], 500);
    }
    // знания содержат копию услуг и контактов — обновляем, чтобы правки сразу попали в чат
    $k = bm_ai_build_knowledge($cfg);
    $to = '';
    bm_ai_knowledge_save($k, $to);
    bm_json_exit(ai_admin_state(bm_ai_config()));
}

/* ---------- test ---------- */
if ($action === 'test') {
    $t = $cfg;
    if (isset($data['provider']) && isset(bm_ai_providers()[$data['provider']])) $t['provider'] = $data['provider'];
    if (!empty($data['apiKey']) && is_string($data['apiKey'])) $t['apiKey'] = trim($data['apiKey']);
    if (isset($data['model'])) $t['model'] = trim((string)$data['model']);
    if (isset($data['baseUrl'])) $t['baseUrl'] = trim((string)$data['baseUrl']);
    if (trim((string)$t['apiKey']) === '') bm_json_exit(['ok' => false, 'error' => 'Сначала вставьте ключ API.'], 400);
    if (trim((string)$t['baseUrl']) !== '' && !preg_match('#^https://#i', $t['baseUrl'])) bm_json_exit(['ok' => false, 'error' => 'Адрес API должен начинаться с https://'], 400);
    $t['maxTokens'] = 60; $t['temperature'] = 0;
    $r = bm_ai_complete($t, [
        ['role' => 'system', 'content' => 'Отвечай одним JSON-объектом.'],
        ['role' => 'user', 'content' => 'Верни JSON {"ok":true,"hello":"привет из Беларуси"}'],
    ], true);
    $info = bm_ai_provider_info($t);
    $res = ['at' => date('c'), 'ok' => $r['ok'], 'ms' => $r['ms'], 'provider' => $info['label'], 'model' => $info['model'], 'error' => $r['error'], 'reply' => $r['ok'] ? mb_substr($r['text'], 0, 200) : ''];
    $cfg['lastTest'] = $res;
    bm_ai_config_save($cfg);
    bm_json_exit(['ok' => true, 'test' => $res]);
}

/* ---------- analyze ---------- */
if ($action === 'analyze') {
    $k = ai_admin_analyze($cfg);
    bm_json_exit(ai_admin_state(bm_ai_config()));
}

/* ---------- ask (пробный вопрос) ---------- */
if ($action === 'ask') {
    if (trim((string)$cfg['apiKey']) === '') bm_json_exit(['ok' => false, 'error' => 'Ключ API не задан.'], 400);
    $msg = trim((string)($data['message'] ?? ''));
    if ($msg === '') bm_json_exit(['ok' => false, 'error' => 'Введите вопрос'], 400);
    $k = bm_ai_knowledge_get($cfg);
    $r = bm_ai_chat($cfg, $k, $msg, [], [], '');
    if (!$r['ok']) bm_json_exit(['ok' => false, 'error' => $r['error']], 502);
    bm_json_exit(['ok' => true, 'result' => $r]);
}

if ($action === 'clear_unanswered') {
    bm_write_json('ai-unanswered.json', []);
    bm_json_exit(ai_admin_state($cfg));
}

bm_json_exit(['ok' => false, 'error' => 'Неизвестное действие'], 400);
