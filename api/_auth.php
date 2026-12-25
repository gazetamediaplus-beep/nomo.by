<?php
/**
 * Общая проверка админского токена для api/*.php.
 * Подключать в начале каждого защищённого эндпоинта:
 *   require __DIR__ . '/_auth.php';
 *   require_admin();
 */

function admin_token_expected() {
    $path = __DIR__ . '/../data/admin-token.txt';
    if (!is_file($path)) return '';
    $raw = @file_get_contents($path);
    if ($raw === false) return '';
    return trim($raw);
}

function require_admin() {
    $expected = admin_token_expected();
    if ($expected === '') {
        http_response_code(500);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['ok' => false, 'error' => 'Сервер не настроен: нет data/admin-token.txt'], JSON_UNESCAPED_UNICODE);
        exit;
    }

        $provided = '';
    if (isset($_SERVER['HTTP_X_ADMIN_TOKEN'])) {
        $provided = trim($_SERVER['HTTP_X_ADMIN_TOKEN']);
    } elseif (isset($_POST['admin_token'])) {
        $provided = trim($_POST['admin_token']);
    } elseif (isset($_GET['token'])) {
        $provided = trim($_GET['token']);
    }

    if ($provided === '' || !hash_equals($expected, $provided)) {
        http_response_code(403);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['ok' => false, 'error' => 'Доступ запрещён'], JSON_UNESCAPED_UNICODE);
        exit;
    }
}