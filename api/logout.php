<?php
require __DIR__ . '/_init.php';
require __DIR__ . '/_auth.php';
require_admin();
bm_session_destroy(admin_token_provided());
bm_json_exit(['ok' => true]);
