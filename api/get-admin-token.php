<?php
/** Проверяет, что сессия администратора ещё действует. */
require __DIR__ . '/_init.php';
require __DIR__ . '/_auth.php';
require_admin();
bm_json_exit(['ok' => true, 'token' => admin_token_provided()]);
