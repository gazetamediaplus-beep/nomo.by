<?php
/**
 * Публичный API ИИ-ассистента (используется assistant.html и окном на сайте).
 *
 *   GET  ?action=status               — подключён ли ИИ (без секретов)
 *   GET  ?action=offers&topics=paint,refill,restore,pads
 *                                      — краски с ценами, услуги заправки/восстановления, подушки по размерам
 *   POST {action:"chat", message, history[], answers{}, step}
 *                                      — ответ модели (DeepSeek/Qwen) по базе знаний и шаблону
 *   POST {action:"escalate", question, phone, name, context}
 *                                      — вопрос менеджеру: Telegram + журнал заявок
 *
 * Если ИИ не подключён или недоступен, chat отвечает mode="fallback" — страница
 * продолжает работать на встроенном разборе без ИИ.
 */
require __DIR__ . '/_init.php';
require_once __DIR__ . '/_ai-lib.php';
require_once __DIR__ . '/_lead-journal.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$cfg = bm_ai_config();

/* ---------- GET ---------- */
if ($method === 'GET') {
    $action = (string)($_GET['action'] ?? 'status');
    if ($action === 'status') {
        bm_json_exit(['ok' => true, 'ai' => bm_ai_is_ready($cfg), 'contacts' => $cfg['contacts']]);
    }
    if ($action === 'offers') {
        $allowed = ['paint', 'refill', 'restore', 'pads'];
        $topics = array_values(array_intersect($allowed, array_map('trim', explode(',', (string)($_GET['topics'] ?? 'paint,refill,restore,pads')))));
        $k = bm_ai_knowledge_get($cfg);
        bm_json_exit(['ok' => true, 'offers' => bm_ai_offers($k, $cfg, $topics), 'contacts' => $cfg['contacts']]);
    }
    bm_json_exit(['ok' => false, 'error' => 'Неизвестное действие'], 400);
}

if ($method !== 'POST') bm_json_exit(['ok' => false, 'error' => 'Метод не разрешён'], 405);

$raw = file_get_contents('php://input', false, null, 0, 24576);
$data = json_decode($raw, true);
if (!is_array($data)) bm_json_exit(['ok' => false, 'error' => 'Невалидный JSON'], 400);
if (!empty($data['hp'])) bm_json_exit(['ok' => true, 'mode' => 'fallback']);

$action = (string)($data['action'] ?? 'chat');

/* ---------- POST chat ---------- */
if ($action === 'chat') {
    if (!bm_ai_is_ready($cfg)) bm_json_exit(['ok' => true, 'mode' => 'fallback', 'reason' => 'disabled']);

    $message = trim((string)($data['message'] ?? ''));
    if ($message === '') bm_json_exit(['ok' => false, 'error' => 'Пустое сообщение'], 400);

    if (!bm_rate_limit('ai:' . bm_client_ip(), 24, 600)) {
        bm_json_exit(['ok' => true, 'mode' => 'fallback', 'reason' => 'rate']);
    }
    $usage = bm_ai_usage_today();
    if ((int)$cfg['dailyLimit'] > 0 && (int)$usage['count'] >= (int)$cfg['dailyLimit']) {
        bm_json_exit(['ok' => true, 'mode' => 'fallback', 'reason' => 'limit']);
    }

    $history = is_array($data['history'] ?? null) ? $data['history'] : [];
    $answers = bm_ai_clean_answers($data['answers'] ?? []);
    $step = mb_substr(trim((string)($data['step'] ?? '')), 0, 300);

    $k = bm_ai_knowledge_get($cfg);
    $r = bm_ai_chat($cfg, $k, $message, $history, $answers, $step);
    if (!$r['ok']) {
        bm_write_json('ai-last-error.json', ['at' => date('c'), 'error' => $r['error']]);
        bm_json_exit(['ok' => true, 'mode' => 'fallback', 'reason' => 'error']);
    }
    if ($r['need_manager']) {
        bm_ai_log_unanswered($r['manager_question'] !== '' ? $r['manager_question'] : $message, 'нет ответа в базе знаний');
    }
    bm_json_exit([
        'ok' => true, 'mode' => 'ai', 'reply' => $r['reply'], 'answers' => $r['answers'], 'topics' => $r['topics'],
        'offers' => $r['offers'], 'needManager' => $r['need_manager'], 'managerQuestion' => $r['manager_question'],
        'contacts' => $cfg['contacts'],
    ]);
}

/* ---------- POST escalate ---------- */
if ($action === 'escalate') {
    if (!bm_rate_limit('ai-esc:' . bm_client_ip(), 5, 600)) {
        bm_json_exit(['ok' => false, 'error' => 'Слишком много обращений. Позвоните: ' . $cfg['contacts']['phoneText']], 429);
    }
    $cut = function ($key, $max) use ($data) {
        $v = isset($data[$key]) && is_string($data[$key]) ? trim($data[$key]) : '';
        return mb_substr(str_replace("\r", '', $v), 0, $max);
    };
    $question = $cut('question', 700);
    $phone = $cut('phone', 40);
    $name = $cut('name', 100);
    $context = $cut('context', 900);
    if ($question === '') bm_json_exit(['ok' => false, 'error' => 'Опишите вопрос'], 400);
    if (strlen(preg_replace('/\D/', '', $phone)) < 7) bm_json_exit(['ok' => false, 'error' => 'Укажите телефон для связи'], 400);

    $text = "❓ Вопрос от ИИ-ассистента (в базе знаний нет ответа)\n\n"
          . "Вопрос клиента: $question\n"
          . ($context !== '' ? "Что уже известно:\n$context\n" : '')
          . "\n— — —\n" . ($name !== '' ? "Имя: $name\n" : '') . "Телефон: $phone\n"
          . "Ответьте клиенту в Telegram/Viber или перезвоните. Источник: ассистент на nomo.by";

    $tgOk = !empty($cfg['notifyTelegram']) ? bm_ai_telegram_send($text) : false;
    $id = bm_lead_journal_append([
        'name' => $name, 'phone' => $phone, 'contactType' => 'form', 'service' => 'Вопрос ИИ-ассистенту',
        'message' => $question . ($context !== '' ? ' | ' . str_replace("\n", '; ', $context) : ''), 'sourcePage' => 'assistant.html', 'status' => 'new',
    ]);
    if (!$tgOk && $id === false) bm_json_exit(['ok' => false, 'error' => 'Не удалось отправить. Позвоните: ' . $cfg['contacts']['phoneText']], 500);
    bm_json_exit(['ok' => true, 'telegram' => $tgOk]);
}

bm_json_exit(['ok' => false, 'error' => 'Неизвестное действие'], 400);
