# ============================================================
#  serve.ps1 — минимальный локальный веб-сервер для проекта.
#  Запуск: start-server.bat  (или: powershell -ExecutionPolicy Bypass -File tools\serve.ps1)
#
#  Ничего устанавливать не нужно: используется встроенный в Windows .NET.
#  Сервер однофайловый, отдаёт только файлы проекта, слушает 127.0.0.1.
# ============================================================

param(
    [int]$Port = 8080,
    [switch]$Open,
    [string]$Root = ''
)

$ErrorActionPreference = 'Stop'

if (-not $Root) {
    $Root = Split-Path -Parent $PSScriptRoot
}
$Root = (Resolve-Path -LiteralPath $Root).Path

$mime = @{
    '.html' = 'text/html; charset=utf-8'
    '.htm'  = 'text/html; charset=utf-8'
    '.css'  = 'text/css; charset=utf-8'
    '.js'   = 'application/javascript; charset=utf-8'
    '.mjs'  = 'application/javascript; charset=utf-8'
    '.json' = 'application/json; charset=utf-8'
    '.xml'  = 'application/xml; charset=utf-8'
    '.xsl'  = 'application/xslt+xml; charset=utf-8'
    '.xslt' = 'application/xslt+xml; charset=utf-8'
    '.svg'  = 'image/svg+xml'
    '.png'  = 'image/png'
    '.jpg'  = 'image/jpeg'
    '.jpeg' = 'image/jpeg'
    '.webp' = 'image/webp'
    '.gif'  = 'image/gif'
    '.ico'  = 'image/x-icon'
    '.woff2' = 'font/woff2'
    '.woff' = 'font/woff'
    '.txt'  = 'text/plain; charset=utf-8'
    '.md'   = 'text/plain; charset=utf-8'
}

function Write-Response {
    param(
        [System.IO.Stream]$Stream,
        [int]$Status,
        [string]$StatusText,
        [string]$ContentType,
        [byte[]]$Body
    )

    if ($null -eq $Body) { $Body = [byte[]]::new(0) }

    $head = "HTTP/1.1 $Status $StatusText`r`n" +
            "Content-Type: $ContentType`r`n" +
            "Content-Length: $($Body.Length)`r`n" +
            "Cache-Control: no-store`r`n" +
            "X-Content-Type-Options: nosniff`r`n" +
            "Connection: close`r`n`r`n"

    $headBytes = [System.Text.Encoding]::UTF8.GetBytes($head)
    $Stream.Write($headBytes, 0, $headBytes.Length)
    if ($Body.Length -gt 0) {
        $Stream.Write($Body, 0, $Body.Length)
    }
    $Stream.Flush()
}

function Get-LocalPath {
    param([string]$RootPath, [string]$UrlPath)

    $clean = [System.Uri]::UnescapeDataString($UrlPath)
    $clean = $clean.Split('?')[0].Split('#')[0]
    if ([string]::IsNullOrWhiteSpace($clean) -or $clean -eq '/') {
        $clean = '/index.html'
    }

    $relative = $clean.TrimStart('/').Replace('/', [System.IO.Path]::DirectorySeparatorChar)
    $full = [System.IO.Path]::GetFullPath((Join-Path $RootPath $relative))

    # Защита от выхода за пределы каталога проекта (../..)
    $rootWithSlash = $RootPath.TrimEnd([System.IO.Path]::DirectorySeparatorChar) + [System.IO.Path]::DirectorySeparatorChar
    if (-not $full.StartsWith($rootWithSlash, [System.StringComparison]::OrdinalIgnoreCase)) {
        return $null
    }
    return $full
}

$listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $Port)

try {
    $listener.Start()
}
catch {
    Write-Host ""
    Write-Host "  Не удалось занять порт $Port." -ForegroundColor Red
    Write-Host "  Вероятно, он уже используется. Запустите с другим портом:" -ForegroundColor Yellow
    Write-Host "    .\start-server.bat 8081" -ForegroundColor Yellow
    Write-Host ""
    Read-Host "  Нажмите Enter, чтобы закрыть"
    exit 1
}

$url = "http://localhost:$Port/"
Write-Host ""
Write-Host "  Сайт сети зоомагазинов запущен" -ForegroundColor Green
Write-Host "  Адрес:  $url" -ForegroundColor Cyan
Write-Host "  Папка:  $Root"
Write-Host ""
Write-Host "  Остановить сервер: Ctrl+C или закрыть это окно." -ForegroundColor DarkGray
Write-Host ""

if ($Open) {
    Start-Process $url
}

while ($true) {
    $client = $null
    try {
        $client = $listener.AcceptTcpClient()
        $client.ReceiveTimeout = 5000
        $client.SendTimeout = 15000
        $stream = $client.GetStream()

        # Читаем строку запроса и заголовки (до пустой строки)
        $reader = New-Object System.IO.StreamReader($stream, [System.Text.Encoding]::ASCII, $false, 4096, $true)
        $requestLine = $reader.ReadLine()
        if ([string]::IsNullOrWhiteSpace($requestLine)) { continue }

        while ($true) {
            $line = $reader.ReadLine()
            if ($null -eq $line -or $line -eq '') { break }
        }

        $parts = $requestLine.Split(' ')
        if ($parts.Length -lt 2) {
            Write-Response -Stream $stream -Status 400 -StatusText 'Bad Request' -ContentType 'text/plain; charset=utf-8' -Body ([System.Text.Encoding]::UTF8.GetBytes('400 Bad Request'))
            continue
        }

        $method = $parts[0].ToUpperInvariant()
        $urlPath = $parts[1]

        if ($method -ne 'GET' -and $method -ne 'HEAD') {
            Write-Response -Stream $stream -Status 405 -StatusText 'Method Not Allowed' -ContentType 'text/plain; charset=utf-8' -Body ([System.Text.Encoding]::UTF8.GetBytes('405 Method Not Allowed'))
            continue
        }

        $filePath = Get-LocalPath -RootPath $Root -UrlPath $urlPath

        if ($null -eq $filePath -or -not (Test-Path -LiteralPath $filePath -PathType Leaf)) {
            # Красивая 404-страница проекта, если она есть
            $notFound = Join-Path $Root '404.html'
            if (Test-Path -LiteralPath $notFound -PathType Leaf) {
                $body = [System.IO.File]::ReadAllBytes($notFound)
                Write-Response -Stream $stream -Status 404 -StatusText 'Not Found' -ContentType 'text/html; charset=utf-8' -Body $body
            }
            else {
                Write-Response -Stream $stream -Status 404 -StatusText 'Not Found' -ContentType 'text/plain; charset=utf-8' -Body ([System.Text.Encoding]::UTF8.GetBytes('404 Not Found'))
            }
            Write-Host ("  404  " + $urlPath) -ForegroundColor DarkYellow
            continue
        }

        $ext = [System.IO.Path]::GetExtension($filePath).ToLowerInvariant()
        $contentType = $mime[$ext]
        if (-not $contentType) { $contentType = 'application/octet-stream' }

        $bytes = [System.IO.File]::ReadAllBytes($filePath)
        Write-Response -Stream $stream -Status 200 -StatusText 'OK' -ContentType $contentType -Body $bytes
        Write-Host ("  200  " + $urlPath) -ForegroundColor DarkGray
    }
    catch {
        # Обрыв соединения браузером — не повод падать
        Write-Host ("  !    " + $_.Exception.Message) -ForegroundColor DarkYellow
    }
    finally {
        if ($client) { $client.Close() }
    }
}
