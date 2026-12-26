<?php
/**
 * Публичный API ИИ-ассистента (используется assistant.html и окном на сайте).
 *
 *   GET  ?action=status               — подключён ли ИИ (без секретов)
 *   GET  ?action=offers&topics=paint,refill,restore,pads
 *                                      — краски с ценами, услуги заправки/восстановления, подушки по размерам
 *   POST {action:"chat", message, history[], answers{}, step}
 *                                      — ответ модели (DeepSeek/Qwen) по базе знаний и шаблону
 *   POST {action:"order", channel:"bot"|"email"|"viber"|"telegram", message, name, phone}
 *                                      — заявка с макетом: bot — Telegram-бот сайта, email — на почту,
 *                                        viber/telegram — только запись в журнал (клиент пишет сам из своего мессенджера)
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
        bm_json_exit([
            'ok' => true, 'ai' => bm_ai_is_ready($cfg), 'contacts' => $cfg['contacts'],
            // false — владелец отключил ИИ-агента в админке: на сайте его показывать не нужно
            'widget' => !isset($cfg['widgetEnabled']) || !empty($cfg['widgetEnabled']),
        ]);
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
    if (isset($cfg['widgetEnabled']) && empty($cfg['widgetEnabled'])) bm_json_exit(['ok' => true, 'mode' => 'fallback', 'reason' => 'widget_off']);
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

/* ---------- POST order: заявка с макетом (выбор канала) ---------- */
if ($action === 'order') {
    $channel = (string)($data['channel'] ?? 'bot');
    if (!in_array($channel, ['bot', 'email', 'viber', 'telegram'], true)) bm_json_exit(['ok' => false, 'error' => 'Неизвестный канал'], 400);
    if (!bm_rate_limit('ai-order:' . bm_client_ip(), 8, 600)) {
        bm_json_exit(['ok' => false, 'error' => 'Слишком много заявок. Позвоните: ' . $cfg['contacts']['phoneText']], 429);
    }
    $cut = function ($key, $max) use ($data) {
        $v = isset($data[$key]) && is_string($data[$key]) ? trim($data[$key]) : '';
        return mb_substr(str_replace("\r", '', $v), 0, $max);
    };
    $message = $cut('message', 3000);
    $name = str_replace("\n", ' ', $cut('name', 100));
    $phone = str_replace("\n", ' ', $cut('phone', 40));
    $service = str_replace("\n", ' ', $cut('service', 120));
    if ($message === '') bm_json_exit(['ok' => false, 'error' => 'Пустая заявка'], 400);
    // в Telegram-бот и на почту заявка уходит с нашей стороны — телефон обязателен;
    // в Viber / Telegram клиент отправляет сообщение сам, телефон необязателен
    if (in_array($channel, ['bot', 'email'], true) && strlen(preg_replace('/\D/', '', $phone)) < 7) {
        bm_json_exit(['ok' => false, 'error' => 'Укажите телефон для связи'], 400);
    }

    $text = "🆕 Заявка с макетом (ИИ-ассистент nomo.by)\n\n" . $message . "\n\n— — —\n"
          . ($name !== '' ? "Имя: $name\n" : '') . ($phone !== '' ? "Телефон: $phone\n" : '')
          . "Канал: " . ['bot' => 'Telegram-бот', 'email' => 'e-mail', 'viber' => 'Viber', 'telegram' => 'Telegram'][$channel];

    $sent = false; $tgOk = false; $mailOk = false;
    if ($channel === 'bot') {
        $tgOk = bm_ai_telegram_send($text);
        $sent = $tgOk;
    } elseif ($channel === 'email') {
        $ORDER_EMAIL = '';
        $local = __DIR__ . '/telegram-config.php';
        if (is_file($local)) { require $local; }
        $to = !empty($ORDER_EMAIL) ? $ORDER_EMAIL : ($cfg['contacts']['email'] ?: 'gazeta_media@mail.ru');
        $headers = "From: nomo.by <noreply@nomo.by>\r\n"
            . "MIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64";
        $subject = '=?UTF-8?B?' . base64_encode('Заявка с макетом nomo.by ' . date('d.m.Y H:i')) . '?=';
        $mailOk = function_exists('mail') && @mail($to, $subject, chunk_split(base64_encode($text)), $headers);
        $sent = $mailOk;
    } else {
        $sent = true; // отправляет сам клиент из мессенджера; здесь — только журнал
    }

    $id = false;
    if ($name !== '' || $phone !== '') {
        $types = ['bot' => 'telegram', 'email' => 'email', 'viber' => 'viber', 'telegram' => 'telegram'];
        $id = bm_lead_journal_append([
            'name' => $name, 'phone' => $phone, 'contactType' => $types[$channel],
            'service' => $service !== '' ? $service : 'Заявка с макетом (ассистент)',
            'message' => str_replace("\n", '; ', $message), 'sourcePage' => 'assistant.html',
            'status' => 'new',
        ]);
    }
    if (!$sent) {
        if ($id !== false) {
            // заявка не потеряна — она есть в журнале; сообщаем, что канал не сработал
            bm_json_exit(['ok' => false, 'saved' => true, 'error' => 'Не удалось доставить выбранным способом, заявка сохранена в журнале. Выберите другой способ или позвоните: ' . $cfg['contacts']['phoneText']], 502);
        }
        bm_json_exit(['ok' => false, 'error' => 'Не удалось отправить. Выберите другой способ или позвоните: ' . $cfg['contacts']['phoneText']], 502);
    }
    bm_json_exit(['ok' => true, 'channel' => $channel]);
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
