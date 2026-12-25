<?php
/**
 * api/list-backups.php
 * Список бэкапов в data/backups/ + скачивание.
 *
 * GET                       → список бэкапов (JSON)
 * GET ?download=<folder>    → zip всего бэкапа
 * GET ?download=<folder>&file=<name> → один файл
 */

require __DIR__ . '/_init.php';
require __DIR__ . '/_auth.php';
require_admin();

$root = realpath(__DIR__ . '/..');
if ($root === false) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Не удалось определить корень сайта'], JSON_UNESCAPED_UNICODE);
    exit;
}

$backupsDir = $root . '/data/backups';

if (isset($_GET['download'])) {
    $folder = preg_replace('/[^a-zA-Z0-9_\-]/', '', (string)$_GET['download']);
    $file   = isset($_GET['file']) ? preg_replace('/[^a-zA-Z0-9_.\-]/', '', (string)$_GET['file']) : '';

    $dir = $backupsDir . '/' . $folder;
    if ($folder === '' || !is_dir($dir)) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'error' => 'Бэкап не найден'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    if ($file === '') {
        if (!class_exists('ZipArchive')) {
            http_response_code(500);
            echo json_encode(['ok' => false, 'error' => 'ZipArchive недоступен на сервере'], JSON_UNESCAPED_UNICODE);
            exit;
        }
        $zipPath = sys_get_temp_dir() . '/backup-' . $folder . '-' . uniqid() . '.zip';
        $zip = new ZipArchive();
        if ($zip->open($zipPath, ZipArchive::CREATE) !== true) {
            http_response_code(500);
            echo json_encode(['ok' => false, 'error' => 'Не удалось создать zip'], JSON_UNESCAPED_UNICODE);
            exit;
        }
        foreach (scandir($dir) as $f) {
            if ($f === '.' || $f === '..') continue;
            $fp = $dir . '/' . $f;
            if (is_file($fp)) $zip->addFile($fp, $f);
        }
        $zip->close();
        header('Content-Type: application/zip');
        header('Content-Disposition: attachment; filename="backup-' . $folder . '.zip"');
        header('Content-Length: ' . filesize($zipPath));
        readfile($zipPath);
        @unlink($zipPath);
        exit;
    }

    $filePath = $dir . '/' . $file;
    $realFile = realpath($filePath);
    $realDir  = realpath($dir);
    if (!$realFile || !$realDir || strpos($realFile, $realDir . DIRECTORY_SEPARATOR) !== 0 || !is_file($realFile)) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'error' => 'Файл не найден'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    header('Content-Type: application/octet-stream');
    header('Content-Disposition: attachment; filename="' . basename($realFile) . '"');
    header('Content-Length: ' . filesize($realFile));
    readfile($realFile);
    exit;
}

$list = [];
if (is_dir($backupsDir)) {
    foreach (scandir($backupsDir) as $f) {
        if ($f === '.' || $f === '..') continue;
        $dir = $backupsDir . '/' . $f;
        if (!is_dir($dir)) continue;
        $meta = [];
        $metaPath = $dir . '/backup-meta.json';
        if (is_file($metaPath)) {
            $meta = json_decode(@file_get_contents($metaPath), true) ?: [];
        }
        $files = [];
        $totalSize = 0;
        foreach (scandir($dir) as $ff) {
            if ($ff === '.' || $ff === '..' || $ff === 'backup-meta.json') continue;
            $fp = $dir . '/' . $ff;
            if (is_file($fp)) {
                $files[] = $ff;
                $totalSize += filesize($fp);
            }
        }
        $list[] = [
            'folder' => $f,
            'meta' => $meta,
            'files' => $files,
            'size' => $totalSize,
            'mtime' => filemtime($dir)
        ];
    }
    usort($list, function($a, $b) { return $b['mtime'] - $a['mtime']; });
}

echo json_encode(['ok' => true, 'backups' => $list], JSON_UNESCAPED_UNICODE);