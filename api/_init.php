<?php
// api/_init.php Ч подключать первым в каждом api/*.php и product.php
ini_set('display_errors', '0');
ini_set('display_startup_errors', '0');
ini_set('log_errors', '1');
ini_set('error_log', __DIR__ . '/../data/php-errors.log');
error_reporting(E_ALL);