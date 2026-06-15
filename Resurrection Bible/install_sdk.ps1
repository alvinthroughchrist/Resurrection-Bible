$ErrorActionPreference = "Stop"
$sdkRoot = "C:\Users\Public\AndroidSdk"
$platformDir = "$sdkRoot\platforms\android-35"
$tempDir = "$sdkRoot\.temp\manual"

Write-Host "Cleaning up..."
if (Test-Path $platformDir) { Remove-Item -Recurse -Force $platformDir }
if (Test-Path $tempDir) { Remove-Item -Recurse -Force $tempDir }
New-Item -ItemType Directory -Path $tempDir -Force | Out-Null

$url = "https://dl.google.com/android/repository/platform-35_r02.zip"
$zipFile = "$tempDir\platform-35.zip"

Write-Host "Downloading platform-35..."
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$wc = New-Object System.Net.WebClient
$wc.DownloadFile($url, $zipFile)
Write-Host "Download complete. Size: $((Get-Item $zipFile).Length) bytes"

Write-Host "Extracting..."
Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::ExtractToDirectory($zipFile, $tempDir)

Write-Host "Moving to platforms directory..."
$extracted = Get-ChildItem $tempDir -Directory | Where-Object { $_.Name -ne "manual" } | Select-Object -First 1
if ($extracted) {
    if (Test-Path $platformDir) { Remove-Item -Recurse -Force $platformDir }
    Move-Item $extracted.FullName $platformDir
    Write-Host "Platform installed to: $platformDir"
} else {
    Write-Host "ERROR: No extracted directory found"
    Get-ChildItem $tempDir | ForEach-Object { Write-Host $_.Name }
}

if (Test-Path "$platformDir\android.jar") {
    Write-Host "SUCCESS: android.jar found!"
} else {
    Write-Host "WARNING: android.jar not found in platform directory"
    Get-ChildItem $platformDir | ForEach-Object { Write-Host $_.Name }
}

Write-Host "Cleanup temp..."
Remove-Item -Recurse -Force $tempDir -ErrorAction SilentlyContinue
Write-Host "DONE"
