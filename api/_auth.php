<?php
/**
 * Проверка админской сессии для api/*.php.
 * Принимаются только временные токены, выданные после входа по паролю (и 2FA).
 * Старый постоянный токен из data/admin-token.txt больше НЕ действует.
 */
require_once __DIR__ . '/_security.php';

function admin_token_provided() {
    foreach ([$_SERVER['HTTP_X_ADMIN_TOKEN'] ?? null, $_POST['admin_token'] ?? null, $_GET['token'] ?? null] as $t) {
        if (is_string($t) && trim($t) !== '') return trim($t);
    }
    return '';
}

function require_admin() {
    if (!bm_session_valid(admin_token_provided())) {
        bm_json_exit(['ok' => false, 'error' => 'Доступ запрещён. Войдите в админку заново.'], 403);
    }
}
