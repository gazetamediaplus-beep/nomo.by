<?php
require __DIR__ . '/_auth.php';
require_admin();

header('Content-Type: application/json; charset=utf-8');

$baseDir = realpath(__DIR__ . '/..') . '/images';
$folders = ['products', 'bodies', 'cliches', 'pads', 'cards', 'photos', 'chips', 'brand'];

$result = ['ok' => true, 'created' => [], 'existing' => [], 'errors' => []];

if (!file_exists($baseDir)) {
    if (!@mkdir($baseDir, 0755, true)) {
        $result['ok'] = false;
        $result['errors'][] = "Не удалось создать базовую папку: images";
        echo json_encode($result, JSON_UNESCAPED_UNICODE);
        exit;
    }
    $result['created'][] = 'images';
}

foreach ($folders as $folder) {
    $path = $baseDir . '/' . $folder;
    if (!file_exists($path)) {
        if (@mkdir($path, 0755, true)) {
            $result['created'][] = 'images/' . $folder;
        } else {
            $result['errors'][] = "Не удалось создать: images/$folder";
        }
    } else {
        $result['existing'][] = 'images/' . $folder;
    }
}

$result['ok'] = empty($result['errors']);
echo json_encode($result, JSON_UNESCAPED_UNICODE);