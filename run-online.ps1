# Dua web RMS len mang tam thoi de thuyet trinh / demo: MySQL + rms.jar + Cloudflare Tunnel.
# Chay:  powershell -ExecutionPolicy Bypass -File .\run-online.ps1
# Tat :  Ctrl+C (tat ca web va tunnel). Dia chi https://....trycloudflare.com doi moi lan chay.
# Sua code thi dong goi lai jar truoc: docs/trien-khai/TRIEN_KHAI.md muc 1.
# (Viet khong dau: PowerShell 5.1 doc sai tieng Viet trong file .ps1 khong co BOM.)
[CmdletBinding()]
param(
    [int]$Port = 8080,
    [string]$MySqlService = 'MySQL84'
)
$ErrorActionPreference = 'Stop'

$backend = Join-Path $PSScriptRoot 'backend'
$jar = Join-Path $backend 'target\rms.jar'
$logDir = Join-Path $backend 'target'
$appLog = Join-Path $logDir 'demo-app.log'
$appErr = Join-Path $logDir 'demo-app-err.log'
$tunnelLog = Join-Path $logDir 'demo-tunnel.log'
$tunnelOut = Join-Path $logDir 'demo-tunnel-out.log'

if (-not (Test-Path $jar)) { throw "Chua co $jar - dong goi truoc (TRIEN_KHAI.md muc 1)." }

$cloudflared = (Get-Command cloudflared -ErrorAction SilentlyContinue).Source
if (-not $cloudflared) {
    $cloudflared = "${env:ProgramFiles(x86)}\cloudflared\cloudflared.exe", "$env:ProgramFiles\cloudflared\cloudflared.exe" |
        Where-Object { Test-Path $_ } | Select-Object -First 1
}
if (-not $cloudflared) { throw 'Chua cai cloudflared: winget install --id Cloudflare.cloudflared' }

if (Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue) {
    throw "Cong $Port dang co chuong trinh khac dung. Tat no hoac chay voi -Port 8090."
}

if ((Get-Service $MySqlService).Status -ne 'Running') {
    Write-Host "Bat dich vu $MySqlService (bam Yes khi Windows hoi)..."
    Start-Process "$env:SystemRoot\System32\net.exe" -ArgumentList 'start', $MySqlService -Verb RunAs -Wait -WindowStyle Hidden
    if ((Get-Service $MySqlService).Status -ne 'Running') { throw "Khong bat duoc $MySqlService." }
}

# Khong cho may ngu khi script dang chay (chi tam thoi, khong doi cai dat Windows). Gap man hinh thi may van co the ngu.
$power = Add-Type -Name Power -Namespace RmsDemo -PassThru -MemberDefinition `
    '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint flags);'
$KEEP_AWAKE = [uint32]2147483651   # ES_CONTINUOUS | ES_SYSTEM_REQUIRED | ES_DISPLAY_REQUIRED
$ALLOW_SLEEP = [uint32]2147483648  # ES_CONTINUOUS

$app = $null
$tunnel = $null
try {
    if ($power::SetThreadExecutionState($KEEP_AWAKE) -eq 0) { Write-Warning 'Khong chan duoc che do ngu - tu tat Sleep trong Windows.' }
    Write-Host 'Dang mo Cloudflare Tunnel...'
    $tunnel = Start-Process $cloudflared -ArgumentList 'tunnel', '--no-autoupdate', '--url', "http://127.0.0.1:$Port" `
        -PassThru -NoNewWindow -RedirectStandardError $tunnelLog -RedirectStandardOutput $tunnelOut
    $null = $tunnel.Handle

    $url = $null
    $deadline = (Get-Date).AddMinutes(1)
    while ($true) {
        if ($tunnel.HasExited) { throw "Tunnel bi dung. Xem $tunnelLog" }
        if ((Get-Date) -gt $deadline) { throw "Tunnel khong ket noi duoc sau 1 phut. Xem $tunnelLog" }
        $log = Get-Content $tunnelLog -Raw -ErrorAction SilentlyContinue
        if (-not $url -and $log -match 'https://(?!api\.)[a-z0-9-]+\.trycloudflare\.com') { $url = $Matches[0] }
        if ($url -and $log -match 'Registered tunnel connection') { break }
        Start-Sleep -Milliseconds 500
    }

    Write-Host 'Dang khoi dong web...'
    $env:RMS_PUBLIC_URL = $url   # ma QR goi mon luon dung link cong khai
    # Chay tu thu muc backend de doc .env.properties, uploads, backups. Chi nghe 127.0.0.1: ben ngoai phai qua tunnel.
    $app = Start-Process java -ArgumentList '-jar', 'target\rms.jar', "--server.port=$Port", '--server.address=127.0.0.1' `
        -WorkingDirectory $backend -PassThru -NoNewWindow -RedirectStandardOutput $appLog -RedirectStandardError $appErr
    $null = $app.Handle

    $deadline = (Get-Date).AddMinutes(5)   # lan dau tao CSDL + nap du lieu mau thi lau hon
    while ($true) {
        if ($app.HasExited) { throw "Web dung khi khoi dong. Xem $appLog" }
        if ((Get-Date) -gt $deadline) { throw "Web khong san sang sau 5 phut. Xem $appLog" }
        try {
            if ((Invoke-RestMethod "http://127.0.0.1:$Port/actuator/health" -TimeoutSec 3).status -eq 'UP') { break }
        } catch { Write-Verbose "Chua san sang: $($_.Exception.Message)" }
        Start-Sleep -Milliseconds 500
    }

    Write-Host ''
    Write-Host "  Website khach : $url" -ForegroundColor Green
    Write-Host "  Nhan vien     : $url/dang-nhap" -ForegroundColor Green
    Write-Host ''
    Write-Host 'Giu cua so nay mo, khong gap laptop. Ctrl+C de tat.'

    while (-not $app.HasExited -and -not $tunnel.HasExited) { Start-Sleep -Seconds 1 }
    throw "Web hoac tunnel vua dung. Xem $appLog va $tunnelLog"
}
finally {
    foreach ($p in $tunnel, $app) {
        # /T: java cua Oracle (javapath) mo them mot tien trinh con, phai tat ca hai.
        if ($p -and -not $p.HasExited) { & "$env:SystemRoot\System32\taskkill.exe" /PID $p.Id /T /F | Out-Null }
    }
    $null = $power::SetThreadExecutionState($ALLOW_SLEEP)
}
